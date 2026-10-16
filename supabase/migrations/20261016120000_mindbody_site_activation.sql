-- Mindbody site activation (Developer Agreement compliant connection).
-- 'staff'      = legacy: the studio pasted its own API key and a staff login.
-- 'activation' = the studio owner approved MethodData in Mindbody (activation
--                link/code). We call Mindbody with OUR developer API key and a
--                token issued from OUR source credentials; no customer secrets.

ALTER TABLE mindbody_accounts
  ADD COLUMN IF NOT EXISTS connection_mode TEXT NOT NULL DEFAULT 'staff',
  ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'mindbody_accounts_connection_mode_check'
  ) THEN
    ALTER TABLE mindbody_accounts
      ADD CONSTRAINT mindbody_accounts_connection_mode_check
      CHECK (connection_mode IN ('staff', 'activation'));
  END IF;
END $$;
