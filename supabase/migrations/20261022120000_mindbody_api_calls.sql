-- Mindbody usage meter (Phase A of the ops usage dashboard; replaces
-- site-activation Phase 3). One row per Mindbody API call, written by
-- lib/mindbody/http.ts in batches. With site activation Method Data pays
-- Mindbody per call, so this is also the source for the usage fee.
--
-- No payloads, client IDs, names or emails: endpoint is the path only. Like
-- terms_acceptances, tenant_id has no foreign key, so usage outlives
-- delete_tenant() (it is a billing record). Old rows are pruned by retention
-- (Phase B), once they are rolled up per day.

CREATE TABLE IF NOT EXISTS mindbody_api_calls (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  called_at TIMESTAMPTZ NOT NULL,
  tenant_id UUID,
  site_id INTEGER,
  api TEXT NOT NULL CHECK (api IN ('public', 'push')),
  method TEXT NOT NULL CHECK (method ~ '^[A-Z]{3,7}$'),
  endpoint TEXT NOT NULL CHECK (endpoint ~ '^/[a-z0-9/:_-]*$' AND length(endpoint) <= 200),
  -- HTTP status; 0 = no response (timeout or network error).
  status SMALLINT NOT NULL,
  duration_ms INTEGER NOT NULL,
  -- Why the work started (lib/mindbody/usage-context.ts) and what the call does
  -- (lib/mindbody/usage.ts). Shape-checked only, so a new value in code never
  -- makes an insert fail; the self-check keeps the lists in step.
  trigger TEXT NOT NULL CHECK (trigger ~ '^[a-z_]{1,40}$'),
  purpose TEXT NOT NULL CHECK (purpose ~ '^[a-z_]{1,40}$'),
  -- methoddata = MINDBODY_DEVELOPER_API_KEY (Method Data pays);
  -- studio = the studio's own API key (legacy staff-login connections).
  key_owner TEXT NOT NULL CHECK (key_owner IN ('methoddata', 'studio')),
  sync_run_id UUID,
  delivery_id UUID
);

CREATE INDEX IF NOT EXISTS mindbody_api_calls_called_at_idx
  ON mindbody_api_calls (called_at);

CREATE INDEX IF NOT EXISTS mindbody_api_calls_tenant_idx
  ON mindbody_api_calls (tenant_id, called_at);

CREATE INDEX IF NOT EXISTS mindbody_api_calls_sync_run_idx
  ON mindbody_api_calls (sync_run_id)
  WHERE sync_run_id IS NOT NULL;

-- Same isolation as 20260928140000_enable_rls_revoke_anon.sql: RLS on, no
-- anon/authenticated access, only the service role (the app).
ALTER TABLE public.mindbody_api_calls ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.mindbody_api_calls FROM PUBLIC;
REVOKE ALL ON TABLE public.mindbody_api_calls FROM anon;
REVOKE ALL ON TABLE public.mindbody_api_calls FROM authenticated;
GRANT ALL ON TABLE public.mindbody_api_calls TO service_role;

-- Operator views, for the Supabase SQL editor now and the /ops page later.
-- security_invoker so they never bypass RLS, and no anon/authenticated access.
-- Days and months are UTC.

CREATE OR REPLACE VIEW public.ops_mindbody_usage_monthly
WITH (security_invoker = true) AS
SELECT
  date_trunc('month', called_at AT TIME ZONE 'UTC')::date AS month,
  count(*) AS calls,
  count(*) FILTER (WHERE key_owner = 'methoddata') AS methoddata_calls,
  count(*) FILTER (WHERE key_owner = 'studio') AS studio_key_calls,
  count(*) FILTER (WHERE status = 0 OR status >= 400) AS error_calls,
  count(*) FILTER (WHERE status = 429) AS throttled_calls,
  count(*) FILTER (WHERE trigger = 'unknown') AS untagged_calls,
  count(DISTINCT tenant_id) AS studios
FROM mindbody_api_calls
GROUP BY 1;

