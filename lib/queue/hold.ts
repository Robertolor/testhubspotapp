import { errorMessage, logAppError } from "@/lib/log/safe";

/**
 * SYNC_PAUSED: mark a stored webhook delivery as held ("received") so
 * /api/cron/dispatch-held sends it after resume. Only held rows are re-sent,
 * so deliveries already in SQS or being processed are never sent twice.
 */
export async function holdDelivery(tenantId: string, deliveryId: string): Promise<void> {
  try {
    const { getSupabase } = await import("@/lib/db/client");
    const { error } = await getSupabase()
      .from("webhook_deliveries")
      .update({ status: "received" })
      .eq("id", deliveryId)
      .eq("tenant_id", tenantId)
      .eq("status", "queued");
    if (error) throw error;
  } catch (error) {
    // The row stays "queued" and will not be re-sent automatically; replay it from Reports.
    logAppError("hold_delivery", error, {
      tenantId,
      deliveryId,
      message: errorMessage(error),
    });
  }
}
