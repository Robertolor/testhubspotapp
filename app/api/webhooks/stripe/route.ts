import { NextRequest, NextResponse } from "next/server";
import { getStripeWebhookSecret } from "@/lib/billing/config";
import { getStripe } from "@/lib/billing/stripe";
import { handleStripeEvent } from "@/lib/billing/webhook";
import { RATE_LIMITS, limitOrReject } from "@/lib/http/rate-limit";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const limited = limitOrReject(
    request,
    "webhook",
    RATE_LIMITS.webhook.limit,
    RATE_LIMITS.webhook.windowMs
  );
  if (limited) return limited;

  const rawBody = await request.text();
  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing stripe-signature" }, { status: 400 });
  }

  let event;
  try {
    event = getStripe().webhooks.constructEvent(
      rawBody,
      signature,
      getStripeWebhookSecret()
    );
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  await handleStripeEvent(event);
  return NextResponse.json({ received: true });
}
