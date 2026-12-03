import { redirect } from "next/navigation";
import { UNINSTALL_GRACE_WORDS } from "@/lib/tenant/retention";
import { getSession } from "@/lib/auth/session";
import { safeAppPath } from "@/lib/auth/safe-path";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/brand";
import { getListPrice } from "@/lib/billing/checkout-offer";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; redirect?: string; deleted?: string }>;
}) {
  const session = await getSession();
  const params = await searchParams;

  if (session) {
    redirect(safeAppPath(params.redirect));
  }

  const listPrice = await getListPrice();

  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-brand-paper px-6 py-16">
      <div className="max-w-lg text-center">
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-brand-accent">
          HubSpot Marketplace
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-brand-ink">
          {APP_NAME}
        </h1>
        <p className="mt-4 text-lg text-brand-muted">
          Sync contacts and deals between Mindbody and HubSpot. Install via
          OAuth, add your Mindbody API credentials, and configure sync direction
          per client.{" "}
          {listPrice
            ? `Billing is ${listPrice.price} per HubSpot portal after a ${listPrice.trialDays}-day trial.`
            : "Billing is per HubSpot portal after a free trial."}{" "}
          A card is required; you are not charged on day one.
        </p>

        {params.deleted === "1" ? (
          <p className="mt-4 rounded-md border border-brand-border bg-white px-4 py-3 text-sm text-brand-ink">
            Your data has been deleted and your subscription is canceled.
            Records already in HubSpot were not changed. You can now uninstall
            the app from HubSpot.
          </p>
        ) : params.error === "uninstalled" ? (
          <p className="mt-4 rounded-md border border-brand-border bg-white px-4 py-3 text-sm text-brand-ink">
            The app was uninstalled from HubSpot. Sync is off. The data this
            app stores for your portal will be deleted {UNINSTALL_GRACE_WORDS}{" "}after the
            uninstall. Install again before then to keep your settings and any
            time left on this portal&apos;s plan.
          </p>
        ) : params.error ? (
          <p className="mt-4 rounded-md bg-red-50 px-4 py-2 text-sm text-red-700">
            Installation error: {params.error}
          </p>
        ) : null}

        <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
          <a href="/api/oauth/hubspot">
            <Button className="min-w-[200px]">Install with HubSpot</Button>
          </a>
        </div>

        <ul className="mt-10 space-y-2 text-left text-sm text-brand-muted">
          <li>OAuth install from HubSpot</li>
          <li>Mindbody Site ID, API key, and staff login per portal</li>
          <li>Webhooks from HubSpot and Mindbody</li>
          <li>Sync direction for contacts and deals</li>
        </ul>
      </div>
    </div>
  );
}
