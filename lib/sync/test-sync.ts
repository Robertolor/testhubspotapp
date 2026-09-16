import { getHubspotAccountByTenant, getValidAccessToken } from "@/lib/hubspot/tokens";
import {
  searchContactByMindbodyId,
  searchRecentContacts,
  searchRecentDeals,
} from "@/lib/hubspot/crm";
import {
  fetchClientContracts,
  fetchMindbodyClient,
  getMindbodyAccountByTenant,
  listMindbodyClientVisits,
  listMindbodyClients,
  listMindbodySales,
  listMindbodyStaffAppointments,
} from "@/lib/mindbody/client";
import type { EntityType, SyncSettings } from "@/lib/db/types";
import type { MindbodyClientRecord } from "@/lib/mindbody/client";
import { getSupabase } from "@/lib/db/client";
import {
  syncContactHubspotToMindbody,
  syncContactMindbodyToHubspot,
} from "@/lib/sync/contacts";
import {
  syncAppointmentToHubspotDeal,
  syncContractToHubspotDeal,
  syncSaleToHubspotDeal,
  syncVisitToHubspotDeal,
} from "@/lib/sync/deals";
import { syncDealHubspotToMindbody } from "@/lib/sync/deals-reverse";
import { allowsSync } from "@/lib/sync/direction";
import { normalizeAppointmentPayload } from "@/lib/sync/appointments";
import { normalizeVisitPayload } from "@/lib/sync/visits";
import { ensureHubspotPropertiesForTenant } from "@/lib/sync/ensure-hubspot-properties";
import {
  completeSyncRun,
  createSyncRun,
  updateSyncRunProgress,
} from "@/lib/sync/runs";
import { normalizeSyncSettings } from "@/lib/sync/runtime-rules";
import {
  isContactSyncPinned,
  isPinnedMindbodyClient,
  parseSyncOnlyClientIds,
} from "@/lib/mindbody/lockdown";
import { TestSyncLogger } from "@/lib/sync/test-logger";
import {
  advanceSyncCutoffIfEnabled,
  extractMindbodyRecordDate,
  recordOnOrAfterCutoff,
  todayIsoDate,
  windowStartDate,
} from "@/lib/sync/cutoff";

/** TEMP: sandbox E2E cap — remove or gate behind env before production */
export const TEST_SYNC_RECORD_LIMIT = 20;

const APPOINTMENT_LOOKBACK_DAYS = 30;
/** Class visits are often older than appointments; Gritcity pulls from 2000. */
const VISIT_LOOKBACK_DAYS = 365;
const VISIT_CLIENT_SCAN_LIMIT = 50;

type DealTestItem =
  | { kind: "sale"; payload: Record<string, unknown> }
  | { kind: "contract"; payload: Record<string, unknown> }
  | { kind: "appointment"; payload: Record<string, unknown> }
  | { kind: "visit"; payload: Record<string, unknown> };

async function listClientsForTestSync(
  mindbodyAccount: NonNullable<
    Awaited<ReturnType<typeof getMindbodyAccountByTenant>>
  >,
  offset: number,
  limit: number
): Promise<MindbodyClientRecord[]> {
  const pin = parseSyncOnlyClientIds();
  if (pin.length > 0) {
    const found: MindbodyClientRecord[] = [];
    for (const id of pin) {
      const client = await fetchMindbodyClient(mindbodyAccount, id);
      if (client) found.push(client);
    }
    return found.slice(0, limit);
  }
  return listMindbodyClients(mindbodyAccount, offset, limit);
}

function dealItemClientId(item: DealTestItem): string {
  return String(
    item.payload.clientId ??
      item.payload.clientUniqueId ??
      item.payload.resolved_contact_client_id ??
      item.payload.source_client_reference ??
      ""
  ).trim();
}

type TestDealBudget = {
  coreMax: number;
  appointmentMax: number;
  visitMax: number;
};

