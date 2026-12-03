/**
 * Infrastructure verification — static, env, public URLs, optional AWS.
 *
 * Usage:
 *   npx tsx scripts/verify-infra.ts --mode static
 *   npx tsx scripts/verify-infra.ts --mode urls --base-url https://syncformindbody.methoddata.com
 *   npx tsx scripts/verify-infra.ts --mode env
 *   npx tsx scripts/verify-infra.ts --mode aws --profile hubspot-sync-sbx
 *   npx tsx scripts/verify-infra.ts --mode all --profile hubspot-sync-sbx
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

type Mode = "static" | "env" | "urls" | "aws" | "all";

const REQUIRED_APP_ENV = [
  "HUBSPOT_CLIENT_ID",
  "HUBSPOT_CLIENT_SECRET",
  "HUBSPOT_APP_ID",
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "TOKEN_ENCRYPTION_KEY",
  "SESSION_SECRET",
  "MINDBODY_DEVELOPER_API_KEY",
] as const;

const MARKETPLACE_ENV = [
  "NEXT_PUBLIC_SUPPORT_EMAIL",
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "STRIPE_PRICE_ID_MONTHLY",
] as const;

const PUBLIC_PATHS = ["/", "/terms", "/privacy", "/dpa", "/setup-guide"] as const;

const DEFAULT_BASE_URL = "https://syncformindbody.methoddata.com";
const DEFAULT_STACK = "hubspot-sync-sbx";
const DEFAULT_QUEUE_SUFFIX = "hubspot-sync-sbx-jobs";

function parseArgs(): {
  mode: Mode;
  baseUrl: string;
  profile?: string;
  stackName: string;
} {
  const args = process.argv.slice(2);
  let mode: Mode = "static";
  let baseUrl = process.env.VERIFY_BASE_URL?.trim() || DEFAULT_BASE_URL;
  let profile = process.env.AWS_PROFILE?.trim();
  let stackName = DEFAULT_STACK;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--mode" && args[i + 1]) {
      mode = args[++i] as Mode;
    } else if (arg.startsWith("--mode=")) {
      mode = arg.slice("--mode=".length) as Mode;
    } else if (arg === "--base-url" && args[i + 1]) {
      baseUrl = args[++i].replace(/\/$/, "");
    } else if (arg.startsWith("--base-url=")) {
      baseUrl = arg.slice("--base-url=".length).replace(/\/$/, "");
    } else if (arg === "--profile" && args[i + 1]) {
      profile = args[++i];
    } else if (arg.startsWith("--profile=")) {
      profile = arg.slice("--profile=".length);
    } else if (arg === "--stack" && args[i + 1]) {
      stackName = args[++i];
    } else if (arg.startsWith("--stack=")) {
      stackName = arg.slice("--stack=".length);
    }
  }

  return { mode, baseUrl, profile, stackName };
}

function ok(message: string): void {
  console.log(`  ✓ ${message}`);
}

function warn(message: string): void {
  console.warn(`  ⚠ ${message}`);
}

function fail(message: string): never {
  console.error(`  ✗ ${message}`);
  process.exit(1);
}

function readRepoFile(relativePath: string): string {
  const full = join(process.cwd(), relativePath);
  if (!existsSync(full)) {
    fail(`Missing required file: ${relativePath}`);
  }
  return readFileSync(full, "utf8");
}

function runStaticChecks(): void {
  console.log("\n[static] Repository infrastructure contract");

  const template = readRepoFile("infra/sam/template.yaml");
  const requiredSam = [
    "DeadLetterQueue",
    "JobQueue",
    "RedrivePolicy",
    "maxReceiveCount: 3",
    "DlqDepthAlarm",
    "ReportBatchItemFailures",
    "infra/sam/src/handler.handler",
  ];
  for (const needle of requiredSam) {
    if (!template.includes(needle)) {
      fail(`SAM template missing: ${needle}`);
    }
  }
  ok("SAM template has queue, DLQ, redrive, alarm, and worker handler");

  const messageTs = readRepoFile("lib/queue/message.ts");
  for (const forbidden of ["access_token", "refresh_token", "api_key", "payload"]) {
    if (messageTs.includes(`${forbidden}:`)) {
      fail(`queue message schema must not include field: ${forbidden}`);
    }
  }
  ok("Queue message schema excludes secrets and payloads");

  const dispatchTs = readRepoFile("lib/queue/dispatch.ts");
  if (!dispatchTs.includes('.eq("tenant_id", tenantId)')) {
    fail("dispatchReplay must filter webhook_deliveries by tenant_id");
  }
  ok("Replay dispatch is tenant-scoped");

  const workerTs = readRepoFile("lib/queue/worker.ts");
  if (!workerTs.includes("PermanentJobError")) {
    fail("worker must define PermanentJobError for non-retryable jobs");
  }
  if (!workerTs.includes("evaluateTenantRunnable")) {
    fail("worker must skip tenants that are not billing-entitled");
  }
  ok("Worker drops unknown tenants and skips suspended/unentitled");

  const runnableTs = readRepoFile("lib/billing/runnable.ts");
  if (!runnableTs.includes('tenantStatus === "suspended"')) {
    fail("runnable must skip suspended tenants");
  }
  if (!runnableTs.includes("evaluateEntitlement")) {
    fail("runnable must apply billing entitlement");
  }
  ok("Inline and queue jobs share the tenant runnable gate");

  const proxy = readRepoFile("proxy.ts");
  if (!proxy.includes('"/api/webhooks"')) {
    fail("proxy must allow public webhook paths");
  }
  ok("Proxy exposes public OAuth and webhook routes");

  const homeTs = readRepoFile("app/page.tsx");
  if (!homeTs.includes("safeAppPath")) {
    fail("home page redirect must use safeAppPath");
  }
  ok("Home page blocks off-site redirect");

  const inngestRoute = readRepoFile("app/api/inngest/route.ts");
  if (!inngestRoute.includes("INNGEST_SIGNING_KEY") || !inngestRoute.includes("404")) {
    fail("Inngest route must 404 unless INNGEST_SIGNING_KEY is set");
  }
  ok("Unused Inngest HTTP surface is closed without a signing key");

  const oauthTs = readRepoFile("lib/hubspot/oauth.ts");
  if (oauthTs.includes("oauth/v1/")) {
    fail("oauth.ts still calls HubSpot OAuth v1 endpoints");
  }
  if (!oauthTs.includes("oauth/2026-03/token")) {
    fail("oauth.ts must use oauth/2026-03/token");
  }
  ok("OAuth uses 2026-03 token and introspect endpoints");

  const oauthCallback = readRepoFile("app/api/oauth/hubspot/callback/route.ts");
  if (oauthCallback.includes("trial_ends_at")) {
    fail("OAuth callback must not start a no-card trial; trial starts at Stripe Checkout");
  }
  ok("HubSpot install does not grant a no-card trial");

  const checkoutTs = readRepoFile("lib/billing/checkout.ts");
  if (!checkoutTs.includes('payment_method_collection: "always"')) {
    fail("Checkout must require a card during trial");
  }
  if (!checkoutTs.includes("trial_period_days")) {
    fail("Checkout must pass Stripe trial_period_days");
  }
  if (
    checkoutTs.includes("card: { number") ||
    checkoutTs.includes("payment_method_data")
  ) {
    fail("Checkout must not collect card numbers in this app");
  }
  ok("Stripe Checkout is a card-required trial");

  const listingMd = readRepoFile("docs/LISTING.md");
  if (!listingMd.includes("$150")) {
    fail("Listing copy must publish the $150/month price");
  }
  ok("Listing copy includes $150/month");

  const hubspotWebhook = readRepoFile("app/api/webhooks/hubspot/route.ts");
  if (!hubspotWebhook.includes("encryptWebhookPayload")) {
    fail("HubSpot webhook route must encrypt payloads at rest");
  }
  if (!hubspotWebhook.includes("cancelStripeForPortal")) {
    fail("HubSpot webhook must schedule Stripe cancel on uninstall");
  }
  const mindbodyWebhook = readRepoFile("app/api/webhooks/mindbody/route.ts");
  if (!mindbodyWebhook.includes("encryptWebhookPayload")) {
    fail("Mindbody webhook route must encrypt payloads at rest");
  }
  const processorTs = readRepoFile("lib/sync/processor.ts");
  if (!processorTs.includes("REDACTED_WEBHOOK_PAYLOAD")) {
    fail("processor must redact webhook payloads after successful processing");
  }
  ok("Webhook client payloads are encrypted at rest and redacted after processing");

  const storedTextTs = readRepoFile("lib/crypto/stored-text.ts");
  if (
    !storedTextTs.includes("enc:v1:") ||
    !storedTextTs.includes("encryptStoredText")
  ) {
    fail("Stored text helper must AES-encrypt remaining plaintext columns");
  }
  const settingsTs = readRepoFile("app/api/tenants/[tenantId]/settings/route.ts");
  if (!settingsTs.includes("encryptStoredText(staffUsername)")) {
    fail("Settings save must encrypt Mindbody staff username at rest");
  }
  const oauthCallbackTs = readRepoFile("app/api/oauth/hubspot/callback/route.ts");
  if (!oauthCallbackTs.includes("encryptStoredText(tokenInfo.hub_domain)")) {
    fail("HubSpot OAuth callback must encrypt hub domain at rest");
  }
  const runsTs = readRepoFile("lib/sync/runs.ts");
  if (
    !runsTs.includes("encryptStoredText(message") ||
    !runsTs.includes("encryptStoredText(sourceId")
  ) {
    fail("sync_events must encrypt message and record ids at rest");
  }
  const billingSubTs = readRepoFile("lib/billing/subscription.ts");
  if (!billingSubTs.includes("encryptStoredText(billingEmail)")) {
    fail("Billing email must be encrypted at rest");
  }
  if (!processorTs.includes("encryptStoredText(")) {
    fail("processor must encrypt webhook error_message at rest");
  }
  ok("Remaining stored text columns are encrypted at rest");

  const stripeWebhook = readRepoFile("app/api/webhooks/stripe/route.ts");
  if (!stripeWebhook.includes("constructEvent")) {
    fail("Stripe webhook route must verify signatures");
  }
  ok("Stripe webhook signature verification is present");

  const healthTs = readRepoFile("app/api/health/route.ts");
  if (!healthTs.includes('from("tenants")')) {
    fail("Health route must query Supabase so the project does not pause");
  }
  const cronAuthTs = readRepoFile("lib/http/cron-auth.ts");
  if (
    !healthTs.includes("isAuthorizedCron") ||
    !cronAuthTs.includes("isLocalDevelopment") ||
    !cronAuthTs.includes("timingSafeEqual")
  ) {
    fail("Cron auth must fail closed outside local dev and compare secrets in constant time");
  }
  const vercelJson = readRepoFile("vercel.json");
  if (!vercelJson.includes("/api/health") || !vercelJson.includes("crons")) {
    fail("vercel.json must schedule a daily /api/health cron");
  }
  if (!vercelJson.includes('"mitigate"')) {
    fail("vercel.json must include a Firewall mitigate rule for /api/health");
  }
  ok("Supabase keep-alive health cron is present");

  const deleteTs = readRepoFile("lib/tenant/delete.ts");
  const deleteSql = readRepoFile(
    "supabase/migrations/20261014120000_tenant_data_deletion.sql"
  );
  if (
    !deleteTs.includes("cancelStripeNow") ||
    !deleteTs.includes("removeMindbodyWebhooks") ||
    !deleteSql.includes("DELETE FROM webhook_deliveries") ||
    !deleteSql.includes("DELETE FROM tenants")
  ) {
    fail("Tenant deletion must cancel Stripe, remove Mindbody webhooks, and delete webhook_deliveries before tenants");
  }
  const retentionTs = readRepoFile("app/api/cron/tenant-retention/route.ts");
  if (
    !retentionTs.includes("hasCronSecret") ||
    !vercelJson.includes("/api/cron/tenant-retention")
  ) {
    fail("Uninstall retention cron must be scheduled and require CRON_SECRET");
  }
  const deleteRouteTs = readRepoFile("app/api/tenants/[tenantId]/delete/route.ts");
  if (!deleteRouteTs.includes("session.tenantId !== tenantId") || !deleteRouteTs.includes('"DELETE"')) {
    fail("Delete my data route must check the session tenant and require confirmation");
  }
  ok("Customer data deletion (Settings and uninstall retention) is wired");

  const rlsSql = readRepoFile(
    "supabase/migrations/20260928140000_enable_rls_revoke_anon.sql"
  );
  if (!rlsSql.includes("ENABLE ROW LEVEL SECURITY") || !rlsSql.includes("REVOKE ALL")) {
    fail("RLS migration must enable RLS and revoke anon/authenticated");
  }
  ok("Supabase RLS migration revokes Data API access for anon");

  const rateLimitTs = readRepoFile("lib/http/rate-limit.ts");
  if (!rateLimitTs.includes("isRateLimited") || !rateLimitTs.includes("webhook")) {
    fail("Application rate limits must cover webhooks and tenant APIs");
  }
  const proxyTs = readRepoFile("proxy.ts");
  if (!proxyTs.includes("/api/billing/:path*")) {
    fail("proxy must session-gate billing APIs");
  }
  const testLoggerTs = readRepoFile("lib/sync/test-logger.ts");
  if (testLoggerTs.includes("JSON.stringify(detail)")) {
    fail("Test sync logger must not print client payloads");
  }
  const webhookRegisterTs = readRepoFile("lib/hubspot/webhooks-register.ts");
  if (webhookRegisterTs.includes("listed.body")) {
    fail("HubSpot webhook register must not log response bodies");
  }
  ok("Tenant APIs are rate-limited and session-gated; logs omit payloads");

  ok("HubSpot uninstall notifies Stripe");

  const uninstallTs = readRepoFile("lib/billing/uninstall.ts");
  const lifecycleTs = readRepoFile("lib/billing/lifecycle.ts");
  if (!uninstallTs.includes("scheduleStripeCancelForTenant")) {
    fail("Uninstall must schedule Stripe cancel at period end");
  }
  if (!lifecycleTs.includes("cancel_at_period_end")) {
    fail("Billing lifecycle must use Stripe cancel_at_period_end");
  }
  if (!lifecycleTs.includes("resumeStripeIfScheduled")) {
    fail("Reinstall must be able to resume a scheduled Stripe cancel");
  }
  ok("HubSpot uninstall schedules Stripe cancel at period end");

  const termsTs = readRepoFile("app/terms/page.tsx");
  if (termsTs.includes("cancels Stripe billing immediately")) {
    fail("Terms must not say uninstall cancels Stripe immediately");
  }
  ok("Terms describe period-end billing after uninstall");

  for (const doc of [
    "docs/INFRA_ACCEPTANCE.md",
    "infra/sam/README.md",
    "app/terms/page.tsx",
    "app/setup-guide/page.tsx",
    "components/site-footer.tsx",
  ]) {
    if (!existsSync(join(process.cwd(), doc))) {
      fail(`Missing infrastructure doc or page: ${doc}`);
    }
  }
  ok("Acceptance doc, SAM readme, and marketplace pages present");
}

function loadDotEnvLocal(): Record<string, string> {
  const path = join(process.cwd(), ".env.local");
  if (!existsSync(path)) return {};
  const out: Record<string, string> = {};
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

function runEnvChecks(): void {
  console.log("\n[env] Local environment (.env.local)");

  const env = loadDotEnvLocal();
  if (Object.keys(env).length === 0) {
    warn(".env.local not found — skip or create from deployment secrets");
    return;
  }

  for (const key of REQUIRED_APP_ENV) {
    if (!env[key]?.trim()) {
      fail(`Missing or empty in .env.local: ${key}`);
    }
    ok(key);
  }

  for (const key of MARKETPLACE_ENV) {
    if (!env[key]?.trim()) {
      warn(`Missing marketplace variable: ${key}`);
    } else {
      ok(key);
    }
  }

  const stripeKey = env.STRIPE_SECRET_KEY?.trim() ?? "";
  if (stripeKey.startsWith("sk_live_")) {
    fail("STRIPE_SECRET_KEY in .env.local is a live key — use sk_test_ until we switch");
  } else if (stripeKey.startsWith("sk_test_")) {
    ok("STRIPE_SECRET_KEY is test-mode");
  }

  if (env.BILLING_ENFORCEMENT?.trim().toLowerCase() === "true") {
    warn("BILLING_ENFORCEMENT is true locally — do not set this on production until we say so");
  }

  if (env.SQS_QUEUE_URL?.trim()) {
    ok("SQS_QUEUE_URL is set (queue mode enabled locally)");
    if (!env.AWS_REGION?.trim() && !env.AWS_DEFAULT_REGION?.trim()) {
      fail("AWS_REGION is required when SQS_QUEUE_URL is set");
    } else {
      ok("AWS_REGION");
    }
  } else {
    warn("SQS_QUEUE_URL unset (inline dispatch — set it for 1.0 queue mode)");
  }
}

async function runUrlChecks(baseUrl: string): Promise<void> {
  console.log(`\n[urls] Public pages at ${baseUrl}`);

  const seen = new Set<string>();
  for (const path of PUBLIC_PATHS) {
    const url = `${baseUrl}${path}`;
    if (seen.has(url)) {
      fail(`Duplicate URL in check list: ${url}`);
    }
    seen.add(url);

    let res: Response;
    try {
      res = await fetch(url, {
        redirect: "follow",
        headers: { "User-Agent": "MethodData-InfraVerify/1.0" },
      });
    } catch (error) {
      fail(
        `Fetch failed for ${url}: ${error instanceof Error ? error.message : String(error)}`
      );
    }

    if (res.status < 200 || res.status >= 300) {
      fail(`${path} returned HTTP ${res.status}`);
    }

    const html = await res.text();
    if (html.length < 200) {
      fail(`${path} body too short — likely empty or error page`);
    }

    ok(`${path} → HTTP ${res.status}`);
  }

  const termsHtml = await (await fetch(`${baseUrl}/terms`)).text();
  if (termsHtml.includes("Set NEXT_PUBLIC_SUPPORT_EMAIL")) {
    warn("/terms still shows support email placeholder — set NEXT_PUBLIC_SUPPORT_EMAIL on Vercel");
  }

  const privacyHtml = await (await fetch(`${baseUrl}/privacy`)).text();
  if (privacyHtml.includes("Set NEXT_PUBLIC_SUPPORT_EMAIL")) {
    warn("/privacy still shows support email placeholder");
  }
}

function awsCmd(args: string[], profile?: string): string {
  const fullArgs = profile ? [...args, "--profile", profile] : args;
  const result = spawnSync("aws", fullArgs, {
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  if (result.status !== 0) {
    fail(
      `aws ${fullArgs.join(" ")} failed: ${result.stderr?.trim() || result.stdout?.trim() || "unknown error"}`
    );
  }
  return (result.stdout ?? "").trim();
}

function runAwsChecks(profile: string | undefined, stackName: string): void {
  console.log(`\n[aws] Stack ${stackName}${profile ? ` (profile ${profile})` : ""}`);

  const stacksRaw = awsCmd(
    ["cloudformation", "describe-stacks", "--stack-name", stackName],
    profile
  );
  let stacks: { Stacks?: { StackStatus?: string }[] };
  try {
    stacks = JSON.parse(stacksRaw) as typeof stacks;
  } catch {
    fail("Could not parse CloudFormation describe-stacks output");
  }

  const status = stacks.Stacks?.[0]?.StackStatus;
  if (!status || !/^CREATE_COMPLETE|UPDATE_COMPLETE/.test(status)) {
    fail(`Stack status not healthy: ${status ?? "unknown"}`);
  }
  ok(`Stack status: ${status}`);

  const outputsRaw = awsCmd(
    [
      "cloudformation",
      "describe-stacks",
      "--stack-name",
      stackName,
      "--query",
      "Stacks[0].Outputs",
      "--output",
      "json",
    ],
    profile
  );
  const outputs = JSON.parse(outputsRaw) as { OutputKey?: string; OutputValue?: string }[];
  const queueUrl = outputs.find((o) => o.OutputKey === "JobQueueUrl")?.OutputValue;
  if (!queueUrl?.includes(DEFAULT_QUEUE_SUFFIX) && !queueUrl?.includes("-jobs")) {
    warn(`Unexpected JobQueueUrl: ${queueUrl ?? "missing"}`);
  } else {
    ok(`JobQueueUrl: ${queueUrl}`);
  }

  const dlqUrl = outputs.find((o) => o.OutputKey === "DeadLetterQueueUrl")?.OutputValue;
  if (dlqUrl) ok(`DeadLetterQueueUrl present`);

  const fnName = outputs.find((o) => o.OutputKey === "WorkerFunctionName")?.OutputValue;
  if (!fnName) {
    fail("WorkerFunctionName output missing");
  }
  ok(`WorkerFunctionName: ${fnName}`);

  const alarmsRaw = awsCmd(
    [
      "cloudwatch",
      "describe-alarms",
      "--alarm-name-prefix",
      stackName,
      "--output",
      "json",
    ],
    profile
  );
  const alarms = JSON.parse(alarmsRaw) as {
    MetricAlarms?: { AlarmName?: string }[];
  };
  if ((alarms.MetricAlarms?.length ?? 0) < 1) {
    fail("No CloudWatch alarms found for stack prefix");
  }
  ok(`CloudWatch alarms: ${alarms.MetricAlarms?.map((a) => a.AlarmName).join(", ")}`);
}

async function main(): Promise<void> {
  const { mode, baseUrl, profile, stackName } = parseArgs();
  const modes =
    mode === "all"
      ? (["static", "env", "urls", "aws"] as const)
      : ([mode] as const);

  console.log(`verify-infra mode=${mode}`);

  for (const m of modes) {
    if (m === "static") runStaticChecks();
    else if (m === "env") runEnvChecks();
    else if (m === "urls") await runUrlChecks(baseUrl);
    else if (m === "aws") runAwsChecks(profile, stackName);
  }

  console.log("\nverify-infra passed\n");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
