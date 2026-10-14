# MethodData Sync For Mindbody (MEI-12) — end-to-end architecture

Prepared for Matthew (security). 28 September 2026.

The data plane uses Vercel Next.js at the HTTPS edge, SQS + Lambda for work, and Supabase Postgres for tenant state. New writes of designated client payloads and secrets use AES-256-GCM at rest. Matthew has accepted Vercel Pro + Supabase. The company hostname and Vercel Firewall dashboard rules are not deployed yet. The design does not add Amplify, CloudFront, or API Gateway.

**Cursor canvas (same content):** `canvases/e2e-security-architecture.canvas.tsx`

## Edge decision (Matthew)

Stay on Vercel Pro + Supabase. In-app rate limits use an in-memory Map per Vercel instance; they are not global limits. After company Pro cutover, configure Firewall dashboard rate-limit rules for webhooks, tenant APIs, OAuth, and billing. Do not put API Gateway in front of the Next.js app or the SQS-triggered Lambda. Lambda has no Function URL.

| Layer | Role |
|---|---|
| Vercel | HTTPS edge + encrypt-on-write |
| SQS | Job IDs only, no payloads |
| Lambda | Decrypt in memory, then sync |
| Supabase | Ciphertext + lookup keys |

## System map

Every vendor and the signed-in admin hits Vercel over TLS. Vercel never puts client JSON on the queue. Lambda loads the outbox row, decrypts it, calls HubSpot/Mindbody, then encrypts logs and redacts the body.

Current AWS worker and application flow:

```
Vendors (HubSpot · Mindbody · Stripe)  --1 TLS POST-->  Vercel / Next.js
Studio admin (browser + session)       --1b session-->  Vercel / Next.js
Vercel  --2 encrypt write-->  Supabase Postgres
Vercel  --3 IDs only------->  SQS jobs (us-east-1)
SQS     --4 invoke--------->  Lambda worker
Lambda  --5 decrypt-------->  Supabase
Lambda  --6 HTTPS sync----->  HubSpot CRM + Mindbody API
Lambda  --7 redact--------->  Supabase
```

Sandbox host is `testhubspotapp.vercel.app`. The company Vercel project will use the same hops after the hostname cutover. AWS stack `hubspot-sync-sbx` in account `058264259194`, region `us-east-1`.

## Webhook path — every hop

| Hop | From → to | On the wire | At rest |
|---|---|---|---|
| 1 | HubSpot or Mindbody → Vercel | HTTPS POST. Raw JSON in memory only. HubSpot: signature v3 with a 5-minute timestamp window; v1 fallback has no freshness check. Mindbody: HMAC `x-mindbody-signature` with per-tenant key. In-app webhook rate limit 600/60s per IP per Vercel instance. | Nothing stored until verify succeeds. |
| 2 | Vercel → Supabase `webhook_deliveries` | Supabase HTTPS + service role. Insert payload as `{ __enc: AES-GCM }`. | Client JSON ciphertext. UNIQUE `(source, idempotency_key)`. Mindbody keys include tenantId; HubSpot keys do not. Status queued. |
| 3 | Vercel → SQS `hubspot-sync-sbx-jobs` | AWS TLS. IAM user `hubspot-sync-sbx-app-sender`; SAM grants `SendMessage`, `GetQueueUrl`, and `GetQueueAttributes` scoped to the queue ARN. Body: tenantId, jobType, deliveryId, traceId. No tokens, no payload. | Identifiers only. Visibility 720s. After 3 receives → DLQ. CloudWatch alarm on DLQ depth ≥ 1. |
| 4 | SQS → Lambda `hubspot-sync-sbx-worker` | Event source mapping, batch size 1, nodejs22 arm64, 120s timeout. Permanent errors are not retried; other errors retry. | Queue body still IDs only. |
| 5 | Lambda → Supabase read | Same `TOKEN_ENCRYPTION_KEY` as Vercel. Load delivery by tenantId + deliveryId. Skip if already processed. Billing skip returns without updating the row (it stays queued). | Decrypt payload in process memory. |
| 6 | Lambda → HubSpot CRM / Mindbody Public API | HTTPS. Access tokens decrypted from `hubspot_accounts` / `mindbody_accounts`, used in memory, refresh re-encrypted. | Vendor systems. We do not persist the live request body. |
| 7 | Lambda → Supabase writeback | HTTPS service role. | `sync_events` / `sync_errors` encrypted (`enc:v1:`). On success, payload replaced with `{ _redacted: true }`. Row kept for idempotency. Failures keep ciphertext for retry. |

Dispatch gap: if SQS fails after the webhook insert, the row can remain queued. Mindbody dispatch runs in the background and HubSpot dispatch is awaited. There is no reconciler or compare-and-set processing lease.

## Other inbound paths

