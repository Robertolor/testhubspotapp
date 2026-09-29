import { getSupabase } from "@/lib/db/client";
import type { EntityType, WebhookSource } from "@/lib/db/types";
import { getHubspotAccountByTenant } from "@/lib/hubspot/tokens";
import { getMindbodyAccountByTenant } from "@/lib/mindbody/client";
import {
  extractMindbodyWebhookClientId,
  isAllowlistedMindbodyClient,
  isContactSyncPinned,
  isMindbodySiteLockedDown,
  isPinnedMindbodyClient,
  lockdownSkipMessage,
  pinnedContactSkipMessage,
} from "@/lib/mindbody/lockdown";
import {
  syncContactHubspotToMindbody,
  syncContactMindbodyToHubspot,
} from "@/lib/sync/contacts";
import { syncDealHubspotToMindbody } from "@/lib/sync/deals-reverse";
import { syncContractToHubspotDeal, syncSaleToHubspotDeal } from "@/lib/sync/deals";
import { allowsSync } from "@/lib/sync/direction";
import {
  completeSyncRun,
  createSyncRun,
  logSyncError,
  logSyncEvent,
} from "@/lib/sync/runs";
import { ensureHubspotPropertiesForTenant } from "@/lib/sync/ensure-hubspot-properties";
import type { SyncSettings } from "@/lib/db/types";
import { normalizeSyncSettings, purchaseQualifiesForSync } from "@/lib/sync/runtime-rules";
import {
  advanceSyncCutoffIfEnabled,
  recordOnOrAfterCutoff,
} from "@/lib/sync/cutoff";
import type { SyncDealResult } from "@/lib/sync/deals";
import { REDACTED_WEBHOOK_PAYLOAD } from "@/lib/crypto/payload";
import { encryptStoredText } from "@/lib/crypto/stored-text";

async function logDealSyncWarnings(
  runId: string,
  tenantId: string,
  result: SyncDealResult,
  sourceId?: string
): Promise<void> {
  for (const warning of result.warnings ?? []) {
    await logSyncEvent(
      runId,
      tenantId,
      "deal",
      "mb_to_hs",
      "skipped",
      warning,
      sourceId,
      result.dealId
    );
  }
}

export interface ProcessWebhookInput {
  tenantId: string;
  source: WebhookSource;
  deliveryId: string;
  payload: unknown;
}

export async function processWebhookDelivery(
  input: ProcessWebhookInput
): Promise<void> {
  const { tenantId, source, deliveryId, payload } = input;

  const settings = await getSyncSettings(tenantId);
  const hubspotAccount = await getHubspotAccountByTenant(tenantId);
  const mindbodyAccount = await getMindbodyAccountByTenant(tenantId);

  if (
    mindbodyAccount &&
    isMindbodySiteLockedDown(mindbodyAccount.site_id)
  ) {
    const event = (payload ?? {}) as Record<string, unknown>;
    const clientId = extractMindbodyWebhookClientId(event);
    const allowlisted =
      source === "mindbody" &&
      String(event.eventId ?? "") === "client.updated" &&
      isAllowlistedMindbodyClient(mindbodyAccount.site_id, clientId);

    if (!allowlisted) {
      await getSupabase()
        .from("webhook_deliveries")
        .update({
          status: "skipped",
          error_message: encryptStoredText(
            lockdownSkipMessage(mindbodyAccount.site_id)
          ),
          payload: REDACTED_WEBHOOK_PAYLOAD,
          processed_at: new Date().toISOString(),
        })
        .eq("id", deliveryId);
      return;
    }
  }

  if (!hubspotAccount) {
    throw new Error("HubSpot account not connected");
  }

  const runId = await createSyncRun(
    tenantId,
    source === "hubspot" ? "hubspot" : "mindbody"
  );

  let processed = 0;
  let failed = 0;

  try {
    await ensureHubspotPropertiesForTenant(tenantId, hubspotAccount);

    if (source === "hubspot") {
      const events = Array.isArray(payload) ? payload : [payload];
      for (const event of events) {
        try {
          await processHubspotEvent(
            tenantId,
            hubspotAccount,
            mindbodyAccount,
            settings,
            event as Record<string, unknown>,
            runId
          );
          processed++;
        } catch (e) {
          failed++;
          await logSyncError(
            tenantId,
            e instanceof Error ? e.message : "HubSpot event failed",
            {
              syncRunId: runId,
              source: "hubspot",
              externalId: String(
                (event as Record<string, unknown>).objectId ?? ""
              ),
            }
          );
        }
      }
    } else {
      const event = payload as Record<string, unknown>;
      await processMindbodyEvent(
        tenantId,
        hubspotAccount,
        mindbodyAccount,
        settings,
        event,
        runId
      );
      processed++;
    }

    const processedOk = !(failed > 0 && processed === 0);
    await completeSyncRun(
      runId,
      failed > 0 ? (processed > 0 ? "partial" : "failed") : "completed",
      processed,
      failed
    );

    await getSupabase()
      .from("webhook_deliveries")
      .update({
        status: processedOk ? "processed" : "failed",
        processed_at: new Date().toISOString(),
        ...(processedOk ? { payload: REDACTED_WEBHOOK_PAYLOAD } : {}),
      })
      .eq("id", deliveryId);
  } catch (e) {
    await completeSyncRun(runId, "failed", processed, failed + 1);
    await getSupabase()
      .from("webhook_deliveries")
      .update({
        status: "failed",
        error_message: encryptStoredText(
          e instanceof Error ? e.message : "Processing failed"
        ),
        processed_at: new Date().toISOString(),
      })
      .eq("id", deliveryId);
    throw e;
  }
}

