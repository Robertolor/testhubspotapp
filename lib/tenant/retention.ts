/** Days after a detected HubSpot uninstall before the retention cron deletes the tenant. */
export const UNINSTALL_GRACE_DAYS = 7;

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

/** Spelled-out grace period for customer-facing copy and the legal pages. */
export const UNINSTALL_GRACE_WORDS = `${NUMBER_WORDS[UNINSTALL_GRACE_DAYS] ?? UNINSTALL_GRACE_DAYS} days`;

export function uninstallGraceCutoff(now: Date = new Date()): Date {
  return new Date(now.getTime() - UNINSTALL_GRACE_DAYS * 24 * 60 * 60 * 1000);
}

/** Above either limit in one run, automatic deletion stops for a person to check. */
export const MAX_AUTO_DELETIONS_PER_RUN = 3;
export const MAX_AUTO_DELETION_SHARE = 0.25;

/**
 * Safety brake. "Uninstalled" is inferred from a revoked HubSpot refresh token,
 * which a wrong HUBSPOT_CLIENT_ID/SECRET on Vercel also produces for every
 * tenant at once. Many tenants due together means misconfiguration, not churn.
 */
export function shouldBrakeAutoDeletion(input: {
  pendingDeletions: number;
  totalTenants: number;
}): boolean {
  const { pendingDeletions, totalTenants } = input;
  if (pendingDeletions === 0) return false;
  if (pendingDeletions > MAX_AUTO_DELETIONS_PER_RUN) return true;
  if (totalTenants <= 0) return true;
  return pendingDeletions / totalTenants > MAX_AUTO_DELETION_SHARE;
}
