DROP SCHEMA public CASCADE;
CREATE SCHEMA public;
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'payroll_app') THEN
    CREATE ROLE payroll_app LOGIN;
  END IF;
END $$;
GRANT USAGE ON SCHEMA public TO payroll_app;

CREATE TABLE company (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL,
  place text NOT NULL,
  color text NOT NULL,
  settings jsonb NOT NULL
);
CREATE TABLE app_user (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id int NOT NULL REFERENCES company,
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  name text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'auditor')),
  access_from date, access_to date, expires_on date,
  UNIQUE (company_id, id),
  CHECK (role = 'admin' OR (access_from IS NOT NULL AND access_to >= access_from AND expires_on IS NOT NULL))
);
CREATE TABLE session (
  token_hash text PRIMARY KEY,
  user_id int NOT NULL REFERENCES app_user ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE TABLE employee (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id int NOT NULL REFERENCES company,
  code text NOT NULL, name text NOT NULL, trade text NOT NULL,
  pay_type text NOT NULL CHECK (pay_type IN ('monthly', 'daily')),
  phone text NOT NULL DEFAULT '',
  joined_on date NOT NULL, left_on date CHECK (left_on >= joined_on),
  UNIQUE (company_id, code), UNIQUE (company_id, id)
);
CREATE TABLE salary_rate (
  company_id int NOT NULL, employee_id int NOT NULL,
  effective_from date NOT NULL,
  amount int NOT NULL CHECK (amount > 0),
  PRIMARY KEY (employee_id, effective_from),
  FOREIGN KEY (company_id, employee_id) REFERENCES employee (company_id, id)
);
CREATE TABLE attendance (
  company_id int NOT NULL, employee_id int NOT NULL,
  day date NOT NULL,
  mark text NOT NULL CHECK (mark IN ('P', 'H', 'A', 'L', 'O', 'F')),
  ot_minutes int NOT NULL DEFAULT 0 CHECK (ot_minutes BETWEEN 0 AND 720),
  PRIMARY KEY (employee_id, day),
  FOREIGN KEY (company_id, employee_id) REFERENCES employee (company_id, id)
);
-- A payroll_run row exists only once a month is approved. Approval is the lock.
CREATE TABLE payroll_run (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id int NOT NULL REFERENCES company,
  month date NOT NULL CHECK (extract(day FROM month) = 1),
  settings jsonb NOT NULL,
  approved_by int NOT NULL,
  approved_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, month), UNIQUE (company_id, id),
  FOREIGN KEY (company_id, approved_by) REFERENCES app_user (company_id, id)
);
CREATE TABLE payroll_item (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id int NOT NULL, run_id int NOT NULL, employee_id int NOT NULL,
  detail jsonb NOT NULL,
  net int NOT NULL,
  UNIQUE (run_id, employee_id), UNIQUE (company_id, id),
  FOREIGN KEY (company_id, run_id) REFERENCES payroll_run (company_id, id),
  FOREIGN KEY (company_id, employee_id) REFERENCES employee (company_id, id)
);
CREATE TABLE payment (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id int NOT NULL, item_id int NOT NULL,
  amount int NOT NULL CHECK (amount > 0),
  method text NOT NULL, reference text NOT NULL, paid_on date NOT NULL,
  FOREIGN KEY (company_id, item_id) REFERENCES payroll_item (company_id, id)
);
CREATE TABLE deposit (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id int NOT NULL, run_id int NOT NULL,
  kind text NOT NULL CHECK (kind IN ('PF', 'ESI')),
  amount int NOT NULL CHECK (amount > 0),
  reference text NOT NULL, paid_on date NOT NULL,
  FOREIGN KEY (company_id, run_id) REFERENCES payroll_run (company_id, id)
);

-- Locked history cannot be rewritten, whatever the application does.
CREATE FUNCTION refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Approved payroll records cannot be changed' USING ERRCODE = 'P0001'; END $$;
CREATE TRIGGER t BEFORE UPDATE OR DELETE ON payroll_run FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER t BEFORE UPDATE OR DELETE ON payroll_item FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER t BEFORE UPDATE OR DELETE ON payment FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER t BEFORE UPDATE OR DELETE ON deposit FOR EACH ROW EXECUTE FUNCTION refuse_change();