### HubSpot OAuth install

1. Admin GET `/api/oauth/hubspot` (also rewritten from `/oauth/hubspot`).
2. Insert `oauth_states` (random state, 10 min TTL). Set httpOnly cookie `mbs_oauth_state`.
3. 302 to HubSpot authorize (OAuth 2026-03 endpoints).
4. HubSpot 302 to `/api/oauth/hubspot/callback` with code + state.
5. App-initiated installation validates the state cookie against the DB state using a timing-safe comparison; state is single-use. HubSpot Marketplace callbacks without state still install through the intentional Marketplace path.
6. Exchange code. Store `access_token_encrypted` + `refresh_token_encrypted` (AES-GCM). `hub_domain` as `enc:v1:`. `portal_id` plaintext (lookup).
7. Set httpOnly `mbs_session` (HMAC-SHA256, 7 days). Redirect only to allowlisted relative paths (`safeAppPath`).

### Mindbody settings save

1. Admin session cookie → `proxy.ts` → `/api/tenants/:id/settings` (PUT). The proxy checks cookie presence; the handler validates the session and checks `session.tenantId === tenantId`.
2. Test Mindbody site + staff credentials over HTTPS before persist.
3. `api_key_encrypted` + `staff_password_encrypted` (AES-GCM). `staff_username` `enc:v1:`. `site_id` plaintext (lookup).
4. Subscribe Mindbody Push to this host. Store `message_signature_key_encrypted` (AES-GCM).

### Stripe billing

1. Admin (session) creates Stripe Checkout session. Card is collected on Stripe-hosted Checkout, never in this app.
2. Stripe HTTPS POST `/api/webhooks/stripe`. `constructEvent` with `STRIPE_WEBHOOK_SECRET`.
3. Upsert `billing_subscriptions`: Stripe customer/subscription/price IDs plaintext (lookups). `billing_email` `enc:v1:`.
4. HubSpot uninstall → cancel Stripe at period end (not immediate).
5. `BILLING_ENFORCEMENT` is off as an explicit product hold. Lambda and inline jobs share `evaluateTenantRunnable` (no-op while off).

### Operator UI (setup, settings, reports, test sync)

1. Browser never talks to Supabase. All tenant APIs go through Next.js with `mbs_session`; handlers validate `session.tenantId === tenantId`.
2. `proxy.ts` checks session-cookie presence on `/setup`, `/settings`, `/reports`, `/billing`, `/api/tenants/*`, and `/api/billing/*`; tenant authorization is enforced in the handlers. In-app rate limits: tenants 120/60s and billing 30/60s per IP, per Vercel instance.
3. GET decrypts stored text so the UI shows usernames, hub domain, error messages, and event ids in plaintext to the signed-in tenant only.
4. Test Sync / backfill: Vercel enqueues `jobType` `test_sync` or `backfill` (entityType, tenantId). Same Lambda path as webhooks.

### Health / leftover Inngest

- **Health:** Vercel Cron calls GET `/api/health` daily. The route accepts a valid Bearer `CRON_SECRET` or `x-vercel-cron: 1`, so that header bypasses the secret requirement. The health check pings tenants to keep the Free-plan Supabase project active. Setting `CRON_SECRET` on the company project is an ops task.
- **Inngest:** `/api/inngest` returns 404 unless `INNGEST_SIGNING_KEY` is set. Production work is SQS + Lambda, not Inngest.

## Encryption at rest

One key: `TOKEN_ENCRYPTION_KEY` on Vercel and on Lambda. Algorithm AES-256-GCM with a fresh 12-byte `randomBytes` IV per encryption and an authentication tag. Key material is scrypt(secret, salt `mindbody-hubspot-sync`, 32 bytes). Ciphertext encoding is `iv:tag:data` (base64). Changing the key makes stored tokens unreadable.

### Ciphertext columns

| Store | How |
|---|---|
| OAuth / API tokens, API keys, staff password, Mindbody webhook HMAC key | `encryptSecret` |
| Webhook outbox body | `{ __enc }` then `{ _redacted: true }` after success |
| `staff_username`, `hub_domain`, `billing_email` | `enc:v1:` + `encryptSecret` |
| `sync_events` message / source_id / target_id | `enc:v1:` |
| `sync_errors` message / external_id | `enc:v1:` |
| `webhook_deliveries.error_message` | `enc:v1:` |
| `pending_deal_contact_links.reason` / `last_error` | `enc:v1:` |

### Plaintext on purpose (lookups)

