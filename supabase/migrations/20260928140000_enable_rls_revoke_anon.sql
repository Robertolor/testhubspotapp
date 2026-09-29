-- Defense in depth for Matthew's tenant-isolation recommendation.
-- The app uses the service role (BYPASSRLS) from Vercel and Lambda only.
-- RLS with no anon/authenticated policies blocks the Data API if those keys leak.

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'tenants',
    'hubspot_accounts',
    'mindbody_accounts',
    'oauth_states',
    'sync_settings',
    'field_mappings',
    'entity_mappings',
    'mindbody_webhook_subscriptions',
    'webhook_deliveries',
    'sync_runs',
    'sync_events',
    'sync_errors',
    'pending_deal_contact_links',
    'billing_subscriptions',
    'stripe_events'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC', tbl);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon', tbl);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM authenticated', tbl);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', tbl);
  END LOOP;
END $$;
