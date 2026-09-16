/**
 * Round-trip one pinned Mindbody client: MB→HS then HS→MB, then restore names.
 * Refuses to run unless MINDBODY_SYNC_ONLY_CLIENT_IDS is exactly one id.
 * Prints ids/lengths/actions only — never names, emails, or tokens.
 *
 * Does not change saved portal Settings. Overrides direction in memory.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getContact, searchContactByMindbodyId, updateContact } from "@/lib/hubspot/crm";
import { getHubspotAccountByPortal, getValidAccessToken } from "@/lib/hubspot/tokens";
import {
  addOrUpdateMindbodyClient,
  fetchMindbodyClient,
  getMindbodyAccountByTenant,
} from "@/lib/mindbody/client";
import {
  isPinnedMindbodyClient,
  parseSyncOnlyClientIds,
} from "@/lib/mindbody/lockdown";
import { getSupabase } from "@/lib/db/client";
import {
  syncContactHubspotToMindbody,
  syncContactMindbodyToHubspot,
} from "@/lib/sync/contacts";
import { normalizeSyncSettings } from "@/lib/sync/runtime-rules";
import type { SyncSettings } from "@/lib/db/types";

const SANDBOX_PORTAL_ID = 50339335;
const BLOCKED_PORTALS = new Set([244359900, 46455144]);
const BLOCKED_SITE_IDS = new Set([5721493]);
const MARKER = "PinSmk";
const ECHO_WAIT_MS = 11_000;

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

function sleep(ms: number): Promise<void> {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

async function loadSettings(tenantId: string): Promise<SyncSettings> {
  const { data, error } = await getSupabase()
    .from("sync_settings")
    .select("*")
    .eq("tenant_id", tenantId)
    .single();
  if (error || !data) throw new Error("Sync settings not found");
  return normalizeSyncSettings(data as Record<string, unknown>);
}

async function main(): Promise<void> {
  loadEnvLocal();

  const pin = parseSyncOnlyClientIds();
  if (pin.length !== 1) {
    throw new Error(
      "MINDBODY_SYNC_ONLY_CLIENT_IDS must be exactly one Mindbody client id"
    );
  }
  const clientId = pin[0];
  if (!isPinnedMindbodyClient(clientId) || isPinnedMindbodyClient("not-the-pin")) {
    throw new Error("Pin helper rejected the expected allow/deny pair");
  }

  const hubspot = await getHubspotAccountByPortal(SANDBOX_PORTAL_ID);
  if (!hubspot) {
    throw new Error(`No HubSpot account for portal ${SANDBOX_PORTAL_ID}`);
  }
  if (BLOCKED_PORTALS.has(hubspot.portal_id)) {
    throw new Error("Refusing smoke on a blocked portal");
  }

  const mindbody = await getMindbodyAccountByTenant(hubspot.tenant_id);
  if (!mindbody) throw new Error("Mindbody is not connected");
  if (BLOCKED_SITE_IDS.has(mindbody.site_id)) {
    throw new Error("Refusing smoke on a locked live Mindbody site");
  }

  const saved = await loadSettings(hubspot.tenant_id);
  const settings: SyncSettings = {
    ...saved,
    contacts_enabled: true,
    contacts_direction: "bidirectional",
  };

  const original = await fetchMindbodyClient(mindbody, clientId);
  if (!original) throw new Error(`Pinned Mindbody client ${clientId} not found`);
  if (!original.Email?.includes("@")) {
    throw new Error(`Pinned client ${clientId} has no email; pick another id`);
  }

  const originalFirst = original.FirstName ?? "";
  const originalLast = original.LastName ?? "";
  const runId = `pin-smoke-${Date.now()}`;

  const skipped = await syncContactMindbodyToHubspot(
    hubspot.tenant_id,
    hubspot,
    mindbody,
    settings,
    "not-the-pin",
    runId
  );
  if (skipped.action !== "skipped") {
    throw new Error("Unpinned client was not skipped");
  }

  const forward = await syncContactMindbodyToHubspot(
    hubspot.tenant_id,
    hubspot,
    mindbody,
    settings,
    clientId,
    runId
  );
  if (forward.action === "skipped" || !forward.hubspotId) {
    throw new Error(forward.reason ?? "Pinned MB→HS sync did not write HubSpot");
  }

  const accessToken = await getValidAccessToken(hubspot);
  const beforeHs = await getContact(accessToken, forward.hubspotId, [
    "firstname",
    "mindbody_client_id",
  ]);
  const hsOriginalFirst = beforeHs.firstname ?? "";
  await updateContact(accessToken, forward.hubspotId, {
    firstname: MARKER,
  });

  console.log("waiting for echo window");
  await sleep(ECHO_WAIT_MS);

  const reverse = await syncContactHubspotToMindbody(
    hubspot.tenant_id,
    hubspot,
    mindbody,
    settings,
    forward.hubspotId
  );
  if (reverse.action === "skipped") {
    throw new Error(reverse.reason ?? "Pinned HS→MB sync skipped");
  }
  if (reverse.mindbodyId !== clientId) {
    throw new Error("Reverse sync targeted a different Mindbody client");
  }

  const afterMb = await fetchMindbodyClient(mindbody, clientId);
  const afterFirst = afterMb?.FirstName ?? "";
  if (afterFirst !== MARKER) {
    throw new Error("Mindbody first name did not receive the HubSpot marker");
  }

  await addOrUpdateMindbodyClient(mindbody, {
    Id: clientId,
    Email: original.Email,
    FirstName: originalFirst || "Test",
    LastName: originalLast || "Contact",
  });
  await updateContact(accessToken, forward.hubspotId, {
    firstname: hsOriginalFirst,
  });

  const mappedHs = await searchContactByMindbodyId(accessToken, clientId);

  console.log(
    JSON.stringify(
      {
        ok: true,
        portalId: hubspot.portal_id,
        tenantId: hubspot.tenant_id,
        siteId: mindbody.site_id,
        mindbodyClientId: clientId,
        hubspotContactId: forward.hubspotId,
        mappedHubspotId: mappedHs,
        savedDirection: saved.contacts_direction,
        smokeDirection: settings.contacts_direction,
        forwardAction: forward.action,
        reverseAction: reverse.action,
        skippedOtherClient: skipped.action,
        originalFirstNameLength: originalFirst.length,
        restored: true,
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
