/**
 * Prove the worker loads tenants from Supabase (no SQS required).
 * Usage: npx tsx scripts/smoke-worker.ts
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PermanentJobError, processQueueMessage } from "../lib/queue/worker";
import { createQueueMessage } from "../lib/queue/message";

function loadEnvLocal(): void {
  const path = resolve(process.cwd(), ".env.local");
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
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
  const message = createQueueMessage({
    tenantId: "00000000-0000-4000-8000-000000000000",
    jobType: "test_sync",
    entityType: "contact",
  });

  try {
    await processQueueMessage(message);
    throw new Error("Expected unknown tenant to be dropped");
  } catch (error) {
    if (error instanceof PermanentJobError) {
      console.log(`Worker drop OK: ${error.message}`);
      return;
    }
    throw error;
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