CREATE FUNCTION guard_attendance() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'INSERT' AND EXISTS (SELECT FROM payroll_run WHERE company_id = OLD.company_id AND month = date_trunc('month', OLD.day)::date)
  OR TG_OP <> 'DELETE' AND EXISTS (SELECT FROM payroll_run WHERE company_id = NEW.company_id AND month = date_trunc('month', NEW.day)::date)
  THEN RAISE EXCEPTION 'This month is approved, so its attendance is locked' USING ERRCODE = 'P0001'; END IF;
  RETURN COALESCE(NEW, OLD);
END $$;
CREATE TRIGGER t BEFORE INSERT OR UPDATE OR DELETE ON attendance FOR EACH ROW EXECUTE FUNCTION guard_attendance();

CREATE FUNCTION guard_rate() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM payroll_run WHERE company_id = NEW.company_id AND (month + interval '1 month') > NEW.effective_from)
  THEN RAISE EXCEPTION 'That date falls in or before an approved month. Pick a later date' USING ERRCODE = 'P0001'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER t BEFORE INSERT OR UPDATE ON salary_rate FOR EACH ROW EXECUTE FUNCTION guard_rate();

-- Company separation: the app role only ever sees rows of the company set for the transaction.
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['app_user','employee','salary_rate','attendance','payroll_run','payroll_item','payment','deposit'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY own_company ON %I USING (company_id = NULLIF(current_setting(''app.company_id'', true), '''')::int)', t);
  END LOOP;
END $$;
ALTER TABLE company ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_company ON company USING (id = NULLIF(current_setting('app.company_id', true), '')::int);

GRANT SELECT ON company, employee, salary_rate, attendance, payroll_run, payroll_item, payment, deposit TO payroll_app;
GRANT SELECT (id, company_id, email, name, role, access_from, access_to, expires_on) ON app_user TO payroll_app;
GRANT UPDATE (name, place, color, settings) ON company TO payroll_app;
GRANT UPDATE (access_from, access_to, expires_on) ON app_user TO payroll_app;
GRANT INSERT ON employee, payroll_run, payroll_item, payment, deposit TO payroll_app;
GRANT INSERT, UPDATE ON salary_rate TO payroll_app;
GRANT INSERT, UPDATE, DELETE ON attendance TO payroll_app;

-- Sign-in happens before the company is known, so it goes through these narrow functions.
CREATE FUNCTION auth_find(p_email text) RETURNS TABLE (id int, role text, password_hash text)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS
$$ SELECT id, role, password_hash FROM app_user WHERE email = lower(p_email) $$;
CREATE FUNCTION auth_open(p_user int, p_hash text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS
$$ DELETE FROM session WHERE expires_at < now(); INSERT INTO session VALUES (p_hash, p_user, now() + interval '12 hours') $$;
CREATE FUNCTION auth_close(p_hash text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$ DELETE FROM session WHERE token_hash = p_hash $$;
CREATE FUNCTION auth_session(p_hash text)
RETURNS TABLE (id int, name text, role text, access_from date, access_to date, expires_on date,
  company_id int, company_name text, place text, color text, settings jsonb)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id, u.name, u.role, u.access_from, u.access_to, u.expires_on, c.id, c.name, c.place, c.color, c.settings
  FROM session s JOIN app_user u ON u.id = s.user_id JOIN company c ON c.id = u.company_id
  WHERE s.token_hash = p_hash AND s.expires_at > now()
    AND (u.role = 'admin' OR u.expires_on >= (now() AT TIME ZONE 'Asia/Kolkata')::date) $$;
REVOKE EXECUTE ON FUNCTION auth_find, auth_open, auth_close, auth_session FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_find, auth_open, auth_close, auth_session TO payroll_app;
