/**
 * Create or confirm the Stripe TEST Product/Price for the published offer:
 * $150/month, 14-day Checkout trial, card required.
 *
 * Refuses live keys. Does not set BILLING_ENFORCEMENT.
 *
 *   npx tsx scripts/ensure-stripe-test-offer.ts
 */
import fs from "node:fs";
import path from "node:path";
import Stripe from "stripe";
import { BILLING_OFFER } from "../lib/billing/offer";

const STAGING_WEBHOOK_URL =
  "https://testhubspotapp.vercel.app/api/webhooks/stripe";

const REQUIRED_WEBHOOK_EVENTS = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.paid",
  "invoice.payment_failed",
] as const;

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

function requireTestSecret(): string {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) {
    throw new Error("STRIPE_SECRET_KEY is not set in the environment or .env.local");
  }
  if (key.startsWith("sk_live_")) {
    throw new Error("Refusing live Stripe keys. Use a test-mode sk_test_ key.");
  }
  if (!key.startsWith("sk_test_")) {
    throw new Error("STRIPE_SECRET_KEY must be a Stripe test-mode sk_test_ key.");
  }
  return key;
}

function updateEnvLocalPriceId(priceId: string): boolean {
  const file = path.join(__dirname, "..", ".env.local");
  if (!fs.existsSync(file)) return false;
  const original = fs.readFileSync(file, "utf8");
  if (original.includes(`STRIPE_PRICE_ID_MONTHLY=${priceId}`)) return false;
  if (/^STRIPE_PRICE_ID_MONTHLY=/m.test(original)) {
    fs.writeFileSync(
      file,
      original.replace(/^STRIPE_PRICE_ID_MONTHLY=.*$/m, `STRIPE_PRICE_ID_MONTHLY=${priceId}`),
      "utf8"
    );
    return true;
  }
  const suffix = original.endsWith("\n") ? "" : "\n";
  fs.writeFileSync(file, `${original}${suffix}STRIPE_PRICE_ID_MONTHLY=${priceId}\n`, "utf8");
  return true;
}

function webhookUrlMatches(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.hostname === "testhubspotapp.vercel.app" &&
      (parsed.pathname === "/api/webhooks/stripe" ||
        parsed.pathname === "/webhooks/stripe")
    );
  } catch {
    return false;
  }
}

async function findOrCreateMonthlyPrice(stripe: Stripe): Promise<{
  productId: string;
  priceId: string;
  created: boolean;
  replacedConfiguredPrice: string | null;
}> {
  const configured = process.env.STRIPE_PRICE_ID_MONTHLY?.trim();
  if (configured) {
    const price = await stripe.prices.retrieve(configured, {
      expand: ["product"],
    });
    const matchesOffer =
      price.unit_amount === BILLING_OFFER.monthlyAmountCents &&
      price.currency === BILLING_OFFER.currency &&
      price.recurring?.interval === BILLING_OFFER.interval;
    if (matchesOffer) {
      const productId =
        typeof price.product === "string" ? price.product : price.product.id;
      return {
        productId,
        priceId: price.id,
        created: false,
        replacedConfiguredPrice: null,
      };
    }
    console.log(
      `  Current STRIPE_PRICE_ID_MONTHLY ${configured} is ${price.unit_amount} cents — looking for a $${BILLING_OFFER.monthlyAmountUsd} Price.`
    );
  }

  const products = await stripe.products.list({ limit: 100, active: true });
  // Match by offer metadata or a past product name so a rename does not create a duplicate product.
  const legacyNames = ["MindLink", "Mindbody Sync"];
  let product =
    products.data.find((item) => item.metadata?.offer === "mindbody_sync_monthly_150") ??
    products.data.find((item) => item.name === BILLING_OFFER.productName) ??
    products.data.find((item) => legacyNames.includes(item.name));
  let created = false;
  if (!product) {
    product = await stripe.products.create({
      name: BILLING_OFFER.productName,
      description:
        "HubSpot marketplace app. $150/month per portal after a 14-day trial. Card required.",
      metadata: { offer: "mindbody_sync_monthly_150" },
    });
    created = true;
  }

  const prices = await stripe.prices.list({
    product: product.id,
    active: true,
    limit: 100,
  });
  const existing = prices.data.find(
    (price) =>
      price.unit_amount === BILLING_OFFER.monthlyAmountCents &&
      price.currency === BILLING_OFFER.currency &&
      price.recurring?.interval === BILLING_OFFER.interval &&
      price.type === "recurring"
  );
  if (existing) {
    return {
      productId: product.id,
      priceId: existing.id,
      created,
      replacedConfiguredPrice: configured && configured !== existing.id ? configured : null,
    };
  }

  const price = await stripe.prices.create({
    product: product.id,
    currency: BILLING_OFFER.currency,
    unit_amount: BILLING_OFFER.monthlyAmountCents,
    recurring: { interval: BILLING_OFFER.interval },
    nickname: `${BILLING_OFFER.productName} monthly`,
    metadata: { offer: "mindbody_sync_monthly_150" },
  });
  return {
    productId: product.id,
    priceId: price.id,
    created: true,
    replacedConfiguredPrice: configured && configured !== price.id ? configured : null,
  };
}

