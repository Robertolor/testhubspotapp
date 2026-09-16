/**
 * Optional capture-mode lockdown. Site IDs and allowlisted client IDs come
 * from env only — never from tenant or studio constants in source.
 *
 * MINDBODY_LOCKDOWN_SITE_IDS=comma-separated site ids
 * MINDBODY_LOCKDOWN_CLIENT_IDS=comma-separated client ids
 * MINDBODY_SYNC_ONLY_CLIENT_IDS=comma-separated client ids; when set, contact
 * sync (both directions) only those ids — no other clients, no HubSpot→Mindbody creates
 */
import { MINDBODY_WEBHOOK_EVENTS } from "@/lib/mindbody/config";

export const LOCKDOWN_WEBHOOK_EVENTS = ["client.updated"] as const;

function parseCsv(raw: string | undefined): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

export function parseLockdownSiteIds(
  raw = process.env.MINDBODY_LOCKDOWN_SITE_IDS
): number[] {
  return parseCsv(raw)
    .map((part) => Number(part))
    .filter((id) => Number.isFinite(id) && id !== 0);
}

export function parseLockdownClientIds(
  raw = process.env.MINDBODY_LOCKDOWN_CLIENT_IDS
): string[] {
  return parseCsv(raw);
}

export function parseSyncOnlyClientIds(
  raw = process.env.MINDBODY_SYNC_ONLY_CLIENT_IDS
): string[] {
  return parseCsv(raw);
}

export function isContactSyncPinned(): boolean {
  return parseSyncOnlyClientIds().length > 0;
}

/** When the pin env is empty, every client is allowed. */
export function isPinnedMindbodyClient(clientId: string): boolean {
  const allow = parseSyncOnlyClientIds();
  if (allow.length === 0) return true;
  return allow.includes(clientId.trim());
}

export function pinnedContactSkipMessage(clientId: string): string {
  return `Contact ${clientId} is outside MINDBODY_SYNC_ONLY_CLIENT_IDS`;
}

export function isMindbodySiteLockedDown(siteId: number): boolean {
  return parseLockdownSiteIds().includes(siteId);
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
  return parseLockdownClientIds().includes(clientId);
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
  const allowlist = parseLockdownClientIds();
  const clients =
    allowlist.length > 0 ? allowlist.join(", ") : "no allowlisted clients";
  return `Mindbody site ${siteId} is in lockdown. Only client.updated for ${clients} is processed.`;
}
