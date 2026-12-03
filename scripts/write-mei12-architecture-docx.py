"""Write the MEI-12 architecture Word doc from the same content as the markdown."""
from docx import Document
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

OUT = r"C:\Users\User\Documents\testhubspotapp\docs\MEI-12_E2E_ARCHITECTURE.docx"


def set_run_font(run, size=11, bold=False, italic=False):
    run.font.name = "Calibri"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Calibri")
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic


def add_heading_styled(doc, text, level=1):
    p = doc.add_heading(text, level=level)
    for run in p.runs:
        set_run_font(run, size=16 if level == 1 else 13 if level == 2 else 12, bold=True)
    return p


def add_p(doc, text, *, italic=False, size=11):
    p = doc.add_paragraph()
    run = p.add_run(text)
    set_run_font(run, size=size, italic=italic)
    p.paragraph_format.space_after = Pt(8)
    return p


def add_table(doc, headers, rows):
    table = doc.add_table(rows=1 + len(rows), cols=len(headers))
    table.style = "Table Grid"
    for i, h in enumerate(headers):
        cell = table.rows[0].cells[i]
        cell.text = h
        for p in cell.paragraphs:
            for run in p.runs:
                set_run_font(run, size=9, bold=True)
    for r_i, row in enumerate(rows):
        for c_i, val in enumerate(row):
            cell = table.rows[r_i + 1].cells[c_i]
            cell.text = val
            for p in cell.paragraphs:
                for run in p.runs:
                    set_run_font(run, size=9)
    doc.add_paragraph()
    return table


def add_numbered(doc, items):
    for item in items:
        p = doc.add_paragraph(item, style="List Number")
        for run in p.runs:
            set_run_font(run, size=11)
        p.paragraph_format.space_after = Pt(4)


