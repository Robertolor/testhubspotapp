# Company Vercel + HubSpot cutover

Personal Vercel (`testhubspotapp` on Roberto’s account) is a **sandbox**. Do not treat it as the company production host. This file is the handoff so a new Vercel project and a new HubSpot developer app can be connected without hunting through chat.

Secrets stay in `.env.local` (gitignored). Copy **names** from here; copy **values** from `.env.local` or the current Vercel project, then rotate anything that was only for the personal sandbox if security asks.

## 1. Create the new Vercel project

1. Company Vercel team → Import GitHub `Robertolor/testhubspotapp` (or the company fork).
2. Framework: Next.js. Production branch: `main`.
3. After the first deploy, note the production URL. That URL replaces `https://testhubspotapp.vercel.app` everywhere below.

## 2. Environment variables (Production + Preview)

Set all of these on the **new** Vercel project. Do not enable `BILLING_ENFORCEMENT` until live Stripe is approved.

| Name | Notes |
|------|--------|
| `NEXT_PUBLIC_APP_URL` | Company production URL, no trailing slash |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | `integrations@methoddata.com` |
| `NEXT_PUBLIC_SUPABASE_URL` | Same Supabase project unless you clone a new DB |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only |
| `HUBSPOT_CLIENT_ID` | From the **company** HubSpot developer app |
| `HUBSPOT_CLIENT_SECRET` | From the company HubSpot developer app |
| `HUBSPOT_APP_ID` | From the company HubSpot developer app |
| `HUBSPOT_REDIRECT_URI` | Optional. Default: `{NEXT_PUBLIC_APP_URL}/api/oauth/hubspot/callback` |
| `MINDBODY_DEVELOPER_API_KEY` | Mindbody developer key |
| `MINDBODY_SOURCE_NAME` | Site activation: source name from the developer portal (Account → API Credentials), without the leading `_` |
| `MINDBODY_SOURCE_PASSWORD` | Site activation: source password. Mindbody shows it only once; "Reset Source Password" makes a new one |
| `TOKEN_ENCRYPTION_KEY` | Must match Lambda. Changing it makes stored tokens unreadable |
| `SESSION_SECRET` | 32+ random chars. New value is fine on a new host |
| `STRIPE_SECRET_KEY` | `sk_test_…` until live billing is approved |
| `STRIPE_WEBHOOK_SECRET` | From a webhook endpoint on the **new** URL |
| `STRIPE_PRICE_ID_MONTHLY` | Test price `price_1UFu74BeZNt801cOQjOcjN1U` until live Price exists |
| `BILLING_ENFORCEMENT` | `false` until asked |
| `BILLING_TRIAL_DAYS` | `14` |
| `SQS_QUEUE_URL` | `https://sqs.us-east-1.amazonaws.com/058264259194/hubspot-sync-sbx-jobs` until a company AWS stack exists |
| `AWS_REGION` | `us-east-1` |
| `AWS_ACCESS_KEY_ID` | IAM user `hubspot-sync-sbx-app-sender` (in `.env.local`) |
| `AWS_SECRET_ACCESS_KEY` | Same user (in `.env.local`) |
| `CRON_SECRET` | Required in Production. Vercel Cron sends it as `Authorization: Bearer …`. `/api/health` also accepts `x-vercel-cron`; `/api/cron/tenant-retention` (deletes data) requires the secret. |
| `MINDBODY_LOCKDOWN_SITE_IDS` | Optional. Empty unless a site must stay capture-only |
| `MINDBODY_LOCKDOWN_CLIENT_IDS` | Optional. Only with lockdown sites |
| `MINDBODY_SYNC_ONLY_CLIENT_IDS` | Optional. Empty in company production (pin was test-only) |
| `SYNC_PAUSED` | Incident switch. Unset or `false` normally. `true` holds all sync (Vercel and Lambda). See `docs/INCIDENT_RESPONSE.md`. |
| `RETENTION_PAUSED` | Incident switch. Unset or `false` normally. `true` stops automatic deletion after uninstall (evidence hold). |
| `OPS_DASHBOARD_ENABLED` | Optional. `true` turns on the internal `/ops` Mindbody usage dashboard; anything else returns 404 there. |
| `OPS_ADMIN_PASSWORD_HASH` | With `/ops` only. Hash of the admin password from `npx tsx scripts/ops-hash-password.ts` (never the password itself). |
| `OPS_SESSION_SECRET` | With `/ops` only. 32+ random chars, different from `SESSION_SECRET`. Changing it signs everyone out of `/ops`. |
| `MINDBODY_PRICE_PER_CALL` | Optional. Dollars per Mindbody call for the `/ops` cost estimate. Default `0.002`. |

Lambda is updated with `.\infra\sam\deploy-sandbox.ps1`. It reads `.env.local` and uses `MINDBODY_WEBHOOK_APP_URL` (not localhost) as `NEXT_PUBLIC_APP_URL` on the worker.

