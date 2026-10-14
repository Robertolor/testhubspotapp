import { isRetentionPaused, isSyncPaused, SyncPausedError } from "./switches";
import { requireSyncNotPaused } from "./require";
import {
  dispatchBackfill,
  dispatchProcessWebhook,
  dispatchReplay,
  dispatchTestSync,
} from "@/lib/queue/dispatch";
import { processQueueMessage } from "@/lib/queue/worker";
import { createQueueMessage } from "@/lib/queue/message";

const TENANT = "00000000-0000-4000-8000-000000000001";
const DELIVERY = "00000000-0000-4000-8000-000000000002";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function rejectsPaused(run: () => Promise<unknown>, label: string) {
  try {
    await run();
  } catch (error) {
    assert(error instanceof SyncPausedError, `${label} throws SyncPausedError`);
    return;
  }
  throw new Error(`${label} should throw while paused`);
}

async function main() {
  // No Supabase env in this check: any DB access while paused would throw.
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;

  delete process.env.SYNC_PAUSED;
  delete process.env.RETENTION_PAUSED;
  assert(!isSyncPaused() && !isRetentionPaused(), "switches default to off");
  assert(requireSyncNotPaused() === null, "routes allowed when not paused");

  process.env.SYNC_PAUSED = "TRUE ";
  process.env.RETENTION_PAUSED = "true";
  assert(isSyncPaused() && isRetentionPaused(), "switches read true case-insensitively");

  const blocked = requireSyncNotPaused();
  assert(blocked?.status === 503, "sync routes return 503 while paused");

  await dispatchProcessWebhook({
    tenantId: "t1",
    source: "mindbody",
    deliveryId: "d1",
    payload: {},
  });
  await rejectsPaused(() => dispatchBackfill("t1", "contact"), "dispatchBackfill");
  await rejectsPaused(() => dispatchTestSync("t1", "contact"), "dispatchTestSync");
  await rejectsPaused(() => dispatchReplay("t1", "d1"), "dispatchReplay");

  await processQueueMessage(
    createQueueMessage({ tenantId: TENANT, jobType: "process_webhook", deliveryId: DELIVERY })
  );

  process.env.SYNC_PAUSED = "false";
  assert(!isSyncPaused(), "false turns sync back on");

  console.log("ops switches self-check passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