| Field | Why it stays queryable |
|---|---|
| `portal_id`, `site_id` | Route incoming webhooks to a tenant |
| `entity_mappings` hubspot_id / mindbody_id | Prevent duplicate contacts/deals |
| Stripe customer / subscription / price ids | Webhooks and entitlement |
| `idempotency_key` | Delivery deduplication; not the client body |
| pending `deal_hubspot_id` / `mindbody_client_id` | Retry associations |
| `oauth_states.state` | CSRF; short TTL |
| SQS body tenantId, deliveryId, jobType, traceId | Worker addressing |

Legacy text rows without the `enc:v1:` prefix remain plaintext pass-through by design until migrated. New writes of designated fields are ciphertext, and `decryptSecret` throws on malformed ciphertext. Browser session is signed (HMAC), not AES; it holds tenantId + portalId, not API tokens.

## Trust boundaries

| Boundary | Auth | What must not cross |
|---|---|---|
| Internet → Vercel | TLS. Webhooks: vendor signatures + in-app rate limit. Admin: httpOnly Secure Lax cookies. Tenant and billing APIs: session + rate limit. OAuth start: rate limit. | No direct Supabase from the browser. Open redirects blocked (relative allowlist). |
| Vercel → SQS | IAM access keys on Vercel; SAM grants `SendMessage`, `GetQueueUrl`, and `GetQueueAttributes` on the queue ARN, with no wildcards. | Tokens, API keys, webhook JSON, PII fields. |
| SQS → Lambda | AWS event source. Worker env: service role + `TOKEN_ENCRYPTION_KEY` + HubSpot client secret + Mindbody developer key. | Same as queue body: IDs only. |
| Vercel and Lambda → Supabase | `SUPABASE_SERVICE_ROLE_KEY` (BYPASSRLS). Tenant API handlers enforce `session.tenantId === tenantId`; the proxy checks cookie presence only. RLS and revoke-anon SQL is applied on production project MindBodyHS (`raaodxafbbqbwfwduhap`), confirmed 14 Oct 2026. The service role bypasses RLS either way. | Service role must stay server-only. Browser never uses the Data API. |
| Lambda / Vercel → HubSpot and Mindbody | OAuth bearer / staff user token, decrypted only in memory. | Encryption key itself is never sent to vendors. |

## Public URL map

| URL | Caller | Auth |
|---|---|---|
| `/api/webhooks/hubspot` (+ `/webhooks/hubspot`) | HubSpot | v3 signature + 5-minute window; v1 fallback without freshness |
| `/api/webhooks/mindbody` (+ `/webhooks/mindbody`) | Mindbody Push | HMAC signature |
| `/api/webhooks/stripe` (+ `/webhooks/stripe`) | Stripe | `stripe-signature` |
| `/api/oauth/hubspot` (+ `/oauth/hubspot`) | Admin browser | starts CSRF state |
| `/api/oauth/hubspot/callback` | HubSpot redirect | App-initiated: single-use state cookie + DB; Marketplace: no-state path |
| `/setup` `/settings` `/reports` `/billing` | Admin | Proxy checks cookie presence; handlers validate session and tenant access |
| `/api/tenants/*` | Admin SPA | Validated session + tenant match; 120/60s per IP per instance |
| `/api/billing/*` | Admin SPA | Session authorization; 30/60s per IP per instance |
| `/api/health` | Vercel Cron | `x-vercel-cron: 1` or valid Bearer `CRON_SECRET` (prod) |
| `/api/inngest` | unused | 404 without `INNGEST_SIGNING_KEY` |

## Ops / not live yet

| Item | Remaining operational step |
|---|---|
| Company Vercel Pro + Firewall | Complete company hostname cutover and configure Firewall dashboard rules. |
| Live Supabase | Done: RLS and revoke-anon applied on MindBodyHS (`raaodxafbbqbwfwduhap`). |
| MFA | Complete MFA setup for operational accounts. |
| Company cron | Set `CRON_SECRET` on the company Vercel project. |
| Stripe and billing enforcement | Activate Stripe live and enable `BILLING_ENFORCEMENT` when the product hold is lifted. |

## Notes for Matthew

SQS stores job metadata, not client record payloads. The outbox is `webhook_deliveries`. After a successful process the JSON is replaced with a redaction marker; the row remains so a duplicate vendor delivery hits UNIQUE and returns ok without reprocessing.

SAM does not attach a customer-managed KMS key to the queue. The security property we rely on is that the message body has no client payload. A CMK on SQS is optional hardening, not a functional requirement.

HubSpot v1 signatures remain as fallback when v3 is absent. That is a signature check without freshness; v3 enforces a 5-minute timestamp window.

App and Lambda stdout is message-only (tenantId, jobType, deliveryId, traceId). No client payloads, emails, or names in those logs.

Personal Vercel (`testhubspotapp.vercel.app`) is sandbox. Company production is a new Vercel project + company HubSpot app + the same hop design. Live Stripe activation is pending, and `BILLING_ENFORCEMENT` stays off as an explicit product hold.
