import { NextRequest, NextResponse } from "next/server";
import { decryptWebhookPayload } from "@/lib/crypto/payload";
import { getSupabase } from "@/lib/db/client";
import type { WebhookSource } from "@/lib/db/types";
import { hasCronSecret } from "@/lib/http/cron-auth";
import { errorMessage, logAppError, logAppInfo, logAppWarn } from "@/lib/log/safe";
import { isSyncPaused } from "@/lib/ops/switches";
import { getQueueConfig } from "@/lib/queue/config";
import { dispatchProcessWebhook } from "@/lib/queue/dispatch";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** SQS sends are quick; inline processing calls HubSpot and Mindbody per row. */
const QUEUE_BATCH_LIMIT = 100;
const INLINE_BATCH_LIMIT = 20;
/** Stop starting new rows near maxDuration; the rest go next hour. */
const TIME_BUDGET_MS = 240_000;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Hourly. Sends webhook deliveries held while SYNC_PAUSED was on (status
 * "received", see lib/queue/hold.ts) through the normal dispatch path. Each
 * row is claimed ("received" → "queued") before it is sent, so overlapping
 * runs cannot send it twice. Does nothing while sync is paused.
 */
export async function GET(request: NextRequest) {
  if (!hasCronSecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (isSyncPaused()) {
    logAppInfo("dispatch_held", { outcome: "skipped_sync_paused" });
    return NextResponse.json({ ok: true, paused: true, dispatched: 0 });
  }

  const startedAt = Date.now();
  const supabase = getSupabase();
  const limit = getQueueConfig().enabled ? QUEUE_BATCH_LIMIT : INLINE_BATCH_LIMIT;

  const { data: rows, error } = await supabase
    .from("webhook_deliveries")
    .select("id, tenant_id, source, payload")
    .eq("status", "received")
    .not("tenant_id", "is", null)
    .gt("created_at", new Date(startedAt - MAX_AGE_MS).toISOString())
    .order("created_at", { ascending: true })
    .limit(limit);

  if (error) {
    logAppError("dispatch_held", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  let dispatched = 0;
  let failed = 0;
  let deferred = 0;
  for (const row of rows ?? []) {
    if (Date.now() - startedAt > TIME_BUDGET_MS) {
      deferred += 1;
      continue;
    }

    const { data: claimed, error: claimError } = await supabase
      .from("webhook_deliveries")
      .update({ status: "queued" })
      .eq("id", row.id)
      .eq("status", "received")
      .select("id");
    if (claimError || !claimed?.length) continue;

    try {
      await dispatchProcessWebhook({
        tenantId: row.tenant_id as string,
        source: row.source as WebhookSource,
        deliveryId: row.id as string,
        payload: decryptWebhookPayload(row.payload),
        trigger: "held_redispatch",
      });
      dispatched += 1;
    } catch (dispatchError) {
      failed += 1;
      // Put it back so the next run retries it.
      await supabase
        .from("webhook_deliveries")
        .update({ status: "received" })
        .eq("id", row.id)
        .eq("status", "queued");
      logAppWarn("dispatch_held", {
        tenantId: row.tenant_id as string,
        deliveryId: row.id as string,
        outcome: "dispatch_failed",
        message: errorMessage(dispatchError),
      });
    }
  }

  logAppInfo("dispatch_held", { found: rows?.length ?? 0, dispatched, failed, deferred });
  return NextResponse.json({ ok: failed === 0, dispatched, failed, deferred });
}
