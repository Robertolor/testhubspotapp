# Company Supabase (production) — MethodData Sync For Mindbody

Run from `C:\Users\Admin\Desktop\Hubspot App` on this Windows PC (PowerShell). Do not create another Supabase project, and do not copy data between projects.

## The two databases (as of 14 Oct 2026)

| | Production (company) | Sandbox (personal) |
|---|---|---|
| Dashboard name | **MindBodyHS** | — |
| Ref | `raaodxafbbqbwfwduhap` | `irgvmgaxmrvkckzeyehh` |
| URL | `https://raaodxafbbqbwfwduhap.supabase.co` | `https://irgvmgaxmrvkckzeyehh.supabase.co` |
| Org | MethodData (`integrations@methoddata.com`), Free plan | Personal |
| Region | West US (Oregon), `us-west-2`, Nano | Oregon, `us-west-2` |
| Used by | Company Vercel Production (Method Data team) | `.env.local`, Vercel `testhubspotapp`, Lambda stack `hubspot-sync-sbx` |
| Data | No tenant data copied in | Real test tenant rows. Leave alone. |
| Backups | None (Free plan) | — |

`cgkrewibtfnyosofmccr` (Canada) was a mistaken project and is not used. The local CLI link file `supabase/.temp/linked-project.json` still names it. Re-link before running any `--linked` command (step 2).

Oregon matches the legal pages (Privacy §5, DPA Annex 3: "Supabase in Oregon").

## Known gaps

- **Schema status (14 Oct 2026): complete.** `supabase/checks/verify_schema.sql` passed every check in the SQL editor: all 15 tables, every migration's columns, RLS on, no `anon`/`authenticated` access, and `delete_tenant()` runnable only by `service_role`. There was 1 tenant row (a production install). The schema was applied by hand, so there is no migration history: do not run `supabase db push` without first running `supabase migration repair --status applied` for each version. Re-run the check after any schema change.
- **Free plan:** no backups, and the project pauses when idle. The daily `/api/health` cron on company Vercel keeps it awake. Upgrade to Pro before going live if we want backups; then add the backup lines back to the legal pages (`docs/LEGAL_GAPS.md`).
- **Lambda is still on the sandbox database.** Stack `hubspot-sync-sbx` reads `irgvmgaxmrvkckzeyehh` with the sandbox `TOKEN_ENCRYPTION_KEY`. If company Vercel has `SQS_QUEUE_URL` set to that queue, the worker looks for company deliveries in the sandbox database and won't find them. Until production has its own worker pointed at MindBodyHS, leave `SQS_QUEUE_URL` unset on company Vercel (jobs then run inline on Vercel).

## Rules

- Sign in to the Supabase CLI as `integrations@methoddata.com`, not a personal account.
- Do not edit `.env.local`. Do not put the MindBodyHS URL or key on Vercel `testhubspotapp`.
- Do not run `infra\sam\deploy-sandbox.ps1` for production. It reads `.env.local` and deploys the sandbox worker.
- Do not commit `supabase/.temp/`, `.env.local`, the database password, or any key. Do not paste them in chat.
- `SUPABASE_SERVICE_ROLE_KEY` must be the **service_role** secret from the **same** project as `NEXT_PUBLIC_SUPABASE_URL`. On 30 Sep 2026 a URL/key mismatch caused `{"error":"Failed to start OAuth"}`. The value that worked was the legacy service_role JWT (`eyJ…`). Never use the anon or publishable key.

## 1. Log in

```powershell
npx --yes supabase login
npx --yes supabase projects list
```

`raaodxafbbqbwfwduhap` (MindBodyHS) must be in the list. If it isn't, you're logged in as the wrong account.

## 2. Link to MindBodyHS

The database password is in the team password manager (or reset it under Project Settings → Database).

```powershell
npx --yes supabase link --project-ref raaodxafbbqbwfwduhap
```

Confirm that `supabase/.temp/project-ref` now says `raaodxafbbqbwfwduhap`.

## 3. See which migrations are missing (no changes)

```powershell
npx --yes supabase migration list --linked
npx --yes supabase db push --linked --dry-run
```

There are 15 migrations in `supabase/migrations/`. The last two matter most:

- `20260928140000_enable_rls_revoke_anon.sql`: row level security on, `anon`/`authenticated` revoked. The app uses the service role, which bypasses RLS.
- `20261014120000_tenant_data_deletion.sql`: `tenants.uninstalled_at` and `delete_tenant()`. Delete my data and the retention cron need it. It is only in this working tree until committed.

If the dry run only lists migrations that are missing remotely, apply them:

```powershell
npx --yes supabase db push --linked
npx --yes supabase migration list --linked
```

If the database already has tables but no migration history (for example, the schema was pasted into the SQL editor), stop. `db push` would try to recreate the tables. Mark the existing ones as applied with `supabase migration repair --status applied <version>`, then push the rest.

Apply migrations **before** deploying code that needs them.

## 4. Check the company Vercel project

This PC's Vercel CLI (`roberto-6909`) only sees `testhubspotapp`. Check the company project in the Vercel dashboard (Method Data team), Production environment:

| Name | Expected |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://raaodxafbbqbwfwduhap.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | MindBodyHS legacy service_role key |
| `TOKEN_ENCRYPTION_KEY` | Its own value, not the sandbox one from `.env.local` |
| `SQS_QUEUE_URL` | Unset until production has its own worker (see Known gaps) |
| `CRON_SECRET` | Set (required by `/api/cron/tenant-retention`) |
| `BILLING_ENFORCEMENT` | Unset or `false` |

Redeploy Production after changing any variable.
