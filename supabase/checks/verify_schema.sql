-- Read-only schema check. Paste into the Supabase SQL Editor and Run.
-- Rows 01-09, 11 and 12 should be ok = true. Row 10 only reports how many tenants exist.
-- Not a migration: lives outside supabase/migrations so the CLI never runs it.
with
app_tables(t) as (values
  ('tenants'),('hubspot_accounts'),('mindbody_accounts'),('oauth_states'),
  ('sync_settings'),('field_mappings'),('entity_mappings'),
  ('mindbody_webhook_subscriptions'),('webhook_deliveries'),('sync_runs'),
  ('sync_events'),('sync_errors'),('pending_deal_contact_links'),
  ('billing_subscriptions'),('stripe_events'),('terms_acceptances'),
  ('mindbody_api_calls')),
cols(tbl, col, migration) as (values
  ('field_mappings','is_system','20250604 field mapping metadata'),
  ('mindbody_accounts','staff_password_encrypted','20250606 staff credentials'),
  ('field_mappings','mindbody_source','20250702 mindbody source'),
  ('sync_settings','line_items_enabled','20250708 runtime settings'),
  ('sync_settings','deals_pipeline_id','20250708 pipeline settings'),
  ('sync_settings','deal_stage_mappings','20250721 deal stage mappings'),
  ('sync_settings','sync_cutoff_date','20260813 cutoff date'),
  ('sync_settings','sync_cutoff_auto_advance','20260813 cutoff auto advance'),
  ('tenants','trial_ends_at','20260901 billing'),
  ('tenants','uninstalled_at','20261014 data deletion'),
  ('mindbody_accounts','site_name','20261021 terms acceptance'))
select '01 all 17 app tables exist' as check,
       (select count(*) from app_tables a join pg_tables p
          on p.tablename = a.t and p.schemaname = 'public') = 17 as ok,
       (select string_agg(t, ', ') from app_tables a
          where not exists (select 1 from pg_tables p
            where p.tablename = a.t and p.schemaname = 'public')) as detail
union all
select '02 column from ' || migration, exists (
         select 1 from information_schema.columns
         where table_schema = 'public' and table_name = tbl and column_name = col),
       tbl || '.' || col
from cols
union all
select '03 line_item entity type (20250708 expand)',
       exists (select 1 from pg_enum e join pg_type ty on ty.oid = e.enumtypid
               where ty.typname = 'entity_type' and e.enumlabel = 'line_item'), null
union all
select '04 field_mappings_unique_target index (20250708 expand)',
       exists (select 1 from pg_indexes where indexname = 'field_mappings_unique_target'), null
union all
select '05 Mindbody site can be shared (20260902)',
       not exists (select 1 from pg_constraint where conname = 'mindbody_accounts_site_id_key')
       and exists (select 1 from pg_indexes where indexname = 'mindbody_accounts_site_id_idx'), null
union all
select '06 RLS on for every app table (20260928)',
       (select bool_and(c.relrowsecurity) from pg_class c
          join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
          where c.relname in (select t from app_tables)),
       (select string_agg(c.relname, ', ') from pg_class c
          join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
          where c.relname in (select t from app_tables) and not c.relrowsecurity)
union all
select '07 anon/authenticated have no table access (20260928)',
       not exists (select 1 from information_schema.role_table_grants
                   where table_schema = 'public' and grantee in ('anon','authenticated')
                     and table_name in (select t from app_tables)),
       (select string_agg(distinct table_name || ':' || grantee, ', ')
          from information_schema.role_table_grants
          where table_schema = 'public' and grantee in ('anon','authenticated')
            and table_name in (select t from app_tables))
union all
select '08 delete_tenant() exists (20261014)',
       exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public' and p.proname = 'delete_tenant'), null
union all
select '09 only service_role can run delete_tenant()',
       has_function_privilege('service_role', 'public.delete_tenant(uuid)', 'EXECUTE')
       and not has_function_privilege('anon', 'public.delete_tenant(uuid)', 'EXECUTE')
       and not has_function_privilege('authenticated', 'public.delete_tenant(uuid)', 'EXECUTE'),
       null
union all
select '10 tenant rows (info only: 0 means no installs yet)', true,
       (select count(*)::text from tenants)
union all
select '11 terms_acceptances is append-only and outlives delete_tenant() (20261021)',
       coalesce(
         exists (select 1 from pg_trigger
                 where tgname = 'terms_acceptances_append_only' and not tgisinternal)
         and exists (select 1 from pg_trigger
                     where tgname = 'terms_acceptances_no_truncate' and not tgisinternal)
         and not has_table_privilege('service_role', to_regclass('public.terms_acceptances'), 'DELETE')
         and not has_table_privilege('service_role', to_regclass('public.terms_acceptances'), 'TRUNCATE')
         and not exists (select 1 from pg_constraint
                         where conrelid = to_regclass('public.terms_acceptances') and contype = 'f')
         and position('terms_acceptances' in
               pg_get_functiondef(to_regprocedure('public.delete_tenant(uuid)'))) = 0,
         false),
       null
union all
select '12 Mindbody usage views exist, run as invoker, no anon access (20261022)',
       (select count(*) from pg_class c
          join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
          where c.relkind = 'v'
            and c.relname in ('ops_mindbody_usage_monthly', 'ops_mindbody_usage_by_tenant',
                              'ops_mindbody_usage_daily', 'ops_mindbody_usage_flags')
            and 'security_invoker=true' = any(coalesce(c.reloptions, '{}'))) = 4
       and not exists (select 1 from information_schema.role_table_grants
                       where table_schema = 'public' and grantee in ('anon','authenticated')
                         and table_name like 'ops_mindbody_usage_%'),
       null
order by 1;
