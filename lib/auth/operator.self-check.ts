import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  decodeOperatorSession,
  encodeOperatorSession,
  hashOperatorPassword,
  newOperatorSession,
  verifyOperatorPassword,
} from "./operator";
import {
  dailyCallsByGroup,
  parseMonth,
  projectMonthEnd,
  TRIGGER_GROUPS,
  triggerGroup,
} from "../ops/usage-data";
import { MINDBODY_USAGE_TRIGGERS } from "../mindbody/usage-context";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const saved = { ops: process.env.OPS_SESSION_SECRET, studio: process.env.SESSION_SECRET };

try {
  // Password hashing: right password only, cheap cost here to keep the check fast.
  const cheap = { N: 1024, r: 8, p: 1 };
  const hash = hashOperatorPassword("correct horse battery staple", cheap);
  assert(hash.startsWith("scrypt:1024:8:1:"), "hash format");
  assert(!hash.includes("$"), "no $ in the hash (.env files would expand it)");
  assert(!hash.includes("correct horse"), "hash must not contain the password");
  assert(verifyOperatorPassword("correct horse battery staple", hash), "right password accepted");
  assert(!verifyOperatorPassword("correct horse battery stapl", hash), "wrong password rejected");
  assert(!verifyOperatorPassword("", hash), "empty password rejected");
  assert(!verifyOperatorPassword("x", undefined), "no hash configured = rejected");
  assert(!verifyOperatorPassword("x", "plain-text-password"), "non-hash value rejected");
  assert(hashOperatorPassword("same", cheap) !== hashOperatorPassword("same", cheap), "salted");

  // Sessions: signed with OPS_SESSION_SECRET, never the studio secret.
  process.env.SESSION_SECRET = "studio-secret-studio-secret-studio-secret";
  process.env.OPS_SESSION_SECRET = "ops-secret-ops-secret-ops-secret-ops-secret";
  const session = newOperatorSession();
  const token = encodeOperatorSession(session);
  assert(decodeOperatorSession(token)?.sid === session.sid, "valid token accepted");
  assert(decodeOperatorSession(undefined) === null, "no cookie = no session");
  const [body, sig] = token.split(".");
  const forged = Buffer.from(JSON.stringify({ ...session, exp: Date.now() + 1e12 })).toString("base64url");
  assert(decodeOperatorSession(`${forged}.${sig}`) === null, "edited payload rejected");
  assert(decodeOperatorSession(`${body}.x${sig.slice(1)}`) === null, "bad signature rejected");
  const expired = encodeOperatorSession({ ...session, exp: Date.now() - 1 });
  assert(decodeOperatorSession(expired) === null, "expired session rejected");
  const notOperator = encodeOperatorSession({ ...session, role: "studio" as "operator" });
  assert(decodeOperatorSession(notOperator) === null, "wrong role rejected");

  process.env.OPS_SESSION_SECRET = "another-ops-secret-another-ops-secret-xx";
  assert(decodeOperatorSession(token) === null, "rotating the secret signs everyone out");

  process.env.OPS_SESSION_SECRET = process.env.SESSION_SECRET;
  let threw = false;
  try {
    encodeOperatorSession(session);
  } catch {
    threw = true;
  }
  assert(threw, "OPS_SESSION_SECRET must not equal SESSION_SECRET");

  process.env.OPS_SESSION_SECRET = "short";
  threw = false;
  try {
    encodeOperatorSession(session);
  } catch {
    threw = true;
  }
  assert(threw, "short OPS_SESSION_SECRET refused");
} finally {
  if (saved.ops === undefined) delete process.env.OPS_SESSION_SECRET;
  else process.env.OPS_SESSION_SECRET = saved.ops;
  if (saved.studio === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = saved.studio;
}

// Dashboard helpers.
for (const trigger of MINDBODY_USAGE_TRIGGERS) {
  const inGroups = TRIGGER_GROUPS.some((g) => (g.triggers as readonly string[]).includes(trigger));
  assert(inGroups, `trigger ${trigger} must belong to a chart group`);
}
assert(triggerGroup("something_new") === "other", "unknown triggers fold into Other");
assert(parseMonth("2026-10") === "2026-10-01" && parseMonth("2026-13") === null, "month parsing");
assert(parseMonth("x'; drop") === null, "month input is validated");
const filled = dailyCallsByGroup(
  [
    { day: "2026-10-02", tenant_id: "t", trigger: "mindbody_webhook", purpose: "read_client", key_owner: "studio", calls: 3, error_calls: 0, sync_runs: 0 },
    { day: "2026-10-02", tenant_id: "t", trigger: "replay", purpose: "read_client", key_owner: "studio", calls: 2, error_calls: 1, sync_runs: 0 },
  ],
  "2026-10-01",
  3
);
assert(filled.length === 3 && filled[0].total === 0, "days are zero-filled");
assert(filled[1].groups.webhooks === 3 && filled[1].groups.retries === 2 && filled[1].total === 5, "grouped by reason");
const now = new Date("2026-10-16T00:00:00Z");
assert(projectMonthEnd(150, "2026-10-01", now) === 310, "projection scales month-to-date");
assert(projectMonthEnd(150, "2026-09-01", now) === null, "no projection for past months");

// Demo data (/ops?demo=1): consistent, stable, and shows every kind of flag.
async function checkDemoData() {
  const { createDemoUsageSource } = await import("../ops/demo-data");
  const fixedNow = new Date("2026-10-26T12:00:00Z");
  const demo = createDemoUsageSource(fixedNow);
  const monthly = await demo.getMonthlyTotals();
  assert(monthly.length >= 3, "demo covers at least three months");
  for (const month of monthly) {
    const tenants = await demo.getTenantUsageForMonth(month.month);
    const sum = tenants.reduce((s, t) => s + t.calls, 0);
    assert(sum === month.calls, `demo ${month.month}: studio totals add up to the month`);
  }
  const flags = await demo.getUsageFlags({ fromDay: "2000-01-01" });
  for (const key of [
    "over_daily_budget",
    "repeated_full_syncs",
    "repeated_test_syncs",
    "token_storm",
    "throttled",
    "high_error_rate",
    "untagged",
  ] as const) {
    assert(flags.some((f) => f[key]), `demo data shows a ${key} flag`);
  }
  const again = await createDemoUsageSource(fixedNow).getMonthlyTotals();
  assert(JSON.stringify(again) === JSON.stringify(monthly), "demo data is stable between loads");
  const labels = await demo.getStudioLabels((await demo.getTenantUsageForMonth("2026-10-01")).map((t) => t.tenant_id ?? ""));
  assert(labels.size >= 90, "demo has ~100 named studios");
}

// /ops never uses the studio session, and the proxy gates it.
const proxy = readFileSync(join(process.cwd(), "proxy.ts"), "utf8");
assert(proxy.includes("isOpsPath(pathname)") && proxy.includes("opsProxy("), "proxy must route /ops separately");
assert(proxy.includes('"/ops/:path*"') && proxy.includes('"/api/ops/:path*"'), "proxy matcher must cover /ops");
for (const file of [
  "app/ops/(secure)/page.tsx",
  "app/ops/(secure)/studios/[tenantId]/page.tsx",
  "app/ops/(secure)/layout.tsx",
  "app/api/ops/login/route.ts",
]) {
  const source = readFileSync(join(process.cwd(), file), "utf8");
  assert(!source.includes("lib/auth/session"), `${file} must not use the studio session`);
}
for (const page of ["app/ops/(secure)/page.tsx", "app/ops/(secure)/studios/[tenantId]/page.tsx"]) {
  const source = readFileSync(join(process.cwd(), page), "utf8");
  assert(source.includes("await requireOperator("), `${page} must call requireOperator`);
}

checkDemoData()
  .then(() => console.log("operator auth self-check passed"))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
