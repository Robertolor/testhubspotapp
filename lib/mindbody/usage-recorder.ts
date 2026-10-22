import { getSupabase } from "@/lib/db/client";
import { logAppWarn } from "@/lib/log/safe";
import type { MindbodyCallRow } from "@/lib/mindbody/usage";

/** A full sync writes its calls every this many, so a crash loses at most this many. */
export const MINDBODY_USAGE_BATCH_SIZE = 200;

/**
 * Write buffered calls to mindbody_api_calls and empty the buffer. Never
 * throws: a failed write is logged and the sync carries on.
 */
export async function flushMindbodyUsage(buffer: MindbodyCallRow[]): Promise<void> {
  if (buffer.length === 0) return;
  const rows = buffer.splice(0, buffer.length);
  try {
    const { error } = await getSupabase().from("mindbody_api_calls").insert(rows);
    if (error) {
      logAppWarn("mindbody_usage", {
        outcome: "write_failed",
        rows: rows.length,
        message: error.message,
      });
    }
  } catch (error) {
    logAppWarn("mindbody_usage", {
      outcome: "write_failed",
      rows: rows.length,
      message: error instanceof Error ? error.message : "unknown error",
    });
  }
}
