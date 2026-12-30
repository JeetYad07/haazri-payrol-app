-- Owner panel. Safe to run again on a database that already holds data.
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'payroll_panel') THEN
    CREATE ROLE payroll_panel LOGIN;
  END IF;
END $$;
GRANT USAGE ON SCHEMA public TO payroll_panel;

ALTER TABLE company ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;
ALTER TABLE company ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE app_user ADD COLUMN IF NOT EXISTS must_change boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS panel_user (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE CHECK (email = lower(email)), name text NOT NULL, password_hash text NOT NULL
);
CREATE TABLE IF NOT EXISTS panel_session (
  token_hash text PRIMARY KEY, user_id int NOT NULL REFERENCES panel_user ON DELETE CASCADE, expires_at timestamptz NOT NULL
);

-- The panel role has no rights at all on workers, pay, attendance or payments.
GRANT SELECT, UPDATE (password_hash) ON panel_user TO payroll_panel;
GRANT SELECT, INSERT, DELETE ON panel_session TO payroll_panel;
GRANT SELECT (id, name, place, color, active, created_at), INSERT (name, place, color, settings), UPDATE (active) ON company TO payroll_panel;
GRANT SELECT (id, company_id, email, name, role), INSERT (company_id, email, name, role, password_hash, must_change),
  UPDATE (password_hash, must_change) ON app_user TO payroll_panel;
GRANT SELECT (user_id), DELETE ON session TO payroll_panel;
DROP POLICY IF EXISTS panel ON company;
CREATE POLICY panel ON company TO payroll_panel USING (true);
DROP POLICY IF EXISTS panel ON app_user;
CREATE POLICY panel ON app_user TO payroll_panel USING (true);

CREATE OR REPLACE FUNCTION panel_worker_counts() RETURNS TABLE (company_id int, workers int)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS
$$ SELECT company_id, count(*)::int FROM employee WHERE left_on IS NULL GROUP BY company_id $$;
REVOKE EXECUTE ON FUNCTION panel_worker_counts FROM PUBLIC;
GRANT EXECUTE ON FUNCTION panel_worker_counts TO payroll_panel;

-- A company admin may add auditors, never another admin.
GRANT INSERT (company_id, email, name, role, password_hash, must_change, access_from, access_to, expires_on) ON app_user TO payroll_app;
DROP POLICY IF EXISTS auditors_only ON app_user;
CREATE POLICY auditors_only ON app_user AS RESTRICTIVE FOR INSERT TO payroll_app WITH CHECK (role = 'auditor');

-- Sign-in now knows about paused companies and temporary passwords.
DROP FUNCTION IF EXISTS auth_find(text);
CREATE FUNCTION auth_find(p_email text) RETURNS TABLE (id int, role text, password_hash text, active boolean)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS
$$ SELECT u.id, u.role, u.password_hash, c.active FROM app_user u JOIN company c ON c.id = u.company_id WHERE u.email = lower(p_email) $$;
DROP FUNCTION IF EXISTS auth_session(text);
CREATE FUNCTION auth_session(p_hash text)
RETURNS TABLE (id int, email text, name text, role text, must_change boolean, access_from date, access_to date, expires_on date,
  company_id int, company_name text, place text, color text, settings jsonb)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id, u.email, u.name, u.role, u.must_change, u.access_from, u.access_to, u.expires_on, c.id, c.name, c.place, c.color, c.settings
  FROM session s JOIN app_user u ON u.id = s.user_id JOIN company c ON c.id = u.company_id
  WHERE s.token_hash = p_hash AND s.expires_at > now() AND c.active
    AND (u.role = 'admin' OR u.expires_on >= (now() AT TIME ZONE 'Asia/Kolkata')::date) $$;
CREATE OR REPLACE FUNCTION auth_set_password(p_user int, p_password text, p_keep text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE app_user SET password_hash = p_password, must_change = false WHERE id = p_user;
  DELETE FROM session WHERE user_id = p_user AND token_hash <> p_keep $$;
REVOKE EXECUTE ON FUNCTION auth_find, auth_session, auth_set_password FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_find, auth_session, auth_set_password TO payroll_app;