async function reportWebhooks(stripe: Stripe): Promise<void> {
  const endpoints = await stripe.webhookEndpoints.list({ limit: 100 });
  const matching = endpoints.data.filter((endpoint) =>
    webhookUrlMatches(endpoint.url)
  );

  console.log("\nWebhook /api/webhooks/stripe");
  if (matching.length === 0) {
    console.log("  Missing on this Stripe TEST account.");
    console.log(`  Add ${STAGING_WEBHOOK_URL}`);
    console.log(`  Events: ${REQUIRED_WEBHOOK_EVENTS.join(", ")}`);
    console.log("  Then set STRIPE_WEBHOOK_SECRET on Vercel Preview/Production.");
    return;
  }

  for (const endpoint of matching) {
    const enabled = new Set(endpoint.enabled_events);
    const missing =
      endpoint.enabled_events.includes("*")
        ? []
        : REQUIRED_WEBHOOK_EVENTS.filter((event) => !enabled.has(event));
    console.log(`  ${endpoint.url} (${endpoint.status})`);
    if (missing.length > 0) {
      console.log(`  Missing events: ${missing.join(", ")}`);
    } else {
      console.log("  Required subscription events are enabled.");
    }
  }
}

async function ensurePortalCancelAtPeriodEnd(stripe: Stripe): Promise<void> {
  const listed = await stripe.billingPortal.configurations.list({ limit: 10 });
  const active = listed.data.filter((config) => config.active);
  const target = active.find((config) => config.is_default) ?? active[0];

  console.log("\nCustomer portal");
  if (!target) {
    const created = await stripe.billingPortal.configurations.create({
      business_profile: {
        headline: `${BILLING_OFFER.productName} billing`,
      },
      features: {
        customer_update: {
          enabled: true,
          allowed_updates: ["email", "address", "name", "tax_id"],
        },
        invoice_history: { enabled: true },
        payment_method_update: { enabled: true },
        subscription_cancel: {
          enabled: true,
          mode: "at_period_end",
          proration_behavior: "none",
        },
      },
    });
    console.log(`  Created portal configuration ${created.id} (cancel at period end).`);
    return;
  }

  const cancel = target.features.subscription_cancel;
  const alreadyAtPeriodEnd =
    cancel?.enabled && cancel.mode === "at_period_end";
  if (alreadyAtPeriodEnd) {
    console.log(
      `  ${target.id} already cancels at period end (default=${target.is_default}).`
    );
    return;
  }

  await stripe.billingPortal.configurations.update(target.id, {
    features: {
      subscription_cancel: {
        enabled: true,
        mode: "at_period_end",
        proration_behavior: "none",
      },
      payment_method_update: { enabled: true },
      invoice_history: { enabled: true },
    },
  });
  console.log(`  Updated ${target.id} so portal cancel is at period end.`);
}

async function main(): Promise<void> {
  loadEnvLocal();
  const stripe = new Stripe(requireTestSecret());

  console.log("Stripe TEST offer");
  console.log(
    `  ${BILLING_OFFER.productName}: $${BILLING_OFFER.monthlyAmountUsd}/${BILLING_OFFER.interval}, ${BILLING_OFFER.trialDays}-day Checkout trial, card required.`
  );
  console.log("  Trial is applied in Checkout (trial_period_days), not on the Price.");
  console.log("  BILLING_ENFORCEMENT stays off until we say otherwise.");

  const { productId, priceId, created, replacedConfiguredPrice } =
    await findOrCreateMonthlyPrice(stripe);
  console.log(`\nProduct ${productId}`);
  console.log(`Price   ${priceId}${created ? " (created or newly matched)" : " (existing)"}`);
  if (replacedConfiguredPrice) {
    console.log(
      `Replace STRIPE_PRICE_ID_MONTHLY ${replacedConfiguredPrice} with ${priceId} in Vercel (Preview + Production).`
    );
  } else {
    console.log("Set STRIPE_PRICE_ID_MONTHLY to that Price id in Vercel (Preview + Production).");
  }
  if (updateEnvLocalPriceId(priceId)) {
    console.log("Updated STRIPE_PRICE_ID_MONTHLY in local .env.local.");
  }
  console.log("Do not set a live Price or sk_live_ key.");

  await reportWebhooks(stripe);
  await ensurePortalCancelAtPeriodEnd(stripe);

  console.log("\nIn-app cancel-at-period-end is POST /api/billing/subscription.");
  console.log("HubSpot uninstall schedules the same cancel via Stripe.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