## 3. Company HubSpot developer app

Create a **new** public app in the company HubSpot developer account. Do not reuse the personal app’s client id/secret on company production.

1. Redirect URL: `https://<company-vercel-host>/api/oauth/hubspot/callback`
2. Scopes: copy `HUBSPOT_SCOPES` from `lib/hubspot/config.ts`
3. Put the new Client ID, Client secret, and App ID into Vercel
4. Sign Acceptable Use Policy (Distribution)
5. Stripe webhook endpoint: `https://<company-vercel-host>/api/webhooks/stripe`
6. HubSpot CRM webhooks stay on the app; they hit `https://<company-vercel-host>/api/webhooks/hubspot`

## 4. After the new URL exists

- Redeploy Lambda so `MINDBODY_WEBHOOK_APP_URL` matches the company host
- Recreate Stripe TEST (then later LIVE) webhook on the new host
- Point Mindbody Push subscriptions at the new host (saving Settings in the app does this)
- Update listing URLs (privacy, terms, DPA, setup guide) to the company host

## 4a. Hostname change checklist: `syncformindbody.methoddata.com`

The production host is **`https://syncformindbody.methoddata.com`** (from 14 Oct 2026). It replaces `mindlink.methoddata.com` and `mindbody.methoddata.com`. The repo (HubSpot app config, docs, listing copy) already uses the new host; these steps happen outside the repo:

1. DNS: CNAME the new subdomain to Vercel, and add the domain to the company Vercel project.
2. Vercel env: `NEXT_PUBLIC_APP_URL=https://syncformindbody.methoddata.com` (no trailing slash). Leave `HUBSPOT_REDIRECT_URI` empty. Redeploy Production.
3. Lambda: set `MINDBODY_WEBHOOK_APP_URL` to the new host and redeploy the worker.
4. HubSpot app (`hubspot/src/app/app-hsmeta.json`): redirect URL `https://syncformindbody.methoddata.com/api/oauth/hubspot/callback`, plus `documentationUrl` and `supportUrl`. Then run `hs project upload` (a git commit does not update HubSpot).
5. Stripe (live and test): webhook endpoint `https://syncformindbody.methoddata.com/api/webhooks/stripe`, with the new signing secret in `STRIPE_WEBHOOK_SECRET`. Also update the Terms URL if it points at this app.
6. Mindbody Push: open Settings and save once per tenant (re-subscribes to the new host).
7. Docs and listing: done in the repo (14 Oct 2026).
8. Keep the old domain redirecting to the new one until no installs use it.

## 4b. Data deletion migration

`supabase/migrations/20261014120000_tenant_data_deletion.sql` adds `tenants.uninstalled_at` and the `delete_tenant()` function. Apply it to the confirmed production Supabase project **before** deploying the code that uses it. Delete my data and the retention cron fail without it; the uninstall path only logs a warning.

## 5. Matthew security controls (company project)

Application controls are in the repo (encryption, tenant session checks, webhook signatures, RLS migration, log redaction, in-app rate limits). These still need to be turned on in the company accounts:

### Vercel Pro Firewall (then send the rule list to Matthew)

Project → Firewall → New Rule. Do **not** challenge or deny HubSpot/Mindbody/Stripe webhook paths (`/api/webhooks/*`, `/webhooks/*`).

1. Rate limit `POST /api/webhooks` and `/webhooks` — 600 requests / 60s / IP → 429.
2. Rate limit `/api/tenants` — 120 / 60s / IP → 429.
3. Rate limit `/api/oauth` and `/oauth` — 20 / 60s / IP → 429.
4. Rate limit `/api/billing` — 30 / 60s / IP → 429.
5. Keep Production and Preview as separate environments. Do not copy live Stripe keys onto the personal sandbox project.

### Access (MFA and least privilege)

- MFA on Vercel, Supabase, AWS, HubSpot developer, and Stripe for every admin.
- No shared logins. One person, one account.
- Vercel: fewest people who can deploy Production. Preview can be wider.
- Supabase: service role key only in Vercel and Lambda env, never in the browser.
- AWS: keep `hubspot-sync-sbx-app-sender` as SendMessage-only. Do not give that user console admin.
- Review access when someone leaves the project.

### Supabase RLS

Apply `supabase/migrations/20260928140000_enable_rls_revoke_anon.sql` to the production project, MindBodyHS (`raaodxafbbqbwfwduhap`), with the other migrations (see `docs/NEW_SUPABASE.md`). The sandbox `irgvmgaxmrvkckzeyehh` is not production. The app keeps using the service role. RLS blocks `anon` / `authenticated` if those keys are ever exposed. Do not run this on unrelated personal Supabase projects.

### Secret rotation on cutover

Rotate `TOKEN_ENCRYPTION_KEY` only with a planned decrypt/re-encrypt; otherwise rotate `SESSION_SECRET`, HubSpot client secret, Stripe webhook secret, AWS sender keys, and `CRON_SECRET`.

