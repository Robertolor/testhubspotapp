import {
  getMindbodyDeveloperApiKey,
  getMindbodySourceCredentials,
} from "@/lib/mindbody/config";
import { mindbodyFetch } from "@/lib/mindbody/http";
import { testMindbodyStaffConnection } from "@/lib/mindbody/tokens";

/**
 * Mindbody site activation: the studio owner approves MethodData for their site
 * (link or code), then we use MethodData's own key and source login for that site.
 * Mindbody developer docs: "Accessing Business Data From Mindbody".
 */

export interface MindbodyActivation {
  activationCode: string;
  activationLink: string;
}

export type ActivationLinkResult =
  | { ok: true; activation: MindbodyActivation }
  | { ok: false; message: string };

/** Mindbody only issues activation codes once our developer account is approved to go live. */
export function parseActivationResponse(status: number, body: unknown): ActivationLinkResult {
  const data = (body ?? {}) as {
    ActivationCode?: string;
    ActivationLink?: string;
    Error?: { Code?: string; Message?: string };
  };
  if (status >= 200 && status < 300 && data.ActivationCode && data.ActivationLink) {
    return {
      ok: true,
      activation: { activationCode: data.ActivationCode, activationLink: data.ActivationLink },
    };
  }
  const detail = data.Error?.Message ?? data.Error?.Code ?? `HTTP ${status}`;
  return {
    ok: false,
    message: `Mindbody did not return an activation link (${detail}). Check the Site ID; MethodData must also be approved for live access by Mindbody.`,
  };
}

export async function requestMindbodyActivation(siteId: number): Promise<ActivationLinkResult> {
  const res = await mindbodyFetch({
    api: "public",
    method: "GET",
    path: "/site/activationcode",
    apiKey: getMindbodyDeveloperApiKey(),
    siteId,
  });
  const body = await res.json().catch(() => null);
  return parseActivationResponse(res.status, body);
}

/**
 * Has the owner approved MethodData for this site? Our source login only works
 * for sites that activated us, and the probe confirms staff-level client access.
 */
export async function verifyMindbodyActivation(
  siteId: number
): Promise<{ ok: boolean; message: string }> {
  const { username, password } = getMindbodySourceCredentials();
  const result = await testMindbodyStaffConnection(
    siteId,
    getMindbodyDeveloperApiKey(),
    username,
    password
  );
  if (result.ok) return result;
  return {
    ok: false,
    message:
      "MethodData is not approved for this Mindbody site yet. Ask the studio owner to open the approval link and confirm, then check again.",
  };
}

