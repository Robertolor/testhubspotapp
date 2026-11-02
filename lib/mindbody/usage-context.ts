import { AsyncLocalStorage } from "node:async_hooks";
import type { MindbodyCallRow } from "@/lib/mindbody/usage";
import { flushMindbodyUsage } from "@/lib/mindbody/usage-recorder";

/**
 * Why Mindbody calls are being made. Set once where work starts (dispatch, the
 * SQS worker, a route) and read by lib/mindbody/http.ts for every call inside.
 */
export const MINDBODY_USAGE_TRIGGERS = [
  "mindbody_webhook",
  "hubspot_webhook",
  "manual_full_sync",
  "test_sync",
  "replay",
  "held_redispatch",
  "settings_save",
  "mapping_catalog",
  "studio_name",
  "activation",
  "tenant_delete",
  "ops_script",
  "unknown",
] as const;

export type MindbodyUsageTrigger = (typeof MINDBODY_USAGE_TRIGGERS)[number];

export interface MindbodyUsageContext {
  trigger: MindbodyUsageTrigger;
  tenantId?: string | null;
  syncRunId?: string | null;
  deliveryId?: string | null;
  /** Calls recorded in this context, written in one batch when it ends. */
  buffer: MindbodyCallRow[];
  /** Set once the context has been flushed; later calls are written at once. */
  closed?: boolean;
}

const storage = new AsyncLocalStorage<MindbodyUsageContext>();

export function currentMindbodyUsage(): MindbodyUsageContext | undefined {
  return storage.getStore();
}

/**
 * Run `work` with every Mindbody call inside it tagged with `trigger`. Fields
 * not given are inherited from an outer context. The calls are written when
 * `work` finishes (or fails), and in batches along the way.
 */
export async function withMindbodyUsage<T>(
  context: Omit<MindbodyUsageContext, "buffer" | "closed">,
  work: () => Promise<T>
): Promise<T> {
  const outer = storage.getStore();
  const inner: MindbodyUsageContext = {
    tenantId: outer?.tenantId,
    syncRunId: outer?.syncRunId,
    deliveryId: outer?.deliveryId,
    ...context,
    buffer: [],
  };
  try {
    return await storage.run(inner, work);
  } finally {
    inner.closed = true;
    await flushMindbodyUsage(inner.buffer);
  }
}

/** Link the calls that follow to a sync run (called by createSyncRun). */
export function setMindbodyUsageSyncRun(syncRunId: string): void {
  const context = storage.getStore();
  if (context) context.syncRunId = syncRunId;
}
