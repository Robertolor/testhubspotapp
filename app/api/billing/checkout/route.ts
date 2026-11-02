import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { isStripeStatusEntitled } from "@/lib/billing/entitlement";
import { getBillingTrialDays } from "@/lib/billing/config";
import {
  buildCheckoutSessionCreateParams,
  shouldIncludeCheckoutTrial,
} from "@/lib/billing/checkout";
import { getCheckoutOffer, type CheckoutOffer } from "@/lib/billing/checkout-offer";
import { getStripe } from "@/lib/billing/stripe";
import { getBillingSubscriptionRow } from "@/lib/billing/subscription";
import { clientIp } from "@/lib/http/rate-limit";
import { DPA_VERSION_ID } from "@/lib/legal";
import { logAppError, logAppInfo, logAppWarn, errorMessage } from "@/lib/log/safe";
import { CONNECT_MINDBODY_FIRST, isTenantMindbodyConnected } from "@/lib/mindbody/require";
import { getStudioNameForTerms } from "@/lib/mindbody/site-name";
import {
  appBuildLabel,
  buildTermsAcceptanceRow,
  checkTermsAcceptance,
  parseCheckoutRequest,
} from "@/lib/terms/acceptance";
import { getCurrentTerms } from "@/lib/terms/document";
import { attachCheckoutSession, insertTermsAcceptance } from "@/lib/terms/record";
import { getAppUrl } from "@/lib/utils";

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { interval, acceptance } = parseCheckoutRequest(
    await request.json().catch(() => null)
  );

  const existing = await getBillingSubscriptionRow(session.tenantId);
  if (isStripeStatusEntitled(existing?.status)) {
    return NextResponse.json(
      { error: "An active trial or subscription already exists.", billingPath: "/billing" },
      { status: 409 }
    );
  }

  let mindbodyConnected: boolean;
  try {
    mindbodyConnected = await isTenantMindbodyConnected(session.tenantId);
  } catch (error) {
    logAppError("checkout_mindbody", error, { tenantId: session.tenantId });
    return NextResponse.json(
      { error: "Checkout is unavailable right now. Please try again later." },
      { status: 503 }
    );
  }
  if (!mindbodyConnected) {
    return NextResponse.json(
      { error: CONNECT_MINDBODY_FIRST, settingsPath: "/settings" },
      { status: 409 }
    );
  }

  const includeTrial = shouldIncludeCheckoutTrial(existing?.status ?? null);
  const terms = getCurrentTerms();
  let offer: CheckoutOffer;
  let studioName: string | null;
  try {
    [offer, studioName] = await Promise.all([
      getCheckoutOffer(interval, includeTrial),
      getStudioNameForTerms(session.tenantId),
    ]);
  } catch (error) {
    logAppError("checkout_offer", error, { tenantId: session.tenantId, interval });
    return NextResponse.json(
      { error: "Checkout is unavailable right now. Please try again later." },
      { status: 503 }
    );
  }

  // No Checkout without an acceptance of the current Terms and the offer as shown.
  const check = checkTermsAcceptance(acceptance, {
    termsVersionId: terms.versionId,
    termsSha256: terms.sha256,
    studioName,
    offer: offer.terms,
    now: new Date(),
  });
  if (!check.ok) {
    logAppInfo("terms_acceptance", {
      tenantId: session.tenantId,
      outcome: "refused",
      code: check.code,
    });
    return NextResponse.json(
      { error: check.error, code: check.code },
      { status: check.status }
    );
  }

  const ip = clientIp(request);
  let acceptanceId: string;
  try {
    acceptanceId = await insertTermsAcceptance(
      buildTermsAcceptanceRow({
        tenantId: session.tenantId,
        portalId: session.portalId,
        acceptance: check.acceptance,
        termsVersionId: terms.versionId,
        termsSha256: terms.sha256,
        dpaVersionId: DPA_VERSION_ID,
        studioName,
        checkoutInterval: interval,
        stripePriceId: offer.priceId,
        offer: offer.terms,
        ipAddress: ip === "unknown" ? null : ip,
        userAgent: request.headers.get("user-agent"),
        appBuild: appBuildLabel(),
      })
    );
  } catch (error) {
    logAppError("terms_acceptance", error, { tenantId: session.tenantId });
    return NextResponse.json(
      { error: "Could not record your acceptance. Please try again." },
      { status: 500 }
    );
  }

  const stripe = getStripe();
  const checkout = await stripe.checkout.sessions.create(
    buildCheckoutSessionCreateParams({
      tenantId: session.tenantId,
      portalId: session.portalId,
      appUrl: getAppUrl(),
      priceId: offer.priceId,
      trialDays: getBillingTrialDays(),
      includeTrial,
      customerId: existing?.stripe_customer_id,
      successUrl: `${getAppUrl()}/billing?checkout=success`,
      cancelUrl: `${getAppUrl()}/billing?checkout=canceled`,
      termsAcceptanceId: acceptanceId,
    })
  );

  try {
    await attachCheckoutSession(acceptanceId, checkout.id);
  } catch (error) {
    // The webhook links it too; the session also carries the acceptance ID.
    logAppWarn("terms_acceptance", {
      acceptanceId,
      outcome: "attach_session_failed",
      message: errorMessage(error),
    });
  }

  if (!checkout.url) {
    return NextResponse.json(
      { error: "Stripe did not return a checkout URL" },
      { status: 500 }
    );
  }

  return NextResponse.json({ url: checkout.url });
}
