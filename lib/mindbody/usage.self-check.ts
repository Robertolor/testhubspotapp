import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

// Fake Supabase and Mindbody: every request goes through this fetch stub, so
// the check needs no network and no real keys.
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://usage-check.supabase.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "usage-check-service-role";
process.env.MINDBODY_DEVELOPER_API_KEY = "methoddata-dev-key";

type InsertedRow = Record<string, unknown>;
const inserts: InsertedRow[][] = [];
const mindbodyUrls: string[] = [];
let mindbodyMode: "ok" | "throw" = "ok";
let supabaseMode: "ok" | "fail" = "ok";

/** The first row of the first insert; a function so asserts don't narrow it. */
function firstRow(): InsertedRow {
  return inserts[0]?.[0] ?? {};
}

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url.startsWith(process.env.NEXT_PUBLIC_SUPABASE_URL!)) {
    assert(url.includes("/rest/v1/mindbody_api_calls"), `unexpected Supabase call ${url}`);
    if (supabaseMode === "fail") {
      return new Response(JSON.stringify({ message: "boom" }), { status: 500 });
    }
    inserts.push(JSON.parse(String(init?.body)) as InsertedRow[]);
    return new Response(null, { status: 201 });
  }
  mindbodyUrls.push(url);
  if (mindbodyMode === "throw") throw new Error("network down");
  return new Response("{}", { status: url.includes("throttle") ? 429 : 200 });
}) as typeof fetch;

