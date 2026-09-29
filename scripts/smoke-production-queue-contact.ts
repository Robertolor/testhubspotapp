/**
 * Production-path contact Test Sync: enqueue to SQS, Lambda worker, same pin.
 * Runs Mindbody → HubSpot, then HubSpot → Mindbody, restores settings and names.
 * Prints ids/counts only.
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
import { parseSyncOnlyClientIds } from "@/lib/mindbody/lockdown";
import { decryptStoredText } from "@/lib/crypto/stored-text";
import { getSupabase } from "@/lib/db/client";
import { getQueueConfig } from "@/lib/queue/config";
import { dispatchTestSync } from "@/lib/queue/dispatch";

const TENANT_ID = "97a3b9c7-74c9-44ff-9201-eec8735e2154";
const PORTAL_ID = 50339335;
const PIN = "100014053";
const MARKER = "PinQ2";
const ECHO_WAIT_MS = 11_000;
const POLL_MS = 3_000;
const POLL_TIMEOUT_MS = 120_000;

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

async function getDirection(): Promise<string> {
  const { data, error } = await getSupabase()
    .from("sync_settings")
    .select("contacts_direction")
    .eq("tenant_id", TENANT_ID)
    .single();
  if (error || !data) throw new Error("sync_settings not found");
  return String(data.contacts_direction);
}

async function setDirection(direction: string): Promise<void> {
  const { error } = await getSupabase()
    .from("sync_settings")
    .update({
      contacts_direction: direction,
      updated_at: new Date().toISOString(),
    })
    .eq("tenant_id", TENANT_ID);
  if (error) throw error;
}

async function waitForRun(startedAfterIso: string): Promise<{
  id: string;
  status: string;
  records_processed: number;
  records_failed: number;
}> {
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const { data, error } = await getSupabase()
      .from("sync_runs")
      .select(
        "id,status,records_processed,records_failed,started_at,completed_at,metadata,entity_type"
      )
      .eq("tenant_id", TENANT_ID)
      .eq("entity_type", "contact")
      .gt("started_at", startedAfterIso)
      .order("started_at", { ascending: false })
      .limit(1);
    if (error) throw error;
    const run = data?.[0];
    if (run && run.status !== "running") {
      return {
        id: String(run.id),
        status: String(run.status),
        records_processed: Number(run.records_processed ?? 0),
        records_failed: Number(run.records_failed ?? 0),
      };
    }
    await sleep(POLL_MS);
  }
  throw new Error("Timed out waiting for production test_sync run");
}

async function loadEvents(runId: string): Promise<
  Array<{ source_id: string | null; direction: string | null; status: string }>
> {
  const { data, error } = await getSupabase()
    .from("sync_events")
    .select("source_id,direction,status,message")
    .eq("sync_run_id", runId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    source_id: decryptStoredText((row.source_id as string | null) ?? null),
    direction: (row.direction as string | null) ?? null,
    status: String(row.status),
  }));
}

async function main(): Promise<void> {
  loadEnvLocal();

  const pin = parseSyncOnlyClientIds();
  if (pin.length !== 1 || pin[0] !== PIN) {
    throw new Error(`Pin must be exactly ${PIN}`);
  }
  if (!getQueueConfig().enabled) {
    throw new Error("SQS_QUEUE_URL must be set so this hits Lambda, not inline");
  }

  const hubspot = await getHubspotAccountByPortal(PORTAL_ID);
  if (!hubspot || hubspot.tenant_id !== TENANT_ID) {
    throw new Error("Sandbox portal/tenant mismatch");
  }
  const mindbody = await getMindbodyAccountByTenant(TENANT_ID);
  if (!mindbody || mindbody.site_id === 5721493) {
    throw new Error("Refusing this smoke on a locked live Mindbody site");
  }

  const original = await fetchMindbodyClient(mindbody, PIN);
  if (!original?.Email?.includes("@")) {
    throw new Error(`Pinned client ${PIN} missing`);
  }
  const originalFirst = original.FirstName ?? "";
  const originalLast = original.LastName ?? "";
  const savedDirection = await getDirection();

  const accessToken = await getValidAccessToken(hubspot);
  let hubspotId = await searchContactByMindbodyId(accessToken, PIN);
  let hsOriginalFirst = "";

  const summary: Record<string, unknown> = {
    queueEnabled: true,
    pin: PIN,
    savedDirection,
  };

  try {
    await setDirection("mb_to_hs");
    const forwardStarted = new Date().toISOString();
    await dispatchTestSync(TENANT_ID, "contact");
    const forward = await waitForRun(forwardStarted);
    const forwardEvents = await loadEvents(forward.id);
    const extraForward = forwardEvents.filter(
      (event) => event.source_id && event.source_id !== PIN
    );
    if (extraForward.length > 0) {
      throw new Error("Forward run touched a source id besides the pin");
    }
    summary.forward = {
      runId: forward.id,
      status: forward.status,
      processed: forward.records_processed,
      failed: forward.records_failed,
      eventCount: forwardEvents.length,
    };

    hubspotId = await searchContactByMindbodyId(accessToken, PIN);
    if (!hubspotId) throw new Error("Pinned client has no HubSpot contact after forward sync");
    const hs = await getContact(accessToken, hubspotId, ["firstname"]);
    hsOriginalFirst = hs.firstname ?? "";
    await updateContact(accessToken, hubspotId, { firstname: MARKER });

    console.log("waiting for echo window");
    await sleep(ECHO_WAIT_MS);

    await setDirection("hs_to_mb");
    const reverseStarted = new Date().toISOString();
    await dispatchTestSync(TENANT_ID, "contact");
    const reverse = await waitForRun(reverseStarted);
    const reverseEvents = await loadEvents(reverse.id);
    const extraReverse = reverseEvents.filter((event) => {
      if (!event.source_id) return false;
      return event.source_id !== PIN && event.source_id !== hubspotId;
    });
    if (extraReverse.length > 0) {
      throw new Error("Reverse run touched a source id besides the pin");
    }

    const afterMb = await fetchMindbodyClient(mindbody, PIN);
    if ((afterMb?.FirstName ?? "") !== MARKER) {
      throw new Error("Mindbody first name did not receive the queued HubSpot marker");
    }

    summary.reverse = {
      runId: reverse.id,
      status: reverse.status,
      processed: reverse.records_processed,
      failed: reverse.records_failed,
      eventCount: reverseEvents.length,
      hubspotContactId: hubspotId,
      markerApplied: true,
    };
  } finally {
    try {
      await addOrUpdateMindbodyClient(mindbody, {
        Id: PIN,
        Email: original.Email,
        FirstName: originalFirst || "Test",
        LastName: originalLast || "Contact",
      });
    } catch (error) {
      summary.restoreMindbodyError =
        error instanceof Error ? error.message : "restore mb failed";
    }
    if (hubspotId) {
      try {
        await updateContact(accessToken, hubspotId, {
          firstname: hsOriginalFirst,
        });
      } catch (error) {
        summary.restoreHubspotError =
          error instanceof Error ? error.message : "restore hs failed";
      }
    }
    await setDirection(savedDirection);
    summary.restoredDirection = await getDirection();
  }

  console.log(JSON.stringify({ ok: true, ...summary }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
