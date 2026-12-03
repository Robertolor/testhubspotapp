import { NextRequest, NextResponse } from "next/server";
import { encryptSecret } from "@/lib/crypto/secrets";
import { encryptStoredText } from "@/lib/crypto/stored-text";
import { logAppError, logAppWarn } from "@/lib/log/safe";
import { getSupabase } from "@/lib/db/client";
import { setSessionCookie } from "@/lib/auth/session";
import {
  exchangeHubspotCode,
  getHubspotTokenInfo,
  type HubspotTokenResponse,
} from "@/lib/hubspot/oauth";
import { ensureHubspotWebhookSubscriptions } from "@/lib/hubspot/webhooks-register";
import { bootstrapHubspotProperties } from "@/lib/hubspot/properties";
import { seedDefaultFieldMappings } from "@/lib/sync/field-mappings";
import { resumeStripeIfScheduled } from "@/lib/billing/lifecycle";
import { clearTenantUninstalled } from "@/lib/tenant/delete";
import { getAppUrl } from "@/lib/utils";
import { safeAppPath } from "@/lib/auth/safe-path";
import {
  OAUTH_STATE_COOKIE,
  oauthStateCookieOptions,
  oauthStateMatches,
} from "@/lib/auth/oauth-state";

export const dynamic = "force-dynamic";

function redirectHome(error: string) {
  const response = NextResponse.redirect(
    `${getAppUrl()}/?error=${encodeURIComponent(error)}`
  );
  response.cookies.set(OAUTH_STATE_COOKIE, "", oauthStateCookieOptions(0));
  return response;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const error = request.nextUrl.searchParams.get("error");

  if (error) {
    return redirectHome(error);
  }

  if (!code) {
    return redirectHome("missing_code");
  }

  let tenantIdFromState: string | null = null;
  let redirectAfter = "/setup";
  const oauthCookie = request.cookies.get(OAUTH_STATE_COOKIE)?.value;

  if (state) {
    // Install-with-HubSpot from this app always sets state + cookie.
    // Marketplace installs typically omit state; that path stays below.
    if (!oauthStateMatches(oauthCookie, state)) {
      return redirectHome("invalid_state");
    }

    const { data: oauthState, error: stateError } = await getSupabase()
      .from("oauth_states")
      .select("*")
      .eq("state", state)
      .maybeSingle();

    if (stateError || !oauthState) {
      return redirectHome("invalid_state");
    }
    if (new Date(oauthState.expires_at) < new Date()) {
      return redirectHome("state_expired");
    }
    tenantIdFromState = (oauthState.tenant_id as string | null) ?? null;
    redirectAfter = safeAppPath(oauthState.redirect_after, "/setup");
    await getSupabase().from("oauth_states").delete().eq("state", state);
  }

  let tokens: HubspotTokenResponse;
  try {
    tokens = await exchangeHubspotCode(code);
  } catch (e) {
    logAppError("oauth_callback", e);
    return redirectHome("oauth_failed");
  }

  const tokenInfo = await getHubspotTokenInfo(tokens.access_token);
  const portalId = tokenInfo.hub_id;
  const expiresAt = new Date(
    Date.now() + tokens.expires_in * 1000
  ).toISOString();

  let tenantId = tenantIdFromState;

  const { data: existingHs } = await getSupabase()
    .from("hubspot_accounts")
    .select("tenant_id")
    .eq("portal_id", portalId)
    .maybeSingle();

  if (existingHs) {
    tenantId = existingHs.tenant_id;
  }

  if (!tenantId) {
    const { data: tenant, error: tenantError } = await getSupabase()
      .from("tenants")
      .insert({
        name: `HubSpot ${portalId}`,
        status: "active",
      })
      .select("id")
      .single();

    if (tenantError || !tenant) {
      return redirectHome("tenant_create");
    }
    tenantId = tenant.id as string;

    await getSupabase().from("sync_settings").insert({ tenant_id: tenantId });
    await seedDefaultFieldMappings(tenantId);
  }

  if (!tenantId) {
    return redirectHome("tenant_create");
  }

  await getSupabase().from("hubspot_accounts").upsert(
    {
      tenant_id: tenantId,
      portal_id: portalId,
      access_token_encrypted: encryptSecret(tokens.access_token),
      refresh_token_encrypted: encryptSecret(tokens.refresh_token),
      expires_at: expiresAt,
      scopes: tokenInfo.scopes,
      hub_domain: encryptStoredText(tokenInfo.hub_domain),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "portal_id" }
  );

  await getSupabase()
    .from("tenants")
    .update({ status: "active", updated_at: new Date().toISOString() })
    .eq("id", tenantId);

  try {
    await clearTenantUninstalled(tenantId);
  } catch {
    logAppWarn("oauth_callback", { outcome: "clear_uninstalled" });
  }

  try {
    await resumeStripeIfScheduled(tenantId);
  } catch (e) {
    logAppWarn("oauth_callback", { outcome: "resume_stripe" });
  }

  try {
    await bootstrapHubspotProperties(tokens.access_token);
    await getSupabase()
      .from("sync_settings")
      .update({ hubspot_properties_bootstrapped: true })
      .eq("tenant_id", tenantId);
  } catch (e) {
    logAppWarn("oauth_callback", { outcome: "property_bootstrap" });
  }

  try {
    await ensureHubspotWebhookSubscriptions(
      tokens.access_token,
      portalId,
      tenantId
    );
  } catch (e) {
    logAppWarn("oauth_callback", { outcome: "webhook_registration" });
  }

  await setSessionCookie(tenantId, portalId);

  const redirectResponse = NextResponse.redirect(
    `${getAppUrl()}${safeAppPath(redirectAfter)}`
  );
  redirectResponse.cookies.set(OAUTH_STATE_COOKIE, "", oauthStateCookieOptions(0));
  return redirectResponse;
}