async function getSyncSettings(tenantId: string): Promise<SyncSettings> {
  const { data, error } = await getSupabase()
    .from("sync_settings")
    .select("*")
    .eq("tenant_id", tenantId)
    .single();
  if (error || !data) {
    throw new Error("Sync settings not found");
  }
  return normalizeSyncSettings(data as Record<string, unknown>);
}

async function processHubspotEvent(
  tenantId: string,
  hubspotAccount: NonNullable<Awaited<ReturnType<typeof getHubspotAccountByTenant>>>,
  mindbodyAccount: Awaited<ReturnType<typeof getMindbodyAccountByTenant>>,
  settings: SyncSettings,
  event: Record<string, unknown>,
  runId: string
): Promise<void> {
  const subType = String(event.subscriptionType ?? "");
  const objectId = String(event.objectId ?? "");

  if (subType.startsWith("contact.deletion") || subType === "contact.privacyDeletion") {
    await logSyncEvent(
      runId,
      tenantId,
      "contact",
      "hs_to_mb",
      "skipped",
      "HubSpot contact deletion is not synced to Mindbody",
      objectId
    );
    return;
  }

  if (subType.startsWith("contact.") && mindbodyAccount) {
    if (!settings.contacts_enabled) return;
    if (!allowsSync(settings.contacts_direction, "hubspot", "mindbody")) {
      await logSyncEvent(
        runId,
        tenantId,
        "contact",
        "hs_to_mb",
        "skipped",
        "Contact direction is Mindbody → HubSpot only",
        objectId
      );
      return;
    }
    const result = await syncContactHubspotToMindbody(
      tenantId,
      hubspotAccount,
      mindbodyAccount,
      settings,
      objectId
    );
    await logSyncEvent(
      runId,
      tenantId,
      "contact",
      "hs_to_mb",
      result.action === "skipped" ? "skipped" : "success",
      result.action === "skipped"
        ? (result.reason ?? "Skipped HubSpot → Mindbody contact")
        : result.action,
      objectId,
      result.mindbodyId
    );
    return;
  }

  if (subType.startsWith("deal.deletion")) {
    await logSyncEvent(
      runId,
      tenantId,
      "deal",
      "hs_to_mb",
      "skipped",
      "HubSpot deal deletion is not synced to Mindbody",
      objectId
    );
    return;
  }

  if (subType.startsWith("deal.")) {
    if (!mindbodyAccount) {
      await logSyncEvent(
        runId,
        tenantId,
        "deal",
        "hs_to_mb",
        "skipped",
        "Mindbody is not connected",
        objectId
      );
      return;
    }
    if (!settings.deals_enabled) return;
    if (!allowsSync(settings.deals_direction, "hubspot", "mindbody")) {
      await logSyncEvent(
        runId,
        tenantId,
        "deal",
        "hs_to_mb",
        "skipped",
        "Deal direction is Mindbody → HubSpot only",
        objectId
      );
      return;
    }
    const result = await syncDealHubspotToMindbody(
      tenantId,
      hubspotAccount,
      mindbodyAccount,
      settings,
      objectId
    );
    await logSyncEvent(
      runId,
      tenantId,
      "deal",
      "hs_to_mb",
      result.action === "skipped" ? "skipped" : "success",
      result.reason ?? "Updated Mindbody client from HubSpot deal contact",
      objectId,
      result.mindbodyClientId
    );
  }
}

