/**
 * Read-only: Stripe + DB status for one HubSpot portal.
 *   npx tsx scripts/check-portal-billing.ts
 *   npx tsx scripts/check-portal-billing.ts 46455144
 */
import fs from "node:fs";
import path from "node:path";
import { evaluateEntitlement } from "../lib/billing/entitlement";
import { getStripe } from "../lib/billing/stripe";
import { getBillingSubscriptionRow } from "../lib/billing/subscription";
import { getSupabase } from "../lib/db/client";

function loadEnvLocal(): void {
  const file = path.join(__dirname, "..", ".env.local");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

async function main(): Promise<void> {
  loadEnvLocal();
  const portalId = Number(process.argv[2] || 46455144);
  const { data: account, error } = await getSupabase()
    .from("hubspot_accounts")
    .select("portal_id, tenant_id, hub_domain, updated_at")
    .eq("portal_id", portalId)
    .maybeSingle();
  if (error) throw error;
  if (!account) {
    console.log(`No hubspot_accounts row for portal ${portalId}`);
    return;
  }

  console.log("portal", portalId);
  console.log("hub_domain", account.hub_domain);
  console.log("tenant", `${String(account.tenant_id).slice(0, 8)}…`);

  const row = await getBillingSubscriptionRow(account.tenant_id as string);
  console.log("db_status", row?.status ?? "none");
  console.log("db_subscription", row?.stripe_subscription_id ?? "none");
  console.log(
    "entitled",
    evaluateEntitlement({
      subscriptionStatus: row?.status ?? null,
      enforcement: true,
    })
  );

  const stripe = getStripe();
  if (row?.stripe_subscription_id) {
    const sub = await stripe.subscriptions.retrieve(row.stripe_subscription_id);
    console.log("stripe_live_status", sub.status);
    console.log("stripe_cancel_at_period_end", sub.cancel_at_period_end);
    console.log(
      "stripe_canceled_at",
      sub.canceled_at
        ? new Date(sub.canceled_at * 1000).toISOString()
        : null
    );
  }
  if (row?.stripe_customer_id) {
    const list = await stripe.subscriptions.list({
      customer: row.stripe_customer_id,
      status: "all",
      limit: 10,
    });
    console.log(
      "stripe_customer_subs",
      list.data.map((s) => `${s.id}:${s.status}`).join(", ") || "(none)"
    );
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
