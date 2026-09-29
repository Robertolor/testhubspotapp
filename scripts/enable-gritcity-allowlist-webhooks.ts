/**
 * Connect Gritcity Mindbody on the gritcitywellness HubSpot tenant in allowlist
 * mode: client.updated only, Robdev Test only. Does not run Test/Full Sync.
 *
 * Usage:
 *   npx tsx scripts/enable-gritcity-allowlist-webhooks.ts
 *   npx tsx scripts/enable-gritcity-allowlist-webhooks.ts --fire
 */
import { existsSync, readFileSync } from "fs";
import { resolve } from "path";
import { encryptSecret } from "../lib/crypto/secrets";
import { encryptStoredText } from "../lib/crypto/stored-text";
import { getSupabase } from "../lib/db/client";
import { MINDBODY_PUBLIC_API } from "../lib/mindbody/config";
import {
  isMindbodySiteLockedDown,
  parseLockdownClientIds,
} from "../lib/mindbody/lockdown";
import { ensureMindbodyWebhookSubscription } from "../lib/mindbody/webhooks-subscribe";
import { seedDefaultFieldMappings } from "../lib/sync/field-mappings";

function loadEnvLocal(): void {
  const path = resolve(process.cwd(), ".env.local");
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

async function fireAllowlistedUpdated(siteId: number, clientId: string): Promise<void> {
  const apiKey = requireEnv("MINDBODY_LIVE_API_KEY");
  const username = requireEnv("MINDBODY_LIVE_STAFF_USERNAME");
  const password = requireEnv("MINDBODY_LIVE_STAFF_PASSWORD");

  const tokenRes = await fetch(`${MINDBODY_PUBLIC_API}/usertoken/issue`, {
    method: "POST",
    headers: {
      "Api-Key": apiKey,
      SiteId: String(siteId),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ Username: username, Password: password }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!tokenRes.ok) {
    throw new Error(`Staff token failed: ${await tokenRes.text()}`);
  }
  const token = ((await tokenRes.json()) as { AccessToken: string }).AccessToken;

  const getUrl = new URL(`${MINDBODY_PUBLIC_API}/client/clients`);
  getUrl.searchParams.set("ClientIds", clientId);
  const getRes = await fetch(getUrl.toString(), {
    headers: {
      "Api-Key": apiKey,
      SiteId: String(siteId),
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(30_000),
  });
  if (!getRes.ok) {
    throw new Error(`Get client failed: ${await getRes.text()}`);
  }
  const existing = (
    (await getRes.json()) as {
      Clients?: Array<{
        Id?: string;
        FirstName?: string;
        LastName?: string;
        Email?: string;
        MobilePhone?: string;
        BirthDate?: string;
      }>;
    }
  ).Clients?.[0];
  if (!existing?.Id) {
    throw new Error(`Client ${clientId} not found`);
  }

  const nextPhone = existing.MobilePhone === "5550100777" ? "5550100888" : "5550100777";
  const updateRes = await fetch(`${MINDBODY_PUBLIC_API}/client/updateclient`, {
    method: "POST",
    headers: {
      "Api-Key": apiKey,
      SiteId: String(siteId),
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      Client: {
        Id: existing.Id,
        FirstName: existing.FirstName ?? "Robdev",
        LastName: existing.LastName ?? "Test",
        Email: existing.Email ?? "robdev.test@example.com",
        MobilePhone: nextPhone,
        BirthDate: existing.BirthDate ?? "1990-01-01T00:00:00",
      },
      CrossRegionalUpdate: false,
      Test: false,
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!updateRes.ok) {
    throw new Error(`UpdateClient failed: ${await updateRes.text()}`);
  }
  console.log(
    `Fired client.updated: ${existing.MobilePhone ?? "(none)"} → ${nextPhone}`
  );
}

async function main(): Promise<void> {
  loadEnvLocal();
  const webhookAppUrl = process.env.MINDBODY_WEBHOOK_APP_URL?.trim();
  if (webhookAppUrl) {
    process.env.NEXT_PUBLIC_APP_URL = webhookAppUrl;
  }

  const siteId = Number(requireEnv("MINDBODY_LIVE_SITE_ID"));
  if (!Number.isFinite(siteId) || siteId === 0) {
    throw new Error("MINDBODY_LIVE_SITE_ID must be a non-zero number");
  }
  if (!isMindbodySiteLockedDown(siteId)) {
    throw new Error(
      `Refusing site ${siteId}: add it to MINDBODY_LOCKDOWN_SITE_IDS first`
    );
  }
  const allowlistedClientId = parseLockdownClientIds()[0];
  if (!allowlistedClientId) {
    throw new Error("MINDBODY_LOCKDOWN_CLIENT_IDS is required");
  }

  const fire = process.argv.includes("--fire");
  const supabase = getSupabase();
  const tenantId = requireEnv("MINDBODY_LIVE_TENANT_ID");

  const upsertRow = {
    tenant_id: tenantId,
    site_id: siteId,
    api_key_encrypted: encryptSecret(requireEnv("MINDBODY_LIVE_API_KEY")),
    staff_username: encryptStoredText(requireEnv("MINDBODY_LIVE_STAFF_USERNAME")),
    staff_password_encrypted: encryptSecret(
      requireEnv("MINDBODY_LIVE_STAFF_PASSWORD")
    ),
    updated_at: new Date().toISOString(),
  };

  const { data: existing } = await supabase
    .from("mindbody_accounts")
    .select("tenant_id")
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("mindbody_accounts")
      .update(upsertRow)
      .eq("tenant_id", tenantId);
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from("mindbody_accounts")
      .insert(upsertRow);
    if (error) throw error;
  }
  console.log(`Saved Mindbody credentials for tenant ${tenantId} site ${siteId}`);

  const { error: settingsError } = await supabase
    .from("sync_settings")
    .update({
      contacts_enabled: true,
      contacts_direction: "mb_to_hs",
      deals_enabled: false,
      line_items_enabled: false,
      appointments_enabled: false,
      visits_enabled: false,
      updated_at: new Date().toISOString(),
    })
    .eq("tenant_id", tenantId);
  if (settingsError) throw settingsError;
  console.log("Sync settings: contacts mb_to_hs only; deals/line items off");

  await seedDefaultFieldMappings(tenantId);
  console.log("Default field mappings seeded if missing");

  await ensureMindbodyWebhookSubscription(tenantId, siteId);

  const { data: sub } = await supabase
    .from("mindbody_webhook_subscriptions")
    .select("subscription_id, status, webhook_url, event_ids")
    .eq("tenant_id", tenantId)
    .maybeSingle();
  console.log("Subscription:", sub);

  if (!fire) {
    console.log("\nSubscribe done. After production has this code, run with --fire");
    return;
  }

  await fireAllowlistedUpdated(siteId, allowlistedClientId);
  console.log("Wait up to 2 minutes, then check webhook_deliveries for this tenant.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