async function processMindbodyEvent(
  tenantId: string,
  hubspotAccount: NonNullable<Awaited<ReturnType<typeof getHubspotAccountByTenant>>>,
  mindbodyAccount: Awaited<ReturnType<typeof getMindbodyAccountByTenant>>,
  settings: SyncSettings,
  event: Record<string, unknown>,
  runId: string
): Promise<void> {
  if (!mindbodyAccount) {
    throw new Error("Mindbody account not configured");
  }

  const eventId = String(event.eventId ?? "");
  const data = (event.eventData ?? event.data ?? event) as Record<
    string,
    unknown
  >;

  const pinClientId = String(
    data.clientId ?? data.ClientId ?? data.Id ?? ""
  ).trim();
  if (
    isContactSyncPinned() &&
    (!pinClientId || !isPinnedMindbodyClient(pinClientId))
  ) {
    await logSyncEvent(
      runId,
      tenantId,
      "contact",
      "mb_to_hs",
      "skipped",
      pinnedContactSkipMessage(pinClientId || "unknown"),
      pinClientId || undefined
    );
    return;
  }

  if (eventId === "client.created" || eventId === "client.updated") {
    const clientId = String(data.clientId ?? data.Id ?? "");
    const result = await syncContactMindbodyToHubspot(
      tenantId,
      hubspotAccount,
      mindbodyAccount,
      settings,
      clientId,
      runId
    );
    await logSyncEvent(
      runId,
      tenantId,
      "contact",
      "mb_to_hs",
      result.action === "skipped" ? "skipped" : "success",
      result.action === "skipped"
        ? (result.reason ?? "Skipped Mindbody → HubSpot contact")
        : undefined,
      clientId,
      result.hubspotId
    );
    return;
  }

  if (
    eventId === "clientContract.created" ||
    eventId === "clientContract.updated"
  ) {
    const result = await syncContractToHubspotDeal(
      tenantId,
      hubspotAccount,
      mindbodyAccount,
      settings,
      data
    );
    await logSyncEvent(
      runId,
      tenantId,
      "deal",
      "mb_to_hs",
      "success",
      undefined,
      String(data.clientContractId ?? ""),
      result.dealId
    );
    await logDealSyncWarnings(
      runId,
      tenantId,
      result,
      String(data.clientContractId ?? "")
    );
    return;
  }

  if (eventId === "clientSale.created") {
    const amount = data.totalAmount ?? data.paymentsTotal ?? data.amount;
    const qualification = purchaseQualifiesForSync(settings, amount);
    if (!qualification.qualifies) {
      await logSyncEvent(
        runId,
        tenantId,
        "deal",
        "mb_to_hs",
        "skipped",
        qualification.reason
      );
      return;
    }

    const result = await syncSaleToHubspotDeal(
      tenantId,
      hubspotAccount,
      settings,
      data,
      mindbodyAccount
    );
    await logSyncEvent(
      runId,
      tenantId,
      "deal",
      "mb_to_hs",
      "success",
      result.action,
      String(data.saleId ?? ""),
      result.dealId
    );
    for (const lineItem of result.lineItems ?? []) {
      await logSyncEvent(
        runId,
        tenantId,
        "line_item",
        "mb_to_hs",
        "success",
        lineItem.action,
        lineItem.lineItemKey,
        lineItem.hubspotId
      );
    }
    if (
      result.lineItemSummary?.attempted &&
      (result.lineItems?.length ?? 0) === 0
    ) {
      await logSyncEvent(
        runId,
        tenantId,
        "line_item",
        "mb_to_hs",
        "skipped",
        result.lineItemSummary.reason ??
          "Line item sync ran but no line items were returned",
        String(data.saleId ?? "")
      );
    }
    await logDealSyncWarnings(
      runId,
      tenantId,
      result,
      String(data.saleId ?? "")
    );
  }
}

export async function runBackfill(
  tenantId: string,
  entityType: EntityType
): Promise<string> {
  const hubspotAccount = await getHubspotAccountByTenant(tenantId);
  const mindbodyAccount = await getMindbodyAccountByTenant(tenantId);
  const settings = await getSyncSettings(tenantId);

  if (!hubspotAccount || !mindbodyAccount) {
    throw new Error("Both HubSpot and Mindbody must be connected");
  }

  const runId = await createSyncRun(tenantId, "manual", entityType);
  let processed = 0;
  let failed = 0;

  try {
    await ensureHubspotPropertiesForTenant(tenantId, hubspotAccount);
  } catch (e) {
    await completeSyncRun(runId, "failed", 0, 1);
    await logSyncError(
      tenantId,
      e instanceof Error ? e.message : "HubSpot property bootstrap failed",
      { syncRunId: runId, entityType }
    );
    throw e;
  }

  if (entityType === "contact" && settings.contacts_enabled) {
    const { listMindbodyClients } = await import("@/lib/mindbody/client");
    const limit = 100;
    let offset = 0;
    let hasMore = true;

    while (hasMore) {
      const clients = await listMindbodyClients(
        mindbodyAccount,
        offset,
        limit
      );
      for (const c of clients) {
        if (
          !recordOnOrAfterCutoff(
            settings.sync_cutoff_date,
            c.CreationDate ?? c.LastModifiedDateTime
          )
        ) {
          continue;
        }
        try {
          const result = await syncContactMindbodyToHubspot(
            tenantId,
            hubspotAccount,
            mindbodyAccount,
            settings,
            c.Id,
            runId
          );
          if (result.action !== "skipped") processed++;
        } catch (e) {
          failed++;
          await logSyncError(
            tenantId,
            e instanceof Error ? e.message : "Backfill contact failed",
            {
              syncRunId: runId,
              entityType: "contact",
              externalId: c.Id,
            }
          );
        }
      }
      offset += limit;
      hasMore = clients.length === limit;
    }
  }

  await completeSyncRun(
    runId,
    failed > 0 ? (processed > 0 ? "partial" : "failed") : "completed",
    processed,
    failed
  );

  const status =
    failed > 0 ? (processed > 0 ? "partial" : "failed") : "completed";
  if (status === "completed" || status === "partial") {
    await advanceSyncCutoffIfEnabled(tenantId, settings);
  }

  return runId;
}
