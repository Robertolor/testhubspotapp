/**
 * Live-site capture mode. Gritcity (5721493) is always locked: client.updated
 * only, Robdev Test only. Extra site IDs can be added via MINDBODY_LOCKDOWN_SITE_IDS.
 */
import { MINDBODY_WEBHOOK_EVENTS } from "@/lib/mindbody/config";

export const GRITCITY_SITE_ID = 5721493;
export const ROBDEV_TEST_CLIENT_ID = "100006512";
export const GRITCITY_HUBSPOT_TENANT_ID =
  "4a4c580e-606a-4d25-8478-b7e3d70ecd21";
export const GRITCITY_HUBSPOT_PORTAL_ID = 244359900;

export const LOCKDOWN_WEBHOOK_EVENTS = ["client.updated"] as const;

export function parseLockdownSiteIds(
  raw = process.env.MINDBODY_LOCKDOWN_SITE_IDS
): number[] {
  if (!raw?.trim()) return [];
  return raw
    .split(",")
    .map((part) => Number(part.trim()))
    .filter((id) => Number.isFinite(id) && id !== 0);
}

export function isMindbodySiteLockedDown(siteId: number): boolean {
  return siteId === GRITCITY_SITE_ID || parseLockdownSiteIds().includes(siteId);
}

export function webhookEventIdsForSite(siteId: number): readonly string[] {
  if (isMindbodySiteLockedDown(siteId)) {
    return LOCKDOWN_WEBHOOK_EVENTS;
  }
  return MINDBODY_WEBHOOK_EVENTS;
}

export function extractMindbodyWebhookClientId(
  payload: Record<string, unknown>
): string {
  const data = (payload.eventData ?? payload.data ?? payload) as Record<
    string,
    unknown
  >;
  return String(data.clientId ?? data.Id ?? "").trim();
}

export function isAllowlistedMindbodyClient(
  siteId: number,
  clientId: string
): boolean {
  if (!isMindbodySiteLockedDown(siteId)) return true;
  return clientId === ROBDEV_TEST_CLIENT_ID;
}

export function shouldCaptureMindbodyWebhook(
  siteId: number,
  payload: Record<string, unknown>
): boolean {
  if (!isMindbodySiteLockedDown(siteId)) return true;
  if (String(payload.eventId ?? "") !== "client.updated") return false;
  return isAllowlistedMindbodyClient(
    siteId,
    extractMindbodyWebhookClientId(payload)
  );
}

export function lockdownSkipMessage(siteId: number): string {
  return `Mindbody site ${siteId} is in lockdown. Only client.updated for ${ROBDEV_TEST_CLIENT_ID} is processed.`;
}