/** Reserve slots so enabled optional types are not crowded out by sales/contracts. */
function computeTestDealBudget(
  limit: number,
  settings: SyncSettings
): TestDealBudget {
  const wantsAppointments = settings.appointments_enabled;
  const wantsVisits = settings.visits_enabled;
  const optionalCount = (wantsAppointments ? 1 : 0) + (wantsVisits ? 1 : 0);

  if (optionalCount === 0) {
    return { coreMax: limit, appointmentMax: 0, visitMax: 0 };
  }

  const reservedEach =
    optionalCount === 1
      ? Math.min(10, Math.floor(limit / 2))
      : Math.min(6, Math.floor(limit / (optionalCount + 2)));

  const optionalTotal = reservedEach * optionalCount;
  return {
    coreMax: Math.max(limit - optionalTotal, 0),
    appointmentMax: wantsAppointments ? reservedEach : 0,
    visitMax: wantsVisits ? reservedEach : 0,
  };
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

function normalizeSalePayload(sale: Record<string, unknown>): Record<string, unknown> {
  return {
    saleId: String(sale.Id ?? sale.SaleId ?? sale.saleId ?? ""),
    clientId: String(sale.ClientId ?? sale.clientId ?? sale.ClientUniqueId ?? ""),
    totalAmount: sale.TotalAmount ?? sale.PaymentsTotal ?? sale.Amount,
  };
}

function normalizeContractPayload(
  contract: Record<string, unknown>,
  clientId: string
): Record<string, unknown> {
  return {
    clientContractId: String(
      contract.Id ?? contract.ClientContractId ?? contract.clientContractId ?? ""
    ),
    clientUniqueId: String(
      contract.ClientId ?? contract.ClientUniqueId ?? clientId
    ),
    contractName: String(
      contract.ContractName ?? contract.Name ?? contract.contractName ?? "Mindbody Contract"
    ),
    contractStartDateTime:
      contract.StartDate ??
      contract.ContractStartDateTime ??
      contract.contractStartDateTime,
  };
}

async function loadTestDealItems(
  mindbodyAccount: NonNullable<Awaited<ReturnType<typeof getMindbodyAccountByTenant>>>,
  limit: number,
  log: TestSyncLogger,
  settings: SyncSettings
): Promise<DealTestItem[]> {
  const items: DealTestItem[] = [];
  const budget = computeTestDealBudget(limit, settings);

  log.step("loadTestDealItems.start", {
    limit,
    budget,
    cutoff: settings.sync_cutoff_date,
  });

  const sales = await listMindbodySales(
    mindbodyAccount,
    0,
    Math.min(limit, budget.coreMax),
    settings.sync_cutoff_date
      ? { startSaleDateTime: settings.sync_cutoff_date }
      : undefined
  );
  log.step("listMindbodySales.done", { returned: sales.length });

  for (const sale of sales) {
    const payload = normalizeSalePayload(sale as Record<string, unknown>);
    if (!payload.saleId) continue;
    if (!isPinnedMindbodyClient(String(payload.clientId))) continue;
    if (
      !recordOnOrAfterCutoff(
        settings.sync_cutoff_date,
        extractMindbodyRecordDate(sale as Record<string, unknown>)
      )
    ) {
      continue;
    }
    items.push({ kind: "sale", payload });
    if (items.length >= budget.coreMax) break;
  }

  log.step("loadTestDealItems.scanContracts", {
    salesFound: items.length,
    coreMax: budget.coreMax,
  });

  const clients = await listClientsForTestSync(mindbodyAccount, 0, 10);
  log.step("listMindbodyClients.forContracts", { clientCount: clients.length });

  for (const client of clients) {
    if (items.length >= budget.coreMax) break;

    const contracts = await fetchClientContracts(mindbodyAccount, client.Id);
    log.step("fetchClientContracts", {
      clientId: client.Id,
      contractCount: contracts.length,
    });

    for (const contract of contracts) {
      const payload = normalizeContractPayload(
        contract as Record<string, unknown>,
        client.Id
      );
      if (!payload.clientContractId) continue;
      if (
        !recordOnOrAfterCutoff(
          settings.sync_cutoff_date,
          payload.contractStartDateTime
        )
      ) {
        continue;
      }
      items.push({ kind: "contract", payload });
      if (items.length >= budget.coreMax) break;
    }
  }

  if (settings.appointments_enabled && budget.appointmentMax > 0) {
    const startDate = windowStartDate(
      APPOINTMENT_LOOKBACK_DAYS,
      settings.sync_cutoff_date
    );
    const endDate = todayIsoDate();
    const appointmentSlots = Math.min(
      budget.appointmentMax,
      limit - items.length
    );

    log.step("listMindbodyStaffAppointments.start", {
      startDate,
      endDate,
      appointmentSlots,
    });

    const appointments = await listMindbodyStaffAppointments(mindbodyAccount, {
      startDate,
      endDate,
      offset: 0,
      limit: appointmentSlots,
    });
    log.step("listMindbodyStaffAppointments.done", {
      returned: appointments.length,
    });

    for (const row of appointments) {
      const payload = normalizeAppointmentPayload(row);
      if (!payload.mindbody_appointment_id) continue;
      items.push({ kind: "appointment", payload });
      if (items.filter((item) => item.kind === "appointment").length >= appointmentSlots) {
        break;
      }
    }
  }

  if (settings.visits_enabled && budget.visitMax > 0) {
    const startDate = windowStartDate(
      VISIT_LOOKBACK_DAYS,
      settings.sync_cutoff_date
    );
    const endDate = todayIsoDate();
    const visitSlots = Math.min(budget.visitMax, limit - items.length);

    log.step("listMindbodyClientVisits.start", {
      startDate,
      endDate,
      visitSlots,
      clientScanLimit: VISIT_CLIENT_SCAN_LIMIT,
    });

    const visitClients = await listClientsForTestSync(
      mindbodyAccount,
      0,
      VISIT_CLIENT_SCAN_LIMIT
    );
    let visitCount = 0;
    let clientsWithVisits = 0;

    for (const client of visitClients) {
      if (visitCount >= visitSlots) break;
      const clientId = client.Id;
      if (!clientId) continue;

      let visits: Record<string, unknown>[] = [];
      try {
        visits = await listMindbodyClientVisits(mindbodyAccount, {
          clientId,
          startDate,
          endDate,
          offset: 0,
          limit: visitSlots - visitCount,
        });
      } catch (e) {
        log.step("listMindbodyClientVisits.clientFailed", {
          clientId,
          error: e instanceof Error ? e.message : String(e),
        });
        continue;
      }

      if (visits.length > 0) {
        clientsWithVisits++;
        log.step("listMindbodyClientVisits.client", {
          clientId,
          returned: visits.length,
        });
      }

      for (const row of visits) {
        const payload = normalizeVisitPayload(row, clientId);
        if (!payload.mindbody_visit_id) continue;
        items.push({ kind: "visit", payload });
        visitCount++;
        if (visitCount >= visitSlots) break;
      }
    }

    log.step("listMindbodyClientVisits.done", {
      clientsChecked: visitClients.length,
      clientsWithVisits,
      returned: visitCount,
    });
  }

  const counts = items.reduce(
    (acc, item) => {
      acc[item.kind] = (acc[item.kind] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );
  log.step("loadTestDealItems.done", { total: items.length, counts });
  if (!isContactSyncPinned()) return items;
  return items.filter((item) => isPinnedMindbodyClient(dealItemClientId(item)));
}

/**
 * TEMP: Sync at most TEST_SYNC_RECORD_LIMIT records for sandbox validation.
 * Logs every phase to console + sync_events / sync_errors.
 */
export async function runTestSync(
  tenantId: string,
  entityType: EntityType
): Promise<string> {
  const hubspotAccount = await getHubspotAccountByTenant(tenantId);
  const mindbodyAccount = await getMindbodyAccountByTenant(tenantId);
  const settings = await getSyncSettings(tenantId);

  if (!hubspotAccount || !mindbodyAccount) {
    throw new Error("Both HubSpot and Mindbody must be connected");
  }

  const runId = await createSyncRun(tenantId, "manual", entityType, {
    mode: "test_sync",
    limit: TEST_SYNC_RECORD_LIMIT,
  });

  const log = new TestSyncLogger(tenantId, runId, entityType);
  let processed = 0;
  let failed = 0;
  let runCompleted = false;

  const finishRun = async (
    status: "completed" | "partial" | "failed",
    p = processed,
    f = failed
  ) => {
    if (runCompleted) return;
    runCompleted = true;
    await completeSyncRun(runId, status, p, f);
  };

  const bumpProgress = async () => {
    await updateSyncRunProgress(runId, processed, failed);
  };

  log.step("runTestSync.start", {
    entityType,
    limit: TEST_SYNC_RECORD_LIMIT,
    siteId: mindbodyAccount.site_id,
  });

  try {
    log.step("ensureHubspotProperties.start");
    await ensureHubspotPropertiesForTenant(tenantId, hubspotAccount);
    await log.record("ensureHubspotProperties", "success");

    if (entityType === "contact") {
      if (!settings.contacts_enabled) {
        const msg = "Contact sync is disabled in settings";
        await log.record("contacts_enabled.check", "skipped", { message: msg });
        await finishRun("failed", 0, 1);
        throw new Error(msg);
      }

      const toHubspot = allowsSync(
        settings.contacts_direction,
        "mindbody",
        "hubspot"
      );
      const toMindbody = allowsSync(
        settings.contacts_direction,
        "hubspot",
        "mindbody"
      );
      if (!toHubspot && !toMindbody) {
        const msg = "Contact direction does not allow a test sync";
        await log.record("contacts_direction.check", "skipped", { message: msg });
        await finishRun("failed", 0, 1);
        throw new Error(msg);
      }

      const eachLimit =
        toHubspot && toMindbody
          ? Math.ceil(TEST_SYNC_RECORD_LIMIT / 2)
          : TEST_SYNC_RECORD_LIMIT;

      if (toHubspot) {
      await log.record("listMindbodyClients", "success", {
        message: isContactSyncPinned()
          ? `Fetching pinned Mindbody client(s) only`
          : `Fetching up to ${eachLimit} clients from Mindbody`,
      });

      let clients;
      try {
        clients = await listClientsForTestSync(
          mindbodyAccount,
          0,
          eachLimit
        );
        if (settings.sync_cutoff_date) {
          clients = clients.filter((client) =>
            recordOnOrAfterCutoff(
              settings.sync_cutoff_date,
              client.CreationDate ?? client.LastModifiedDateTime
            )
          );
        }
      } catch (e) {
        await log.fail("listMindbodyClients", e);
        await finishRun("failed", 0, 1);
        throw e;
      }

      await log.record("listMindbodyClients", "success", {
        message: `Fetched ${clients.length} clients`,
        detail: { returned: clients.length, pinned: isContactSyncPinned() },
      });

      for (const client of clients) {
        const clientId = client.Id;
        log.step("syncContact.start", { clientId });

        try {
          const result = await syncContactMindbodyToHubspot(
            tenantId,
            hubspotAccount,
            mindbodyAccount,
            settings,
            clientId,
            runId
          );
          if (result.action === "skipped") {
            await log.record("syncContact", "skipped", {
              sourceId: clientId,
              targetId: result.hubspotId,
              message: result.reason ?? result.action,
            });
          } else {
            processed++;
            await log.record("syncContact", "success", {
              sourceId: clientId,
              targetId: result.hubspotId,
              message: result.action,
            });
          }
          await bumpProgress();
        } catch (e) {
          failed++;
          await log.fail("syncContact", e, clientId);
          await bumpProgress();
        }
      }
      }

      if (toMindbody) {
        const accessToken = await getValidAccessToken(hubspotAccount);
        await log.record(
          "listHubspotContacts",
          "success",
          {
            message: `Fetching up to ${eachLimit} contacts from HubSpot`,
            direction: "hs_to_mb",
          }
        );
        let contacts;
        try {
          if (isContactSyncPinned()) {
            contacts = [];
            for (const clientId of parseSyncOnlyClientIds()) {
              const hubspotId = await searchContactByMindbodyId(
                accessToken,
                clientId
              );
              if (!hubspotId) continue;
              contacts.push({
                id: hubspotId,
                properties: { mindbody_client_id: clientId },
              });
            }
          } else {
            contacts = await searchRecentContacts(accessToken, {
              limit: eachLimit,
              properties: [
                "email",
                "firstname",
                "lastname",
                "phone",
                "mindbody_client_id",
                "createdate",
              ],
              createdOnOrAfter: settings.sync_cutoff_date,
            });
          }
        } catch (e) {
          await log.fail("listHubspotContacts", e, undefined, "hs_to_mb");
          await finishRun("failed", processed, Math.max(failed, 1));
          throw e;
        }

        await log.record("listHubspotContacts", "success", {
          message: `Fetched ${contacts.length} HubSpot contacts`,
          direction: "hs_to_mb",
          detail: { returned: contacts.length },
        });

        for (const contact of contacts) {
          log.step("syncContact.hs_to_mb.start", {
            contactId: contact.id,
          });
          try {
            const result = await syncContactHubspotToMindbody(
              tenantId,
              hubspotAccount,
              mindbodyAccount,
              settings,
              contact.id
            );
            if (result.action === "skipped") {
              await log.record("syncContact.hs_to_mb", "skipped", {
                sourceId: contact.id,
                targetId: result.mindbodyId,
                message: result.reason ?? "skipped",
                direction: "hs_to_mb",
              });
            } else {
              processed++;
              await log.record("syncContact.hs_to_mb", "success", {
                sourceId: contact.id,
                targetId: result.mindbodyId,
                message: result.action,
                direction: "hs_to_mb",
              });
            }
            await bumpProgress();
          } catch (e) {
            failed++;
            await log.fail("syncContact.hs_to_mb", e, contact.id, "hs_to_mb");
            await bumpProgress();
          }
        }
      }
    }

    if (entityType === "deal") {
      if (!settings.deals_enabled) {
        const msg = "Deal sync is disabled in settings";
        await log.record("deals_enabled.check", "skipped", { message: msg });
        await finishRun("failed", 0, 1);
        throw new Error(msg);
      }

      const toHubspot = allowsSync(
        settings.deals_direction,
        "mindbody",
        "hubspot"
      );
      const toMindbody = allowsSync(
        settings.deals_direction,
        "hubspot",
        "mindbody"
      );
      if (!toHubspot && !toMindbody) {
        const msg = "Deal direction does not allow a test sync";
        await log.record("deals_direction.check", "skipped", { message: msg });
        await finishRun("failed", 0, 1);
        throw new Error(msg);
      }

      const eachLimit =
        toHubspot && toMindbody
          ? Math.ceil(TEST_SYNC_RECORD_LIMIT / 2)
          : TEST_SYNC_RECORD_LIMIT;

      if (toHubspot) {
      const dealItems = await loadTestDealItems(
        mindbodyAccount,
        eachLimit,
        log,
        settings
      );

      if (dealItems.length === 0) {
        await log.record("loadTestDealItems", "skipped", {
          message:
            "No sales, contracts, appointments, or visits found in Mindbody for test sync",
        });
      }

      for (const item of dealItems) {
        const externalId = String(
          item.kind === "sale"
            ? item.payload.saleId
            : item.kind === "contract"
              ? item.payload.clientContractId
              : item.kind === "appointment"
                ? item.payload.mindbody_appointment_id
                : item.payload.mindbody_visit_id
        );

        log.step(`syncDeal.${item.kind}.start`, { externalId, payload: item.payload });

        try {
          const result =
            item.kind === "sale"
              ? await syncSaleToHubspotDeal(
                  tenantId,
                  hubspotAccount,
                  settings,
                  item.payload,
                  mindbodyAccount
                )
              : item.kind === "contract"
                ? await syncContractToHubspotDeal(
                    tenantId,
                    hubspotAccount,
                    mindbodyAccount,
                    settings,
                    item.payload
                  )
                : item.kind === "appointment"
                  ? await syncAppointmentToHubspotDeal(
                      tenantId,
                      hubspotAccount,
                      settings,
                      item.payload
                    )
                  : await syncVisitToHubspotDeal(
                      tenantId,
                      hubspotAccount,
                      settings,
                      item.payload
                    );

          processed++;
          await log.record(`syncDeal.${item.kind}`, "success", {
            sourceId: externalId,
            targetId: result.dealId,
            message: result.action,
          });

          for (const warning of result.warnings ?? []) {
            await log.record("syncDeal.pipeline", "skipped", {
              sourceId: externalId,
              targetId: result.dealId,
              message: warning,
            });
          }

          if (result.lineItems?.length) {
            for (const lineItem of result.lineItems) {
              processed++;
              await log.record("syncLineItem", "success", {
                sourceId: lineItem.lineItemKey,
                targetId: lineItem.hubspotId,
                message: lineItem.action,
                entityType: "line_item",
              });
            }
          } else if (item.kind === "sale" && result.lineItemSummary?.attempted) {
            await log.record("syncLineItem", "skipped", {
              sourceId: externalId,
              message:
                result.lineItemSummary.reason ??
                "Line item sync ran but no line items were found",
              entityType: "line_item",
            });
          }
          await bumpProgress();
        } catch (e) {
          failed++;
          await log.fail(`syncDeal.${item.kind}`, e, externalId);
          await bumpProgress();
        }
      }
      }

      if (toMindbody) {
        const accessToken = await getValidAccessToken(hubspotAccount);
        await log.record("listHubspotDeals", "success", {
          message: `Fetching up to ${eachLimit} deals from HubSpot`,
          direction: "hs_to_mb",
        });
        let deals;
        try {
          deals = await searchRecentDeals(accessToken, {
            limit: eachLimit,
            properties: [
              "dealname",
              "deal_source",
              "mindbody_client_id",
              "createdate",
            ],
            createdOnOrAfter: settings.sync_cutoff_date,
          });
        } catch (e) {
          await log.fail("listHubspotDeals", e, undefined, "hs_to_mb");
          await finishRun("failed", processed, Math.max(failed, 1));
          throw e;
        }

        await log.record("listHubspotDeals", "success", {
          message: `Fetched ${deals.length} HubSpot deals`,
          direction: "hs_to_mb",
          detail: { returned: deals.length },
        });

        for (const deal of deals) {
          log.step("syncDeal.hs_to_mb.start", {
            dealId: deal.id,
            dealname: deal.properties.dealname ?? null,
          });
          try {
            const result = await syncDealHubspotToMindbody(
              tenantId,
              hubspotAccount,
              mindbodyAccount,
              settings,
              deal.id
            );
            if (result.action === "skipped") {
              await log.record("syncDeal.hs_to_mb", "skipped", {
                sourceId: deal.id,
                targetId: result.mindbodyClientId,
                message: result.reason,
                direction: "hs_to_mb",
              });
            } else {
              processed++;
              await log.record("syncDeal.hs_to_mb", "success", {
                sourceId: deal.id,
                targetId: result.mindbodyClientId,
                message: "Updated Mindbody client from HubSpot deal contact",
                direction: "hs_to_mb",
              });
            }
            await bumpProgress();
          } catch (e) {
            failed++;
            await log.fail("syncDeal.hs_to_mb", e, deal.id, "hs_to_mb");
            await bumpProgress();
          }
        }
      }
    }

    const status =
      failed > 0 ? (processed > 0 ? "partial" : "failed") : "completed";

    log.step("runTestSync.complete", { processed, failed, status });
    await finishRun(status, processed, failed);

    if (status === "completed" || status === "partial") {
      const advancedTo = await advanceSyncCutoffIfEnabled(tenantId, settings);
      if (advancedTo) {
        log.step("syncCutoff.advanced", { sync_cutoff_date: advancedTo });
      }
    }

    return runId;
  } catch (e) {
    if (!runCompleted) {
      await log.fail("runTestSync", e);
      await finishRun("failed", processed, Math.max(failed, 1));
    }
    throw e;
  }
}
