-- Terms acceptance before Stripe Checkout (docs/tasks/billing-terms-acceptance.md).
-- Apply before deploying the code that uses it: POST /api/billing/checkout
-- records an acceptance here and refuses to start Checkout if it can't.

-- The Mindbody site name, shown in the Terms pop-up as "on behalf of [studio]".
-- Saved when the studio connects Mindbody. Encrypted like other customer data
-- (enc:v1:, lib/crypto/stored-text.ts).
ALTER TABLE mindbody_accounts ADD COLUMN IF NOT EXISTS site_name TEXT;

-- One row per "Agree and continue to checkout", written before the Checkout
-- Session is created. Deliberately not linked to tenants by a foreign key, so
-- delete_tenant() and "Delete my data" leave it in place as evidence of the
-- contract (GDPR Art. 17(3)(e)). Keep at least 3 years after the subscription
-- ends (Josh confirms the period). Columns marked "encrypted" hold enc:v1: text.
CREATE TABLE IF NOT EXISTS terms_acceptances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  tenant_id UUID NOT NULL,
  portal_id BIGINT NOT NULL,
  terms_version_id TEXT NOT NULL,
  terms_sha256 TEXT NOT NULL CHECK (terms_sha256 ~ '^[0-9a-f]{64}$'),
  dpa_version_id TEXT NOT NULL,
  -- Encrypted. NULL when the fallback wording was shown (Mindbody not connected).
  studio_name_shown TEXT,
  -- The pop-up text exactly as shown. The Terms checkbox is encrypted because
  -- it contains the studio name.
  summary_text TEXT NOT NULL,
  terms_checkbox_text TEXT NOT NULL,
  billing_checkbox_text TEXT NOT NULL,
  button_text TEXT NOT NULL,
  terms_checked BOOLEAN NOT NULL,
  billing_checked BOOLEAN NOT NULL,
  -- The end of the Terms scrolled into view. Recorded, never required.
  reached_end BOOLEAN NOT NULL,
  checkout_interval TEXT NOT NULL CHECK (checkout_interval IN ('monthly', 'yearly')),
  stripe_price_id TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL,
  billing_interval TEXT NOT NULL CHECK (billing_interval IN ('month', 'year')),
  -- NULL when the checkout had no trial; trial_end_date is the date shown.
  trial_days INTEGER,
  trial_end_date DATE,
  -- Read on the server. ip_address is encrypted.
  ip_address TEXT,
  user_agent TEXT,
  app_build TEXT NOT NULL,
  -- Filled in once each after Checkout (see the trigger below).
  stripe_checkout_session_id TEXT,
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  -- Encrypted, like billing_subscriptions.billing_email.
  payer_email TEXT,
  linked_at TIMESTAMPTZ,
  CONSTRAINT terms_acceptances_both_boxes_ticked CHECK (terms_checked AND billing_checked)
);

CREATE INDEX IF NOT EXISTS terms_acceptances_tenant_idx
  ON terms_acceptances (tenant_id, accepted_at DESC);

CREATE INDEX IF NOT EXISTS terms_acceptances_portal_idx
  ON terms_acceptances (portal_id, accepted_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS terms_acceptances_checkout_session_key
  ON terms_acceptances (stripe_checkout_session_id)
  WHERE stripe_checkout_session_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS terms_acceptances_customer_idx
  ON terms_acceptances (stripe_customer_id)
  WHERE stripe_customer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS terms_acceptances_subscription_idx
  ON terms_acceptances (stripe_subscription_id)
  WHERE stripe_subscription_id IS NOT NULL;

-- Append-only: no DELETE or TRUNCATE, and an UPDATE may only fill in an empty
-- Stripe link column. A future retention purge has to drop or disable this
-- trigger in its own reviewed migration.
CREATE OR REPLACE FUNCTION public.terms_acceptances_append_only()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  link_columns CONSTANT TEXT[] := ARRAY[
    'stripe_checkout_session_id',
    'stripe_customer_id',
    'stripe_subscription_id',
    'payer_email',
    'linked_at'
  ];
  col TEXT;
  old_row JSONB;
  new_row JSONB;
BEGIN
  IF TG_OP <> 'UPDATE' THEN
    RAISE EXCEPTION 'terms_acceptances is append-only: % is not allowed', TG_OP;
  END IF;

  old_row := to_jsonb(OLD);
  new_row := to_jsonb(NEW);
  IF (old_row - link_columns) IS DISTINCT FROM (new_row - link_columns) THEN
    RAISE EXCEPTION 'terms_acceptances is append-only: only empty Stripe link columns can be filled in';
  END IF;

  FOREACH col IN ARRAY link_columns LOOP
    IF old_row ->> col IS NOT NULL
       AND (new_row ->> col) IS DISTINCT FROM (old_row ->> col) THEN
      RAISE EXCEPTION 'terms_acceptances.% is already set', col;
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS terms_acceptances_append_only ON terms_acceptances;
CREATE TRIGGER terms_acceptances_append_only
  BEFORE UPDATE OR DELETE ON terms_acceptances
  FOR EACH ROW EXECUTE FUNCTION public.terms_acceptances_append_only();

DROP TRIGGER IF EXISTS terms_acceptances_no_truncate ON terms_acceptances;
CREATE TRIGGER terms_acceptances_no_truncate
  BEFORE TRUNCATE ON terms_acceptances
  FOR EACH STATEMENT EXECUTE FUNCTION public.terms_acceptances_append_only();

-- Same isolation as 20260928140000_enable_rls_revoke_anon.sql: RLS on with no
-- anon/authenticated policies, and only the service role (the app) has access.
-- The app gets no DELETE or TRUNCATE, so the trigger isn't the only guard.
ALTER TABLE public.terms_acceptances ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.terms_acceptances FROM PUBLIC;
REVOKE ALL ON TABLE public.terms_acceptances FROM anon;
REVOKE ALL ON TABLE public.terms_acceptances FROM authenticated;
-- Supabase's default privileges grant new tables to service_role in full.
REVOKE ALL ON TABLE public.terms_acceptances FROM service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.terms_acceptances TO service_role;

REVOKE ALL ON FUNCTION public.terms_acceptances_append_only() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.terms_acceptances_append_only() FROM anon;
REVOKE ALL ON FUNCTION public.terms_acceptances_append_only() FROM authenticated;
