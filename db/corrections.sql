-- Corrections add to the record and never replace it. Safe to run again.
CREATE UNIQUE INDEX IF NOT EXISTS payment_company_id ON payment (company_id, id);
CREATE UNIQUE INDEX IF NOT EXISTS deposit_company_id ON deposit (company_id, id);
CREATE TABLE IF NOT EXISTS correction (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id int NOT NULL, item_id int NOT NULL,
  change jsonb NOT NULL, before jsonb NOT NULL, after jsonb NOT NULL,
  reason text NOT NULL CHECK (length(trim(reason)) > 0),
  created_by int NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (company_id, item_id) REFERENCES payroll_item (company_id, id),
  FOREIGN KEY (company_id, created_by) REFERENCES app_user (company_id, id)
);
-- Marks a payment or deposit as entered by mistake. The original entry stays visible.
CREATE TABLE IF NOT EXISTS cancellation (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id int NOT NULL, payment_id int UNIQUE, deposit_id int UNIQUE,
  reason text NOT NULL CHECK (length(trim(reason)) > 0),
  created_by int NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(payment_id, deposit_id) = 1),
  FOREIGN KEY (company_id, payment_id) REFERENCES payment (company_id, id),
  FOREIGN KEY (company_id, deposit_id) REFERENCES deposit (company_id, id),
  FOREIGN KEY (company_id, created_by) REFERENCES app_user (company_id, id)
);
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['correction', 'cancellation'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS own_company ON %I', t);
    EXECUTE format('CREATE POLICY own_company ON %I USING (company_id = NULLIF(current_setting(''app.company_id'', true), '''')::int)', t);
    EXECUTE format('DROP TRIGGER IF EXISTS t ON %I', t);
    EXECUTE format('CREATE TRIGGER t BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION refuse_change()', t);
    EXECUTE format('GRANT SELECT, INSERT ON %I TO payroll_app', t);
  END LOOP;
END $$;
