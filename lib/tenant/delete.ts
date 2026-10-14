import { cancelStripeNowForTenant } from "@/lib/billing/lifecycle";
import { getSupabase } from "@/lib/db/client";
import { logAppInfo, logAppWarn, errorMessage } from "@/lib/log/safe";
import { removeMindbodyWebhookSubscriptions } from "@/lib/mindbody/webhooks-subscribe";

export { UNINSTALL_GRACE_DAYS, uninstallGraceCutoff } from "./retention";

export type TenantDeletionReason = "customer_request" | "uninstall_grace_expired";

export interface TenantDeletionDeps {
  removeMindbodyWebhooks: (tenantId: string) => Promise<void>;
  cancelStripeNow: (
    tenantId: string
  ) => Promise<{ canceled: boolean; stripeCustomerId: string | null }>;
  deleteRows: (tenantId: string) => Promise<boolean>;
}

async function deleteTenantRows(tenantId: string): Promise<boolean> {
  const { data, error } = await getSupabase().rpc("delete_tenant", {
    p_tenant_id: tenantId,
  });
  if (error) throw error;
  return data === true;
}

const defaultDeps: TenantDeletionDeps = {
  removeMindbodyWebhooks: removeMindbodyWebhookSubscriptions,
  cancelStripeNow: cancelStripeNowForTenant,
  deleteRows: deleteTenantRows,
};

/**
 * Deletes everything this app stores for a tenant. Records already in HubSpot
 * or Mindbody are not touched. Order matters: Mindbody webhooks and Stripe are
 * handled before the rows that identify them are gone. A Stripe failure stops
 * the deletion so a live subscription is never left without a tenant.
 */
export async function deleteTenantData(
  tenantId: string,
  reason: TenantDeletionReason,
  deps: TenantDeletionDeps = defaultDeps
): Promise<{ deleted: boolean; stripeCanceled: boolean }> {
  try {
    await deps.removeMindbodyWebhooks(tenantId);
  } catch (error) {
    // Best effort: a stale subscription only produces 404s on our webhook route.
    logAppWarn("tenant_delete", {
      tenantId,
      outcome: "mindbody_webhook_remove_failed",
      message: errorMessage(error),
    });
  }

  const stripe = await deps.cancelStripeNow(tenantId);
  const deleted = await deps.deleteRows(tenantId);

  logAppInfo("tenant_delete", {
    tenantId,
    reason,
    deleted,
    stripeCanceled: stripe.canceled,
    stripeCustomerId: stripe.stripeCustomerId,
  });

  return { deleted, stripeCanceled: stripe.canceled };
}

/** Called when a revoked HubSpot refresh token shows the app was uninstalled. */
export async function markTenantUninstalled(tenantId: string): Promise<void> {
  const { error } = await getSupabase()
    .from("tenants")
    .update({ uninstalled_at: new Date().toISOString() })
    .eq("id", tenantId)
    .is("uninstalled_at", null);
  if (error) throw error;
}

export async function clearTenantUninstalled(tenantId: string): Promise<void> {
  const { error } = await getSupabase()
    .from("tenants")
    .update({ uninstalled_at: null })
    .eq("id", tenantId);
  if (error) throw error;
}