async function main() {
  const usage = await import("./usage");
  const { mindbodyFetch } = await import("./http");
  const { withMindbodyUsage, setMindbodyUsageSyncRun } = await import("./usage-context");
  const { MINDBODY_USAGE_BATCH_SIZE } = await import("./usage-recorder");

  // Endpoint and purpose: paths only, IDs collapsed, never a query string.
  assert(usage.normalizeMindbodyEndpoint("/client/clients?ClientIds=42") === "/client/clients", "query string must be dropped");
  assert(
    usage.normalizeMindbodyEndpoint("/subscriptions/3F2504E0-4F89-11D3-9A0C-0305E82C3301") === "/subscriptions/:id",
    "subscription ids must collapse to :id"
  );
  assert(usage.normalizeMindbodyEndpoint("/Client/AddClient") === "/client/addclient", "endpoints are lowercase");
  assert(/^\/[a-z0-9/:_-]*$/.test(usage.normalizeMindbodyEndpoint("/odd path/é.x")), "endpoint must fit the table CHECK");
  assert(usage.mindbodyCallPurpose("public", "GET", "/client/clients", { ClientIds: "1" }) === "read_client", "ClientIds = read_client");
  assert(usage.mindbodyCallPurpose("public", "GET", "/client/clients", { Limit: "100" }) === "list_clients", "paging = list_clients");
  assert(usage.mindbodyCallPurpose("public", "post", "/usertoken/issue") === "token", "token issue");
  assert(usage.mindbodyCallPurpose("public", "GET", "/client/customclientfields") === "custom_fields", "catalog");
  assert(usage.mindbodyCallPurpose("push", "DELETE", "/subscriptions/x") === "push_subscription", "push api");
  assert(usage.mindbodyCallPurpose("public", "GET", "/class/classes") === "other", "unmapped = other");
  assert(usage.mindbodyKeyOwner("methoddata-dev-key") === "methoddata", "developer key = methoddata");
  assert(usage.mindbodyKeyOwner("studio-key") === "studio", "studio key = studio");
  assert(usage.mindbodyKeyOwner("x", undefined) === "studio", "no developer key configured = studio");

  // Calls inside a context are written once, at the end, with the reason.
  await withMindbodyUsage({ trigger: "test_sync", tenantId: "tenant-1" }, async () => {
    setMindbodyUsageSyncRun("00000000-0000-0000-0000-000000000001");
    await mindbodyFetch({ api: "public", method: "GET", path: "/client/clients", query: { ClientIds: "42" }, apiKey: "studio-key", siteId: 7 });
    await mindbodyFetch({ api: "push", method: "GET", path: "/subscriptions", apiKey: "methoddata-dev-key" });
    assert(inserts.length === 0, "calls must be buffered until the context ends");
  });
  assert(inserts.length === 1 && inserts[0].length === 2, "one batch insert of two rows");
  const [read, push] = inserts[0];
  assert(read.trigger === "test_sync" && read.tenant_id === "tenant-1", "trigger and tenant from the context");
  assert(read.purpose === "read_client" && read.endpoint === "/client/clients", "purpose and endpoint");
  assert(read.site_id === 7 && read.status === 200 && read.key_owner === "studio", "site, status, studio key");
  assert(read.sync_run_id === "00000000-0000-0000-0000-000000000001", "sync run linked");
  assert(push.api === "push" && push.key_owner === "methoddata", "push api on Method Data's key");
  assert(!JSON.stringify(inserts[0]).includes("42"), "no client id may be stored");
  assert(mindbodyUrls[0].includes("ClientIds=42"), "query string still reaches Mindbody");

  // Nested context: inherits the tenant, overrides the trigger.
  inserts.length = 0;
  await withMindbodyUsage({ trigger: "settings_save", tenantId: "tenant-2" }, async () => {
    await withMindbodyUsage({ trigger: "mapping_catalog" }, () =>
      mindbodyFetch({ api: "public", method: "GET", path: "/client/customclientfields", apiKey: "k", siteId: 1 })
    );
  });
  assert(inserts.length === 1 && firstRow().trigger === "mapping_catalog", "inner trigger wins");
  assert(firstRow().tenant_id === "tenant-2", "tenant inherited from outer context");

  // An explicit tenant (the account's) wins over the context.
  inserts.length = 0;
  await withMindbodyUsage({ trigger: "mindbody_webhook", tenantId: "tenant-3" }, () =>
    mindbodyFetch({ api: "public", method: "GET", path: "/sale/sales", apiKey: "k", siteId: 1, tenantId: "tenant-4" })
  );
  assert(firstRow().tenant_id === "tenant-4", "request tenantId overrides context");

  // Outside any context: written at once, tagged unknown.
  inserts.length = 0;
  await mindbodyFetch({ api: "public", method: "GET", path: "/site/sites", apiKey: "k", siteId: 1 });
  assert(inserts.length === 1 && firstRow().trigger === "unknown", "untagged call written immediately");

  // A call finishing after its context ended is still written.
  inserts.length = 0;
  let late: Promise<Response> | undefined;
  await withMindbodyUsage({ trigger: "studio_name", tenantId: "tenant-5" }, async () => {
    late = new Promise((resolve) => setTimeout(resolve, 10)).then(() =>
      mindbodyFetch({ api: "public", method: "GET", path: "/site/sites", apiKey: "k", siteId: 1 })
    );
  });
  await late;
  assert(inserts.length === 1 && firstRow().trigger === "studio_name", "late call written on its own");

  // Network errors are recorded with status 0 and still thrown.
  inserts.length = 0;
  mindbodyMode = "throw";
  let threw = false;
  await withMindbodyUsage({ trigger: "hubspot_webhook", tenantId: "tenant-6" }, async () => {
    try {
      await mindbodyFetch({ api: "public", method: "POST", path: "/client/updateclient", apiKey: "k", siteId: 1, body: {} });
    } catch {
      threw = true;
    }
  });
  mindbodyMode = "ok";
  assert(threw, "fetch errors must reach the caller");
  assert(firstRow().status === 0 && firstRow().purpose === "write_client", "status 0 for no response");

  // 429s keep their status (Mindbody reportedly doesn't bill them).
  inserts.length = 0;
  await withMindbodyUsage({ trigger: "replay", tenantId: "tenant-7" }, () =>
    mindbodyFetch({ api: "public", method: "GET", path: "/throttle", apiKey: "k", siteId: 1 })
  );
  assert(firstRow().status === 429, "429 recorded");

  // Long runs flush in batches.
  inserts.length = 0;
  await withMindbodyUsage({ trigger: "manual_full_sync", tenantId: "tenant-8" }, async () => {
    for (let i = 0; i < MINDBODY_USAGE_BATCH_SIZE + 5; i++) {
      await mindbodyFetch({ api: "public", method: "GET", path: "/client/clients", query: { ClientIds: String(i) }, apiKey: "k", siteId: 1 });
    }
    assert(inserts.length === 1 && inserts[0].length === MINDBODY_USAGE_BATCH_SIZE, "flush at batch size");
  });
  assert(inserts.length === 2 && inserts[1].length === 5, "remainder flushed at the end");

  // A failed write never breaks the sync.
  supabaseMode = "fail";
  const result = await withMindbodyUsage({ trigger: "test_sync", tenantId: "tenant-9" }, async () => {
    await mindbodyFetch({ api: "public", method: "GET", path: "/site/sites", apiKey: "k", siteId: 1 });
    return "done";
  });
  supabaseMode = "ok";
  assert(result === "done", "usage write failure must not throw");

  // Guardrail: nothing calls Mindbody except lib/mindbody/http.ts.
  const root = process.cwd();
  const allowed = new Set(["lib/mindbody/http.ts", "lib/mindbody/config.ts"]);
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) {
        walk(path);
        continue;
      }
      if (!/\.(ts|tsx)$/.test(name) || name.endsWith(".self-check.ts")) continue;
      const rel = relative(root, path).replace(/\\/g, "/");
      if (allowed.has(rel)) continue;
      const source = readFileSync(path, "utf8");
      if (/MINDBODY_PUBLIC_API|MINDBODY_WEBHOOKS_API|mindbodyonline\.com/.test(source)) {
        offenders.push(rel);
      }
    }
  };
  walk(join(root, "lib"));
  walk(join(root, "app"));
  assert(
    offenders.length === 0,
    `Mindbody must be called through lib/mindbody/http.ts (mindbodyFetch); found: ${offenders.join(", ")}`
  );

  // Every work entry point sets a reason.
  const dispatch = readFileSync(join(root, "lib/queue/dispatch.ts"), "utf8");
  for (const trigger of ["manual_full_sync", "test_sync", "replay"]) {
    assert(dispatch.includes(`"${trigger}"`), `dispatch.ts must tag ${trigger}`);
  }
  const worker = readFileSync(join(root, "lib/queue/worker.ts"), "utf8");
  assert((worker.match(/withMindbodyUsage\(/g) ?? []).length >= 3, "worker.ts must tag every job type");
  const runs = readFileSync(join(root, "lib/sync/runs.ts"), "utf8");
  assert(runs.includes("setMindbodyUsageSyncRun("), "createSyncRun must link calls to the run");
  for (const route of ["activation/route.ts", "activation/check/route.ts"]) {
    const source = readFileSync(join(root, "app/api/tenants/[tenantId]/mindbody", route), "utf8");
    assert(source.includes('trigger: "activation"'), `mindbody/${route} must tag its calls as activation`);
  }

  console.log("mindbody usage self-check passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
