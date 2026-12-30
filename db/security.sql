-- Limits password guessing. Safe to run again.
CREATE TABLE IF NOT EXISTS login_attempt (account text NOT NULL, ip text NOT NULL, at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS login_attempt_account ON login_attempt (account, at);
CREATE INDEX IF NOT EXISTS login_attempt_ip ON login_attempt (ip, at);
-- Counts the attempt before the password is checked, so parallel guesses cannot slip through.
CREATE OR REPLACE FUNCTION auth_attempt(p_account text, p_ip text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE who text := left(lower(p_account), 200); addr text := left(p_ip, 100); since timestamptz := now() - interval '15 minutes';
BEGIN
  PERFORM pg_advisory_xact_lock(4712, hashtext(who));
  DELETE FROM login_attempt WHERE at < now() - interval '1 day';
  IF (SELECT count(*) FROM login_attempt WHERE account = who AND ip = addr AND at > since) >= 5
  OR (SELECT count(*) FROM login_attempt WHERE account = who AND at > since) >= 20
  OR (SELECT count(*) FROM login_attempt WHERE ip = addr AND at > since) >= 50 THEN RETURN false; END IF;
  INSERT INTO login_attempt (account, ip) VALUES (who, addr);
  RETURN true;
END $$;
CREATE OR REPLACE FUNCTION auth_clear(p_account text, p_ip text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS
$$ DELETE FROM login_attempt WHERE account = left(lower(p_account), 200) AND ip = left(p_ip, 100) $$;
REVOKE EXECUTE ON FUNCTION auth_attempt, auth_clear FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_attempt, auth_clear TO payroll_app, payroll_panel;