def build():
    doc = Document()
    section = doc.sections[0]
    section.top_margin = Inches(0.85)
    section.bottom_margin = Inches(0.85)
    section.left_margin = Inches(0.9)
    section.right_margin = Inches(0.9)

    t = doc.add_paragraph()
    r = t.add_run("MethodData Sync For Mindbody")
    set_run_font(r, size=22, bold=True)
    t.paragraph_format.space_after = Pt(0)

    st = doc.add_paragraph()
    r = st.add_run("MEI-12 — End-to-end architecture")
    set_run_font(r, size=16, bold=True)
    st.paragraph_format.space_after = Pt(4)

    add_p(doc, "Prepared for Matthew (security). 28 September 2026.", italic=True, size=10)

    add_p(
        doc,
        "The data plane uses Vercel Next.js at the HTTPS edge, SQS + Lambda for work, and Supabase Postgres for tenant state. New writes of designated client payloads and secrets use AES-256-GCM at rest. Matthew has accepted Vercel Pro + Supabase. The company hostname and Vercel Firewall dashboard rules are not deployed yet. The design does not add Amplify, CloudFront, or API Gateway.",
    )

    add_heading_styled(doc, "Edge decision (Matthew)", 2)
    add_p(
        doc,
        "Stay on Vercel Pro + Supabase. In-app rate limits use an in-memory Map per Vercel instance; they are not global limits. After company Pro cutover, configure Firewall dashboard rate-limit rules for webhooks, tenant APIs, OAuth, and billing. Do not put API Gateway in front of the Next.js app or the SQS-triggered Lambda. Lambda has no Function URL.",
    )
    add_table(
        doc,
        ["Layer", "Role"],
        [
            ["Vercel", "HTTPS edge + encrypt-on-write"],
            ["SQS", "Job IDs only, no payloads"],
            ["Lambda", "Decrypt in memory, then sync"],
            ["Supabase", "Ciphertext + lookup keys"],
        ],
    )

    add_heading_styled(doc, "System map", 2)
    add_p(
        doc,
        "Every vendor and the signed-in admin hits Vercel over TLS. Vercel never puts client JSON on the queue. Lambda loads the outbox row, decrypts it, calls HubSpot/Mindbody, then encrypts logs and redacts the body.",
    )
    add_p(
        doc,
        "Vendors (HubSpot · Mindbody · Stripe)  --1 TLS POST-->  Vercel / Next.js\n"
        "Studio admin (browser + session)       --1b session-->  Vercel / Next.js\n"
        "Vercel  --2 encrypt write-->  Supabase Postgres\n"
        "Vercel  --3 IDs only------->  SQS jobs (us-east-1)\n"
        "SQS     --4 invoke--------->  Lambda worker\n"
        "Lambda  --5 decrypt-------->  Supabase\n"
        "Lambda  --6 HTTPS sync----->  HubSpot CRM + Mindbody API\n"
        "Lambda  --7 redact--------->  Supabase",
        size=10,
    )
    add_p(
        doc,
        "Sandbox host is testhubspotapp.vercel.app. The company Vercel project will use the same hops after the hostname cutover. AWS stack hubspot-sync-sbx in account 058264259194, region us-east-1.",
        italic=True,
        size=10,
    )

    add_heading_styled(doc, "Webhook path — every hop", 2)
    add_table(
        doc,
        ["Hop", "From → to", "On the wire", "At rest"],
        [
            [
                "1",
                "HubSpot or Mindbody → Vercel",
                "HTTPS POST. Raw JSON in memory only. HubSpot: signature v3 with a 5-minute timestamp window; v1 fallback has no freshness check. Mindbody: HMAC x-mindbody-signature with per-tenant key. In-app webhook rate limit 600/60s per IP per Vercel instance.",
                "Nothing stored until verify succeeds.",
            ],
            [
                "2",
                "Vercel → Supabase webhook_deliveries",
                "Supabase HTTPS + service role. Insert payload as { __enc: AES-GCM }.",
                "Client JSON ciphertext. UNIQUE (source, idempotency_key). Mindbody keys include tenantId; HubSpot keys do not. Status queued.",
            ],
            [
                "3",
                "Vercel → SQS hubspot-sync-sbx-jobs",
                "AWS TLS. IAM user hubspot-sync-sbx-app-sender; SAM grants SendMessage, GetQueueUrl, and GetQueueAttributes scoped to the queue ARN. Body: tenantId, jobType, deliveryId, traceId. No tokens, no payload.",
                "Identifiers only. Visibility 720s. After 3 receives → DLQ. CloudWatch alarm on DLQ depth ≥ 1.",
            ],
            [
                "4",
                "SQS → Lambda hubspot-sync-sbx-worker",
                "Event source mapping, batch size 1, nodejs22 arm64, 120s timeout. Permanent errors are not retried; other errors retry.",
                "Queue body still IDs only.",
            ],
            [
                "5",
                "Lambda → Supabase read",
                "Same TOKEN_ENCRYPTION_KEY as Vercel. Load delivery by tenantId + deliveryId. Skip if already processed. Billing skip returns without updating the row (it stays queued).",
                "Decrypt payload in process memory.",
            ],
            [
                "6",
                "Lambda → HubSpot CRM / Mindbody Public API",
                "HTTPS. Access tokens decrypted from hubspot_accounts / mindbody_accounts, used in memory, refresh re-encrypted.",
                "Vendor systems. We do not persist the live request body.",
            ],
            [
                "7",
                "Lambda → Supabase writeback",
                "HTTPS service role.",
                "sync_events / sync_errors encrypted (enc:v1:). On success, payload replaced with { _redacted: true }. Row kept for idempotency. Failures keep ciphertext for retry.",
            ],
        ],
    )
    add_p(
        doc,
        "Dispatch gap: if SQS fails after the webhook insert, the row can remain queued. Mindbody dispatch runs in the background and HubSpot dispatch is awaited. There is no reconciler or compare-and-set processing lease.",
        italic=True,
        size=10,
    )

    add_heading_styled(doc, "Other inbound paths", 2)
    add_heading_styled(doc, "HubSpot OAuth install", 3)
    add_numbered(
        doc,
        [
            "Admin GET /api/oauth/hubspot (also rewritten from /oauth/hubspot).",
            "Insert oauth_states (random state, 10 min TTL). Set httpOnly cookie mbs_oauth_state.",
            "302 to HubSpot authorize (OAuth 2026-03 endpoints).",
            "HubSpot 302 to /api/oauth/hubspot/callback with code + state.",
            "App-initiated installation validates the state cookie against the DB state using a timing-safe comparison; state is single-use. HubSpot Marketplace callbacks without state still install through the intentional Marketplace path.",
            "Exchange code. Store access_token_encrypted + refresh_token_encrypted (AES-GCM). hub_domain as enc:v1:. portal_id plaintext (lookup).",
            "Set httpOnly mbs_session (HMAC-SHA256, 7 days). Redirect only to allowlisted relative paths (safeAppPath).",
        ],
    )

    add_heading_styled(doc, "Mindbody settings save", 3)
    add_numbered(
        doc,
        [
            "Admin session cookie → proxy.ts → /api/tenants/:id/settings (PUT). The proxy checks cookie presence; the handler validates the session and checks session.tenantId === tenantId.",
            "Test Mindbody site + staff credentials over HTTPS before persist.",
            "api_key_encrypted + staff_password_encrypted (AES-GCM). staff_username enc:v1:. site_id plaintext (lookup).",
            "Subscribe Mindbody Push to this host. Store message_signature_key_encrypted (AES-GCM).",
        ],
    )

    add_heading_styled(doc, "Stripe billing", 3)
    add_numbered(
        doc,
        [
            "Admin (session) creates Stripe Checkout session. Card is collected on Stripe-hosted Checkout, never in this app.",
            "Stripe HTTPS POST /api/webhooks/stripe. constructEvent with STRIPE_WEBHOOK_SECRET.",
            "Upsert billing_subscriptions: Stripe customer/subscription/price IDs plaintext (lookups). billing_email enc:v1:.",
            "HubSpot uninstall → cancel Stripe at period end (not immediate).",
            "BILLING_ENFORCEMENT is off as an explicit product hold. Lambda and inline jobs share evaluateTenantRunnable (no-op while off).",
        ],
    )

    add_heading_styled(doc, "Operator UI (setup, settings, reports, test sync)", 3)
    add_numbered(
        doc,
        [
            "Browser never talks to Supabase. All tenant APIs go through Next.js with mbs_session; handlers validate session.tenantId === tenantId.",
            "proxy.ts checks session-cookie presence on /setup, /settings, /reports, /billing, /api/tenants/*, and /api/billing/*; tenant authorization is enforced in the handlers. In-app rate limits: tenants 120/60s and billing 30/60s per IP, per Vercel instance.",
            "GET decrypts stored text so the UI shows usernames, hub domain, error messages, and event ids in plaintext to the signed-in tenant only.",
            "Test Sync / backfill: Vercel enqueues jobType test_sync or backfill (entityType, tenantId). Same Lambda path as webhooks.",
        ],
    )

    add_heading_styled(doc, "Health / leftover Inngest", 3)
    add_p(
        doc,
        "Health: Vercel Cron calls GET /api/health daily. The route accepts a valid Bearer CRON_SECRET or x-vercel-cron: 1, so that header bypasses the secret requirement. The health check pings tenants to keep the Free-plan Supabase project active. Setting CRON_SECRET on the company project is an ops task.",
    )
    add_p(
        doc,
        "Inngest: /api/inngest returns 404 unless INNGEST_SIGNING_KEY is set. Production work is SQS + Lambda, not Inngest.",
    )

    add_heading_styled(doc, "Encryption at rest", 2)
    add_p(
        doc,
        "One key: TOKEN_ENCRYPTION_KEY on Vercel and on Lambda. Algorithm AES-256-GCM with a fresh 12-byte randomBytes IV per encryption and an authentication tag. Key material is scrypt(secret, salt mindbody-hubspot-sync, 32 bytes). Ciphertext encoding is iv:tag:data (base64). Changing the key makes stored tokens unreadable.",
    )
    add_heading_styled(doc, "Ciphertext columns", 3)
    add_table(
        doc,
        ["Store", "How"],
        [
            ["OAuth / API tokens, API keys, staff password, Mindbody webhook HMAC key", "encryptSecret"],
            ["Webhook outbox body", "{ __enc } then { _redacted: true } after success"],
            ["staff_username, hub_domain, billing_email", "enc:v1: + encryptSecret"],
            ["sync_events message / source_id / target_id", "enc:v1:"],
            ["sync_errors message / external_id", "enc:v1:"],
            ["webhook_deliveries.error_message", "enc:v1:"],
            ["pending_deal_contact_links.reason / last_error", "enc:v1:"],
        ],
    )
    add_heading_styled(doc, "Plaintext on purpose (lookups)", 3)
    add_table(
        doc,
        ["Field", "Why it stays queryable"],
        [
            ["portal_id, site_id", "Route incoming webhooks to a tenant"],
            ["entity_mappings hubspot_id / mindbody_id", "Prevent duplicate contacts/deals"],
            ["Stripe customer / subscription / price ids", "Webhooks and entitlement"],
            ["idempotency_key", "Delivery deduplication; not the client body"],
            ["pending deal_hubspot_id / mindbody_client_id", "Retry associations"],
            ["oauth_states.state", "CSRF; short TTL"],
            ["SQS body tenantId, deliveryId, jobType, traceId", "Worker addressing"],
        ],
    )
    add_p(
        doc,
        "Legacy text rows without the enc:v1: prefix remain plaintext pass-through by design until migrated. New writes of designated fields are ciphertext, and decryptSecret throws on malformed ciphertext. Browser session is signed (HMAC), not AES; it holds tenantId + portalId, not API tokens.",
        italic=True,
        size=10,
    )

    add_heading_styled(doc, "Trust boundaries", 2)
    add_table(
        doc,
        ["Boundary", "Auth", "What must not cross"],
        [
            [
                "Internet → Vercel",
                "TLS. Webhooks: vendor signatures + in-app rate limit. Admin: httpOnly Secure Lax cookies. Tenant and billing APIs: session + rate limit. OAuth start: rate limit.",
                "No direct Supabase from the browser. Open redirects blocked (relative allowlist).",
            ],
            [
                "Vercel → SQS",
                "IAM access keys on Vercel; SAM grants SendMessage, GetQueueUrl, and GetQueueAttributes on the queue ARN, with no wildcards.",
                "Tokens, API keys, webhook JSON, PII fields.",
            ],
            [
                "SQS → Lambda",
                "AWS event source. Worker env: service role + TOKEN_ENCRYPTION_KEY + HubSpot client secret + Mindbody developer key.",
                "Same as queue body: IDs only.",
            ],
            [
                "Vercel and Lambda → Supabase",
                "SUPABASE_SERVICE_ROLE_KEY (BYPASSRLS). Tenant API handlers enforce session.tenantId === tenantId; the proxy checks cookie presence only. RLS and revoke-anon SQL is applied on production project MindBodyHS (raaodxafbbqbwfwduhap), confirmed 14 Oct 2026. The service role bypasses RLS either way.",
                "Service role must stay server-only. Browser never uses the Data API.",
            ],
            [
                "Lambda / Vercel → HubSpot and Mindbody",
                "OAuth bearer / staff user token, decrypted only in memory.",
                "Encryption key itself is never sent to vendors.",
            ],
        ],
    )

    add_heading_styled(doc, "Public URL map", 2)
    add_table(
        doc,
        ["URL", "Caller", "Auth"],
        [
            ["/api/webhooks/hubspot (+ /webhooks/hubspot)", "HubSpot", "v3 signature + 5-minute window; v1 fallback without freshness"],
            ["/api/webhooks/mindbody (+ /webhooks/mindbody)", "Mindbody Push", "HMAC signature"],
            ["/api/webhooks/stripe (+ /webhooks/stripe)", "Stripe", "stripe-signature"],
            ["/api/oauth/hubspot (+ /oauth/hubspot)", "Admin browser", "starts CSRF state"],
            ["/api/oauth/hubspot/callback", "HubSpot redirect", "App-initiated: single-use state cookie + DB; Marketplace: no-state path"],
            ["/setup /settings /reports /billing", "Admin", "Proxy checks cookie presence; handlers validate session and tenant access"],
            ["/api/tenants/*", "Admin SPA", "Validated session + tenant match; 120/60s per IP per instance"],
            ["/api/billing/*", "Admin SPA", "Session authorization; 30/60s per IP per instance"],
            ["/api/health", "Vercel Cron", "x-vercel-cron: 1 or valid Bearer CRON_SECRET (prod)"],
            ["/api/inngest", "unused", "404 without INNGEST_SIGNING_KEY"],
        ],
    )

    add_heading_styled(doc, "Ops / not live yet", 2)
    add_table(
        doc,
        ["Item", "Remaining operational step"],
        [
            ["Company Vercel Pro + Firewall", "Complete company hostname cutover and configure Firewall dashboard rules."],
            ["Live Supabase", "Done: RLS and revoke-anon applied on MindBodyHS (raaodxafbbqbwfwduhap)."],
            ["MFA", "Complete MFA setup for operational accounts."],
            ["Company cron", "Set CRON_SECRET on the company Vercel project."],
            ["Stripe and billing enforcement", "Activate Stripe live and enable BILLING_ENFORCEMENT when the product hold is lifted."],
        ],
    )

    add_heading_styled(doc, "Notes for Matthew", 2)
    add_p(
        doc,
        "SQS stores job metadata, not client record payloads. The outbox is webhook_deliveries. After a successful process the JSON is replaced with a redaction marker; the row remains so a duplicate vendor delivery hits UNIQUE and returns ok without reprocessing.",
    )
    add_p(
        doc,
        "SAM does not attach a customer-managed KMS key to the queue. The security property we rely on is that the message body has no client payload. A CMK on SQS is optional hardening, not a functional requirement.",
    )
    add_p(
        doc,
        "HubSpot v1 signatures remain as fallback when v3 is absent. That is a signature check without freshness; v3 enforces a 5-minute timestamp window.",
    )
    add_p(
        doc,
        "App and Lambda stdout is message-only (tenantId, jobType, deliveryId, traceId). No client payloads, emails, or names in those logs.",
    )
    add_p(
        doc,
        "Personal Vercel (testhubspotapp.vercel.app) is sandbox. Company production is a new Vercel project + company HubSpot app + the same hop design. Live Stripe activation is pending, and BILLING_ENFORCEMENT stays off as an explicit product hold.",
    )

    doc.save(OUT)
    print(f"Wrote {OUT}")


if __name__ == "__main__":
    build()