CREATE OR REPLACE VIEW public.ops_mindbody_usage_by_tenant
WITH (security_invoker = true) AS
WITH per_tenant AS (
  SELECT
    date_trunc('month', called_at AT TIME ZONE 'UTC')::date AS month,
    tenant_id,
    max(site_id) AS site_id,
    count(*) AS calls,
    count(*) FILTER (WHERE key_owner = 'methoddata') AS methoddata_calls,
    count(*) FILTER (WHERE status = 0 OR status >= 400) AS error_calls,
    count(*) FILTER (WHERE status = 429) AS throttled_calls,
    mode() WITHIN GROUP (ORDER BY trigger) AS top_trigger
  FROM mindbody_api_calls
  GROUP BY 1, 2
)
SELECT
  p.month,
  p.tenant_id,
  h.portal_id,
  p.site_id,
  p.calls,
  p.methoddata_calls,
  p.error_calls,
  p.throttled_calls,
  round(100.0 * p.calls / sum(p.calls) OVER (PARTITION BY p.month), 1) AS share_pct,
  p.top_trigger
FROM per_tenant p
LEFT JOIN hubspot_accounts h ON h.tenant_id = p.tenant_id;

CREATE OR REPLACE VIEW public.ops_mindbody_usage_daily
WITH (security_invoker = true) AS
SELECT
  (called_at AT TIME ZONE 'UTC')::date AS day,
  tenant_id,
  trigger,
  purpose,
  key_owner,
  count(*) AS calls,
  count(*) FILTER (WHERE status = 0 OR status >= 400) AS error_calls,
  count(DISTINCT sync_run_id) AS sync_runs
FROM mindbody_api_calls
GROUP BY 1, 2, 3, 4, 5;

-- One row per studio and day that needs a look. Thresholds match the defaults
-- in docs/tasks/ops-mindbody-usage-dashboard.md (section 3).
CREATE OR REPLACE VIEW public.ops_mindbody_usage_flags
WITH (security_invoker = true) AS
WITH per_day AS (
  SELECT
    (called_at AT TIME ZONE 'UTC')::date AS day,
    tenant_id,
    count(*) AS calls,
    count(*) FILTER (WHERE purpose = 'token') AS token_calls,
    count(*) FILTER (WHERE status = 429) AS throttled_calls,
    count(*) FILTER (WHERE status = 0 OR status >= 400) AS error_calls,
    count(*) FILTER (WHERE trigger = 'unknown') AS untagged_calls,
    count(DISTINCT sync_run_id) FILTER (WHERE trigger = 'manual_full_sync') AS full_syncs,
    count(DISTINCT sync_run_id) FILTER (WHERE trigger = 'test_sync') AS test_syncs
  FROM mindbody_api_calls
  GROUP BY 1, 2
)
SELECT
  day,
  tenant_id,
  calls,
  calls > 2000 AS over_daily_budget,
  full_syncs > 2 AS repeated_full_syncs,
  test_syncs > 5 AS repeated_test_syncs,
  token_calls > 10 AS token_storm,
  throttled_calls > 0 AS throttled,
  calls >= 20 AND error_calls * 10 > calls AS high_error_rate,
  untagged_calls > 0 AS untagged
FROM per_day
WHERE calls > 2000
   OR full_syncs > 2
   OR test_syncs > 5
   OR token_calls > 10
   OR throttled_calls > 0
   OR (calls >= 20 AND error_calls * 10 > calls)
   OR untagged_calls > 0;

DO $$
DECLARE
  v text;
BEGIN
  FOREACH v IN ARRAY ARRAY[
    'ops_mindbody_usage_monthly',
    'ops_mindbody_usage_by_tenant',
    'ops_mindbody_usage_daily',
    'ops_mindbody_usage_flags'
  ]
  LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC', v);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon', v);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM authenticated', v);
    EXECUTE format('GRANT SELECT ON TABLE public.%I TO service_role', v);
  END LOOP;
END $$;
