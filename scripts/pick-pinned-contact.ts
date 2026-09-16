/**
 * Lists Mindbody client ids for the sandbox HubSpot portal so we can pin
 * exactly one contact. Prints ids and hasEmail only — never names or emails.
 *
 * Usage: npx tsx scripts/pick-pinned-contact.ts
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getHubspotAccountByPortal } from "@/lib/hubspot/tokens";
import {
  getMindbodyAccountByTenant,
  listMindbodyClients,
} from "@/lib/mindbody/client";
import {
  isContactSyncPinned,
  parseSyncOnlyClientIds,
} from "@/lib/mindbody/lockdown";

const SANDBOX_PORTAL_ID = 50339335;
const BLOCKED_PORTALS = new Set([244359900, 46455144]);
const BLOCKED_SITE_IDS = new Set([5721493]);

function loadEnvLocal(): void {
  const path = resolve(process.cwd(), ".env.local");
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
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

async function main(): Promise<void> {
  loadEnvLocal();

  const hubspot = await getHubspotAccountByPortal(SANDBOX_PORTAL_ID);
  if (!hubspot) {
    throw new Error(`No HubSpot account for portal ${SANDBOX_PORTAL_ID}`);
  }
  if (BLOCKED_PORTALS.has(hubspot.portal_id)) {
    throw new Error("Refusing to pick a contact on a blocked portal");
  }

  const mindbody = await getMindbodyAccountByTenant(hubspot.tenant_id);
  if (!mindbody) {
    throw new Error("Mindbody is not connected for this tenant");
  }
  if (BLOCKED_SITE_IDS.has(mindbody.site_id)) {
    throw new Error("Refusing to pick a contact on a locked live Mindbody site");
  }

  const clients = await listMindbodyClients(mindbody, 0, 50);
  const rows = clients.map((client) => ({
    id: client.Id,
    hasEmail: Boolean(client.Email?.includes("@")),
  }));
  const withEmail = rows.filter((row) => row.hasEmail);

  console.log(
    JSON.stringify(
      {
        portalId: hubspot.portal_id,
        tenantId: hubspot.tenant_id,
        siteId: mindbody.site_id,
        listed: rows.length,
        withEmail: withEmail.length,
        pinEnvSet: isContactSyncPinned(),
        pinIds: parseSyncOnlyClientIds(),
        clients: rows,
        suggestedId: withEmail[0]?.id ?? null,
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
