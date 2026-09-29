/**
 * Print id/name/dataType for specific Mindbody custom client fields.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getHubspotAccountByPortal } from "@/lib/hubspot/tokens";
import {
  getMindbodyAccountByTenant,
  listMindbodyCustomClientFieldDefinitions,
} from "@/lib/mindbody/client";

const PORTAL_ID = 50339335;
const TENANT_ID = "97a3b9c7-74c9-44ff-9201-eec8735e2154";
const IDS = new Set([17, 20, 23, 27]);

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
  const hubspot = await getHubspotAccountByPortal(PORTAL_ID);
  if (!hubspot || hubspot.tenant_id !== TENANT_ID) {
    throw new Error("Sandbox portal/tenant mismatch");
  }
  const mindbody = await getMindbodyAccountByTenant(TENANT_ID);
  if (!mindbody) throw new Error("Mindbody is not connected");
  const defs = await listMindbodyCustomClientFieldDefinitions(mindbody);
  const rows = defs
    .filter((item) => IDS.has(item.Id))
    .map((item) => ({
      id: item.Id,
      name: item.Name,
      dataType: item.DataType ?? null,
    }));
  console.log(JSON.stringify(rows, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
