import { isBillingEnforcementEnabled } from "./config";
import { evaluateEntitlement, loadTenantBillingSnapshot } from "./entitlement";

export type TenantRunnable = "ok" | "skip" | "missing";

/**
 * Shared gate for SQS jobs and inline webhook processing.
 * When BILLING_ENFORCEMENT is off, entitled tenants return "ok".
 */
export async function evaluateTenantRunnable(
  tenantId: string
): Promise<TenantRunnable> {
  const snapshot = await loadTenantBillingSnapshot(tenantId);
  if (!snapshot) return "missing";
  if (snapshot.tenantStatus === "suspended") return "skip";
  const entitlement = evaluateEntitlement({
    subscriptionStatus: snapshot.subscriptionStatus,
    enforcement: isBillingEnforcementEnabled(),
  });
  if (!entitlement.entitled) return "skip";
  return "ok";
}
