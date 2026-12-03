import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  MINDBODY_SANDBOX_SITE_ID,
  isSharedSandboxSite,
  isSiteUniqueViolation,
  siteConflict,
  type SiteHolderRow,
} from "./site-claim";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const SITE = 12345;
const first: SiteHolderRow = { tenant_id: "tenant-a", created_at: "2026-10-01T00:00:00Z" };
const second: SiteHolderRow = { tenant_id: "tenant-b", created_at: "2026-11-01T00:00:00Z" };

// Sandbox -99 stays shared.
assert(isSharedSandboxSite(MINDBODY_SANDBOX_SITE_ID), "-99 is the shared sandbox");
assert(!isSharedSandboxSite(SITE), "real sites are not shared");
assert(
  !siteConflict([first, second], MINDBODY_SANDBOX_SITE_ID, "tenant-b", "new-claim"),
  "sandbox never conflicts"
);

// Saving a Site ID: any other holder blocks the claim.
assert(!siteConflict([], SITE, "tenant-a", "new-claim"), "free site can be claimed");
assert(!siteConflict([first], SITE, "tenant-a", "new-claim"), "own row is not a conflict");
assert(siteConflict([first], SITE, "tenant-b", "new-claim"), "site held by another portal is refused");

// Activation check: the first portal keeps the site, later ones are refused.
assert(!siteConflict([first, second], SITE, "tenant-a", "first-wins"), "first holder keeps working");
assert(siteConflict([first, second], SITE, "tenant-b", "first-wins"), "later holder is refused");
assert(siteConflict([first], SITE, "tenant-b", "first-wins"), "portal with no row is refused");
const tie: SiteHolderRow = { tenant_id: "tenant-c", created_at: first.created_at };
assert(
  siteConflict([first, tie], SITE, "tenant-c", "first-wins") !==
    siteConflict([first, tie], SITE, "tenant-a", "first-wins"),
  "same timestamp resolves to exactly one holder"
);

// Unique-index violation is recognised by name only.
assert(
  isSiteUniqueViolation({ code: "23505", message: 'duplicate key value violates unique constraint "mindbody_accounts_site_id_one_portal"' }),
  "site index violation recognised"
);
assert(
  !isSiteUniqueViolation({ code: "23505", message: "mindbody_accounts_tenant_id_key" }),
  "tenant index violation is not a site violation"
);

// Every path that saves or activates a site must apply the rule.
for (const [file, mode] of [
  ["app/api/tenants/[tenantId]/mindbody/activation/route.ts", '"new-claim"'],
  ["app/api/tenants/[tenantId]/mindbody/activation/check/route.ts", '"first-wins"'],
  ["app/api/tenants/[tenantId]/settings/route.ts", '"new-claim"'],
] as const) {
  const source = readFileSync(join(process.cwd(), file), "utf8");
  assert(
    source.includes("isSiteHeldByAnotherTenant") && source.includes(mode),
    `${file} must enforce one portal per Mindbody site`
  );
}

console.log("site-claim self-check passed");
