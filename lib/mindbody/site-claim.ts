import { getSupabase } from "@/lib/db/client";

/**
 * One HubSpot portal per Mindbody site (security audit RSA-001). Mindbody's
 * activation approves MethodData for a site, not a particular portal, so without
 * this any portal could connect any site that has approved MethodData.
 *
 * Mindbody's public developer sandbox (-99) stays shared by test portals.
 */
export const MINDBODY_SANDBOX_SITE_ID = -99;

export const SITE_ALREADY_CONNECTED_MESSAGE =
  "This Mindbody site is already connected to another HubSpot account. Each Mindbody site can be connected to one HubSpot account. If this is your studio, contact support.";

export function isSharedSandboxSite(siteId: number): boolean {
  return siteId === MINDBODY_SANDBOX_SITE_ID;
}

export type SiteHolderRow = { tenant_id: string; created_at: string };

/**
 * "new-claim": refuse if any other portal holds the site (saving a Site ID).
 * "first-wins": refuse only if another portal connected the site earlier
 * (activation check), so an existing first holder keeps working.
 */
export function siteConflict(
  rows: SiteHolderRow[],
  siteId: number,
  tenantId: string,
  mode: "new-claim" | "first-wins"
): boolean {
  if (isSharedSandboxSite(siteId)) return false;
  const others = rows.filter((row) => row.tenant_id !== tenantId);
  if (others.length === 0) return false;
  if (mode === "new-claim") return true;

  const own = rows.find((row) => row.tenant_id === tenantId);
  if (!own) return true;
  const ownTime = Date.parse(own.created_at);
  return others.some((row) => {
    const time = Date.parse(row.created_at);
    return time < ownTime || (time === ownTime && row.tenant_id < tenantId);
  });
}

/** Throws on database errors, so callers fail closed. */
export async function isSiteHeldByAnotherTenant(
  siteId: number,
  tenantId: string,
  mode: "new-claim" | "first-wins"
): Promise<boolean> {
  if (isSharedSandboxSite(siteId)) return false;
  const { data, error } = await getSupabase()
    .from("mindbody_accounts")
    .select("tenant_id, created_at")
    .eq("site_id", siteId);
  if (error) throw error;
  return siteConflict((data ?? []) as SiteHolderRow[], siteId, tenantId, mode);
}

/** Postgres unique violation on the one-portal-per-site index. */
export function isSiteUniqueViolation(
  error: { code?: string; message?: string } | null
): boolean {
  return Boolean(
    error && error.code === "23505" && /mindbody_accounts_site_id_one_portal/i.test(error.message ?? "")
  );
}
