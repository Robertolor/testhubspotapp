import {
  deleteTenantData,
  uninstallGraceCutoff,
  UNINSTALL_GRACE_DAYS,
  type TenantDeletionDeps,
} from "./delete";
import { shouldBrakeAutoDeletion } from "./retention";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function fakeDeps(overrides: Partial<TenantDeletionDeps> = {}) {
  const calls: string[] = [];
  const deps: TenantDeletionDeps = {
    removeMindbodyWebhooks: async (id) => {
      calls.push(`mindbody:${id}`);
    },
    cancelStripeNow: async (id) => {
      calls.push(`stripe:${id}`);
      return { canceled: true, stripeCustomerId: "cus_test" };
    },
    deleteRows: async (id) => {
      calls.push(`rows:${id}`);
      return true;
    },
    ...overrides,
  };
  return { deps, calls };
}

async function main() {
  {
    const { deps, calls } = fakeDeps();
    const result = await deleteTenantData("t1", "customer_request", deps);
    assert(
      calls.join(",") === "mindbody:t1,stripe:t1,rows:t1",
      `Mindbody webhooks, then Stripe, then rows (got ${calls.join(",")})`
    );
    assert(result.deleted && result.stripeCanceled, "reports deletion and cancel");
  }

  {
    const { deps, calls } = fakeDeps({
      removeMindbodyWebhooks: async () => {
        throw new Error("Mindbody down");
      },
    });
    const result = await deleteTenantData("t2", "customer_request", deps);
    assert(result.deleted, "Mindbody webhook failure does not block deletion");
    assert(calls.includes("rows:t2"), "rows deleted after Mindbody failure");
  }

  {
    const { deps, calls } = fakeDeps({
      cancelStripeNow: async () => {
        throw new Error("Stripe down");
      },
    });
    let threw = false;
    try {
      await deleteTenantData("t3", "customer_request", deps);
    } catch {
      threw = true;
    }
    assert(threw, "Stripe failure stops deletion");
    assert(!calls.includes("rows:t3"), "rows kept when Stripe cancel fails");
  }

  {
    const { deps } = fakeDeps({
      cancelStripeNow: async () => ({ canceled: false, stripeCustomerId: null }),
    });
    const result = await deleteTenantData("t4", "uninstall_grace_expired", deps);
    assert(result.deleted && !result.stripeCanceled, "no subscription still deletes");
  }

  {
    const now = new Date("2026-10-14T12:00:00Z");
    const cutoff = uninstallGraceCutoff(now);
    const days = (now.getTime() - cutoff.getTime()) / (24 * 60 * 60 * 1000);
    assert(UNINSTALL_GRACE_DAYS === 7, "grace period is 7 days");
    assert(days === UNINSTALL_GRACE_DAYS, "cutoff is grace days before now");
  }

  {
    const brake = (pendingDeletions: number, totalTenants: number) =>
      shouldBrakeAutoDeletion({ pendingDeletions, totalTenants });
    assert(!brake(0, 50), "nothing due: no brake");
    assert(!brake(1, 10), "1 of 10 due: delete");
    assert(!brake(3, 20), "3 of 20 due: delete");
    assert(brake(4, 100), "more than 3 in one run: brake");
    assert(brake(3, 5), "60% of tenants due: brake");
    assert(brake(2, 2), "every tenant due (misconfigured HubSpot secret): brake");
    assert(brake(1, 0), "unknown total: brake");
  }

  console.log("tenant delete self-check passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
