-- PF and ESI rules, shared by every company and set only from the owner panel. Safe to run again.
CREATE TABLE IF NOT EXISTS statutory_rate (
  effective_from date PRIMARY KEY CHECK (extract(day FROM effective_from) = 1),
  pf_bps int NOT NULL CHECK (pf_bps BETWEEN 0 AND 10000), pf_ceiling int NOT NULL CHECK (pf_ceiling > 0),
  esi_employee_bps int NOT NULL CHECK (esi_employee_bps BETWEEN 0 AND 10000),
  esi_employer_bps int NOT NULL CHECK (esi_employer_bps BETWEEN 0 AND 10000), esi_ceiling int NOT NULL CHECK (esi_ceiling > 0)
);
INSERT INTO statutory_rate SELECT '2020-01-01', 1200, 1500000, 75, 325, 2100000 WHERE NOT EXISTS (SELECT FROM statutory_rate);
GRANT SELECT ON statutory_rate TO payroll_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON statutory_rate TO payroll_panel;
-- Approved months keep their own copy of the rates, so only the live company settings are trimmed.
UPDATE company SET settings = settings - ARRAY['pfBps','pfCeiling','esiEmployeeBps','esiEmployerBps','esiCeiling'] WHERE settings ? 'pfBps';
