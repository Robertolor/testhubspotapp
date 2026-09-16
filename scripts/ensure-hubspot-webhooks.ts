/**
 * Create HubSpot CRM webhook subscriptions for HUBSPOT_APP_ID.
 * Uses an installed portal token. Does not print secrets.
 *
 *   npx tsx scripts/ensure-hubspot-webhooks.ts
 */
import fs from "node:fs";
import path from "node:path";
import { getHubspotAccountByPortal } from "../lib/hubspot/tokens";
import { getValidAccessToken } from "../lib/hubspot/tokens";
import {
  ensureHubspotWebhookSubscriptions,
  listHubspotWebhookSubscriptions,
} from "../lib/hubspot/webhooks-register";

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
  const portals = (process.env.HUBSPOT_WEBHOOK_PORTAL_IDS ?? "")
    .split(",")
    .map((part) => Number(part.trim()))
    .filter((id) => Number.isFinite(id) && id !== 0);
  if (portals.length === 0) {
    throw new Error("Set HUBSPOT_WEBHOOK_PORTAL_IDS to a comma-separated list of portal ids");
  }
  let lastError = "No HubSpot account in the database";

  for (const portalId of portals) {
    const account = await getHubspotAccountByPortal(portalId);
    if (!account) continue;
    try {
      const token = await getValidAccessToken(account);
      const listed = await listHubspotWebhookSubscriptions(token);
      console.log(`portal ${portalId} list_status=${listed.status}`);
      if (!listed.ok) {
        lastError = listed.body.slice(0, 300);
        continue;
      }
      const result = await ensureHubspotWebhookSubscriptions(
        token,
        portalId,
        account.tenant_id
      );
      console.log("created", result.created.join(", ") || "(none)");
      console.log("already_active", result.skipped.join(", ") || "(none)");
      console.log("failed", result.failed.join(", ") || "(none)");
      const after = await listHubspotWebhookSubscriptions(token);
      console.log(
        "active_now",
        after.subscriptions
          .filter((row) => row.active)
          .map((row) =>
            row.propertyName
              ? `${row.eventType}:${row.propertyName}`
              : row.eventType
          )
          .join(", ") || "(none)"
      );
      return;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      console.log(`portal ${portalId} token_failed`);
    }
  }

  throw new Error(lastError);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
