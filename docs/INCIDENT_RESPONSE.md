# Incident response runbook — MethodData Sync For Mindbody

This is the app-specific part of the company plan, the Google Doc **"Data Breach Incident Response Plan"** (v1, 14 Oct 2026). The company plan sets the roles and the order of steps: report and log, contain, preserve evidence, assess, notify the client, notify others, recover, review. This file says how to do each step for this app.

If in doubt, treat it as an incident and tell the Incident Lead. Don't investigate alone, and don't delete anything.

## What this app holds (to scope an incident)

| Data | Where | Protection |
|---|---|---|
| HubSpot OAuth tokens, hub domain | Supabase `hubspot_accounts` | Encrypted (AES-256-GCM, `TOKEN_ENCRYPTION_KEY`) |
| Mindbody API key, staff username and password, Mindbody tokens | Supabase `mindbody_accounts` | Encrypted |
| Mindbody webhook signature keys | Supabase `mindbody_webhook_subscriptions` | Encrypted |
| Webhook payloads (studio client data) | Supabase `webhook_deliveries` | Encrypted until processed, then redacted. Failed deliveries keep ciphertext. |
| Billing email | Supabase `billing_subscriptions` | Encrypted |
| Record id links, sync logs | `entity_mappings`, `sync_runs`, `sync_events`, `sync_errors` | Ids and error text |
| `portal_id`, Mindbody `site_id` | Several tables | **Plaintext** (webhooks need them to find the tenant) |
| Card numbers | Not held | Stripe only |

An attacker needs both the database and `TOKEN_ENCRYPTION_KEY` to read secrets. Find out which of the two was exposed; that decides most of the impact.

## Contain (first hours)

Pick what fits. Isolate; don't wipe.

| Exposure | Action |
|---|---|
| Supabase service role key | Rotate it in Supabase. Update `SUPABASE_SERVICE_ROLE_KEY` on the Vercel project and the Lambda. Redeploy both. |
| HubSpot client secret | Rotate it in the HubSpot developer app. Update `HUBSPOT_CLIENT_SECRET` on Vercel and redeploy. Existing refresh tokens keep working. |
| A customer's Mindbody API key or staff login | Tell the studio to rotate them in Mindbody. They then update Settings, or use Delete my data. |
| Mindbody developer API key | Rotate it with Mindbody and update the env var on Vercel and the Lambda. |
| Stripe secret key or webhook secret | Roll the key in the Stripe Dashboard. Update `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` on Vercel and redeploy. |
| `SESSION_SECRET` | Rotate it on Vercel and redeploy. Every session ends and customers reopen the app from HubSpot. |
| `TOKEN_ENCRYPTION_KEY` | **Warning: rotating this key makes every stored token and credential unreadable.** There is no re-encryption tool. Either write a one-off re-encrypt script that reads with the old key and writes with the new key, or rotate and have every customer reinstall and re-enter Mindbody credentials. Decide with Leadership. |
| **Pause all sync (first choice)** | Set `SYNC_PAUSED=true` on the Vercel project and redeploy Production; also set it on the Lambda worker if production uses SQS. Webhooks are still verified and stored encrypted, but nothing calls HubSpot or Mindbody, and Test Sync / full sync / replay tell the customer sync is paused. To resume, set it to `false` and redeploy: `/api/cron/dispatch-held` (hourly) sends the held webhooks through. Held items older than 7 days are not resent. |
| Stop all background sync (if the switch can't be deployed) | AWS console → Lambda `hubspot-sync-sbx-worker` (or the production worker) → disable the SQS trigger (event source mapping). Messages wait in the queue. |
| Stop inbound webhooks | Vercel Firewall: add a temporary deny rule for `/api/webhooks/*` and `/webhooks/*`. HubSpot and Mindbody retry later. Remove the rule when contained. |
| One tenant only | Turn off contacts and deals in that tenant's `sync_settings`, or delete the tenant with `deleteTenantData` if the customer asks. |

## Preserve evidence

First, set `RETENTION_PAUSED=true` on Vercel and redeploy. That stops the daily job from deleting customers' data 7 days after uninstall while you investigate. A customer pressing Delete my data still works, because that is their right. Set it back to `false` when the investigation is closed.


Do this before rotating anything that erases logs.

- Vercel: runtime logs for the production Vercel project (currently named for MindLink). Export them; retention is short.
- AWS CloudWatch: Lambda worker logs, plus SQS and DLQ message counts.
- Supabase: database and API logs for the time window, and a snapshot or export of the affected tables.
- Stripe: event log and API request log.
- HubSpot developer app: install and API activity.
- The support mailbox thread, if the report came by email.

App logs contain ids and error text only, never payloads.

## Assess

- Which tenants (portal ids) and which studios (site ids) are affected?
- Was ciphertext exposed, the key, or both? Were any failed `webhook_deliveries` payloads still stored?
- Where do the affected people live? State breach laws depend on that.
- Is it still happening?

## Notify

| Who | When | How |
|---|---|---|
| The affected customer (studio) | Without undue delay after confirming (DPA §7). The company plan's target is within [24] hours. | Email from integrations@methoddata.com, with what is known so far, then updates. The customer decides on regulator and individual notices (we are the processor). |
| **HubSpot** | **Within 24 hours** of a technical issue that affects the app (HubSpot partner terms) | HubSpot app partner / developer support channel |
| **Mindbody** | As their API terms require, if Mindbody credentials or data are involved | Mindbody API / partner contact |
| Stripe | If Stripe keys or billing data are involved | Stripe support |
| Counsel, insurer, law enforcement | Per the company plan | Leadership decides |

## Recover and review

1. Fix the root cause and redeploy.
2. Re-enable the SQS trigger and remove any Firewall rules.
3. Watch logs and the DLQ closely for a few days.
4. Set `SYNC_PAUSED` and `RETENTION_PAUSED` back to `false` (Vercel and Lambda) and redeploy.
5. Hold the post-incident review per the company plan (target within [10] business days of closure). Record actions with owners and dates in this repo or the incident log.

## Contacts

| Role | Name | Phone | Email |
|---|---|---|---|
| Incident Lead (Method Data) | | | |
| Backup Incident Lead | | | |
| Developer on call (app) | Roberto | | |
| COO / Leadership | Josh | | |
| Method Data legal counsel | | | |
| Support mailbox | | | integrations@methoddata.com |
| Vercel / Supabase / AWS / Stripe support | Via each provider's dashboard | | |

Keep a copy of this table somewhere that is reachable when company systems are down.
