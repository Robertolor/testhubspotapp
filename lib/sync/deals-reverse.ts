import type { HubspotAccount, MindbodyAccount, SyncSettings } from "@/lib/db/types";
import {
  getDeal,
  getDealAssociatedContactIds,
  updateDeal,
} from "@/lib/hubspot/crm";
import { getValidAccessToken } from "@/lib/hubspot/tokens";
import { syncContactHubspotToMindbody } from "@/lib/sync/contacts";
import { allowsSync } from "@/lib/sync/direction";

const MINDBODY_ORIGIN_SOURCES = new Set([
  "mindbody_sale",
  "mindbody_contract",
  "mindbody_appointment",
  "mindbody_visit",
]);

export type ReverseDealResult = {
  action: "synced_contact" | "skipped";
  mindbodyClientId?: string;
  contactId?: string;
  reason?: string;
};

/**
 * HubSpot → Mindbody deals do not create Mindbody POS sales, contracts,
 * appointments, or visits. Mindbody remains the source of truth for those.
 * Reverse deal sync creates/updates the associated Mindbody client.
 */
export async function syncDealHubspotToMindbody(
  tenantId: string,
  hubspotAccount: HubspotAccount,
  mindbodyAccount: MindbodyAccount,
  settings: SyncSettings,
  dealId: string
): Promise<ReverseDealResult> {
  if (!settings.deals_enabled) {
    throw new Error("Deal sync is disabled");
  }
  if (!allowsSync(settings.deals_direction, "hubspot", "mindbody")) {
    throw new Error("Deal sync direction does not allow HubSpot → Mindbody");
  }

  const accessToken = await getValidAccessToken(hubspotAccount);
  const props = await getDeal(accessToken, dealId, [
    "dealname",
    "deal_source",
    "mindbody_client_id",
    "mindbody_sale_id",
    "mindbody_contract_id",
    "mindbody_appointment_id",
    "mindbody_visit_id",
  ]);

  const dealSource = (props.deal_source ?? "").trim();
  if (MINDBODY_ORIGIN_SOURCES.has(dealSource)) {
    return {
      action: "skipped",
      reason:
        "This deal originated in Mindbody. Purchases stay source-of-truth in Mindbody; reverse sync does not rewrite them.",
    };
  }

  const contactIds = await getDealAssociatedContactIds(accessToken, dealId);
  const contactId = contactIds[0];
  if (!contactId) {
    return {
      action: "skipped",
      reason: "HubSpot deal has no associated contact to create in Mindbody",
    };
  }

  if (!settings.contacts_enabled) {
    return {
      action: "skipped",
      reason:
        "Turn on contact sync to create or update the Mindbody client for this HubSpot deal",
    };
  }
  if (!allowsSync(settings.contacts_direction, "hubspot", "mindbody")) {
    return {
      action: "skipped",
      reason:
        "Set contacts to HubSpot → Mindbody or Both ways so this deal can create/update the Mindbody client",
    };
  }

  const contactResult = await syncContactHubspotToMindbody(
    tenantId,
    hubspotAccount,
    mindbodyAccount,
    settings,
    contactId
  );
  if (contactResult.action === "skipped") {
    return {
      action: "skipped",
      reason:
        contactResult.reason ??
        "Associated HubSpot contact was not synced to Mindbody",
      mindbodyClientId: contactResult.mindbodyId,
      contactId,
    };
  }

  if (
    contactResult.mindbodyId &&
    contactResult.mindbodyId !== props.mindbody_client_id
  ) {
    await updateDeal(accessToken, dealId, {
      mindbody_client_id: contactResult.mindbodyId,
    });
  }

  return {
    action: "synced_contact",
    mindbodyClientId: contactResult.mindbodyId,
    contactId,
  };
}
