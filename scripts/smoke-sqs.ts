/**
 * Send one SQS envelope (no secrets) to prove the app can enqueue.
 * Usage: npx tsx scripts/smoke-sqs.ts
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { enqueueJob } from "../lib/queue/sqs";
import { getQueueConfig } from "../lib/queue/config";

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
  const config = getQueueConfig();
  if (!config.enabled || !config.queueUrl || !config.region) {
    throw new Error("Set SQS_QUEUE_URL and AWS_REGION in .env.local first");
  }

  const tenantId = "00000000-0000-4000-8000-000000000000";
  await enqueueJob({
    tenantId,
    jobType: "test_sync",
    entityType: "contact",
  });

  console.log(
    `Sent test_sync for unknown tenant ${tenantId} to ${config.queueUrl}`
  );
  console.log(
    "Worker should load the tenant, drop it as not found, and not retry."
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
