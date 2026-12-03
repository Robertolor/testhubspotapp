/**
 * Incident switches (docs/INCIDENT_RESPONSE.md). Set on Vercel and, for
 * SYNC_PAUSED, on the Lambda worker too; redeploy to apply.
 */

function flag(name: string): boolean {
  return process.env[name]?.trim().toLowerCase() === "true";
}

/**
 * Stop all sync work. Webhooks are still verified and stored (encrypted) with
 * status "received" (held); nothing calls HubSpot or Mindbody. After it is switched off,
 * /api/cron/dispatch-held sends the held deliveries through the normal path.
 */
export function isSyncPaused(): boolean {
  return flag("SYNC_PAUSED");
}

/**
 * Stop automatic deletion after the uninstall grace period (evidence hold during an
 * investigation). Customer-requested Delete my data still works.
 */
export function isRetentionPaused(): boolean {
  return flag("RETENTION_PAUSED");
}

export class SyncPausedError extends Error {
  constructor() {
    super("Sync is temporarily paused by Method Data. Please try again later.");
    this.name = "SyncPausedError";
  }
}
