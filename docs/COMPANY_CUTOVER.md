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
| `MINDBODY_LOCKDOWN_SITE_IDS` | Leave set while Grit City is capture-only |
| `MINDBODY_LOCKDOWN_CLIENT_IDS` | Allowlisted Mindbody client ids |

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
- Update listing URLs (privacy, terms, setup guide) to the company host
