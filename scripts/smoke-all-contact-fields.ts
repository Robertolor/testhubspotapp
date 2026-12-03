/**
 * Expand contact mappings to all safe writable fields, round-trip the pinned
 * client both ways, then restore mappings, field values, and direction.
 * Prints field keys and pass/fail only.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getContact, searchContactByMindbodyId, updateContact } from "@/lib/hubspot/crm";
import { listHubspotProperties } from "@/lib/hubspot/property-catalog";
import { getHubspotAccountByPortal, getValidAccessToken } from "@/lib/hubspot/tokens";
import {
  addOrUpdateMindbodyClient,
  fetchMindbodyClient,
  getMindbodyAccountByTenant,
  listMindbodyCustomClientFieldDefinitions,
} from "@/lib/mindbody/client";
import {
  isMindbodyContactFieldWritable,
  MINDBODY_CONTACT_WRITABLE_FIELDS,
} from "@/lib/mindbody/field-availability";
import { parseSyncOnlyClientIds } from "@/lib/mindbody/lockdown";
import { extractMindbodyValue } from "@/lib/mapping/transform";
import { getSupabase } from "@/lib/db/client";
import { getFieldMappings } from "@/lib/sync/field-mappings";
import {
  applyContactMappings,
  applyHubspotContactToMindbody,
} from "@/lib/sync/field-mappings";
import {
  syncContactHubspotToMindbody,
  syncContactMindbodyToHubspot,
} from "@/lib/sync/contacts";
import { normalizeSyncSettings } from "@/lib/sync/runtime-rules";
import type { FieldMapping, SyncSettings } from "@/lib/db/types";

const TENANT_ID = "97a3b9c7-74c9-44ff-9201-eec8735e2154";
const PORTAL_ID = 50339335;
const PIN = "100014053";
const ECHO_WAIT_MS = 11_000;

const PREFERRED_HS: Record<string, string> = {
  Email: "email",
  Id: "mindbody_client_id",
  FirstName: "firstname",
  LastName: "lastname",
  MobilePhone: "phone",
  AddressLine1: "address",
  City: "city",
  State: "state",
  PostalCode: "zip",
  Country: "country",
  BirthDate: "date_of_birth",
};

const SKIP_MUTATE = new Set([
  "Email",
  "Id",
  "UniqueId",
  "IsCompany",
  "Status",
  "Active",
  "IsLiabilityReleased",
  "LiabilityAgreementDateTime",
  "SendPromotionalEmails",
  "SendScheduleEmails",
  "SendAccountEmails",
  "SendPromotionalTexts",
  "SendScheduleTexts",
  "SendAccountTexts",
  "HomeLocation.Id",
]);

function loadEnvLocal(): void {
  const path = resolve(process.cwd(), ".env.local");
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

function hsPropName(mbField: string): string {
  const preferred = PREFERRED_HS[mbField];
  if (preferred) return preferred;
  const slug = mbField
    .replace(/^custom:/, "cf_")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase()
    .slice(0, 36);
  return `mbft_${slug}`;
}

function comparable(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") return String(value);
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  return text.replace(/\s+/g, " ").toLowerCase();
}

function phoneDigits(value: unknown): string {
  return String(value ?? "").replace(/\D/g, "");
}

function valuesMatch(mbField: string, expected: unknown, actual: unknown): boolean {
  if (mbField.includes("Phone")) {
    const a = phoneDigits(expected);
    const b = phoneDigits(actual);
    return a.length > 0 && (a === b || b.endsWith(a) || a.endsWith(b));
  }
  return comparable(expected) === comparable(actual);
}

async function loadSettings(): Promise<SyncSettings> {
  const { data, error } = await getSupabase()
    .from("sync_settings")
    .select("*")
    .eq("tenant_id", TENANT_ID)
    .single();
  if (error || !data) throw new Error("sync_settings not found");
  return normalizeSyncSettings(data as Record<string, unknown>);
}

async function restoreMappings(rows: FieldMapping[]): Promise<void> {
  const { error: delError } = await getSupabase()
    .from("field_mappings")
    .delete()
    .eq("tenant_id", TENANT_ID)
    .eq("entity_type", "contact");
  if (delError) throw delError;
  if (rows.length === 0) return;
  const { error } = await getSupabase().from("field_mappings").insert(
    rows.map((row) => ({
      tenant_id: row.tenant_id,
      entity_type: row.entity_type,
      hubspot_property: row.hubspot_property,
      mindbody_field: row.mindbody_field,
      is_custom: row.is_custom,
      is_system: row.is_system,
      hubspot_property_type: row.hubspot_property_type,
      mindbody_field_type: row.mindbody_field_type,
      mindbody_source: row.mindbody_source,
    }))
  );
  if (error) throw error;
}

async function ensureHsProperty(
  accessToken: string,
  name: string,
  type: string
): Promise<void> {
  const hsType =
    type === "boolean" ? "bool" : type === "number" ? "number" : type === "datetime" ? "date" : "string";
  const fieldType =
    hsType === "bool"
      ? "booleancheckbox"
      : hsType === "number"
        ? "number"
        : hsType === "date"
          ? "date"
          : "text";
  const body: Record<string, unknown> = {
    name,
    label: `MB fulltest ${name}`,
    type: hsType,
    fieldType,
    groupName: "mindbody_sync",
  };
  if (hsType === "bool") {
    body.options = [
      { label: "Yes", value: "true", displayOrder: 0, hidden: false },
      { label: "No", value: "false", displayOrder: 1, hidden: false },
    ];
  }
  const res = await fetch("https://api.hubapi.com/crm/v3/properties/contacts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (res.ok || res.status === 409) return;
  const text = await res.text();
  if (text.includes("already exists")) return;
  throw new Error(`Create HubSpot property ${name} failed: ${text}`);
}

function fieldKind(mbField: string, type: string): "boolean" | "datetime" | "number" | "string" {
  const normalized = (type ?? "").toLowerCase();
  if (
    mbField.startsWith("Is") ||
    mbField.startsWith("Send") ||
    normalized.includes("bool")
  ) {
    return "boolean";
  }
  if (
    mbField === "HomeLocation.Id" ||
    normalized.includes("number") ||
    normalized.includes("int")
  ) {
    return "number";
  }
  if (
    mbField === "BirthDate" ||
    mbField.includes("DateTime") ||
    normalized.includes("date") ||
    normalized.includes("time")
  ) {
    return "datetime";
  }
  return "string";
}

function testValue(mbField: string, type: string): string | boolean {
  const kind = fieldKind(mbField, type);
  if (mbField === "Gender") return "Female";
  if (mbField === "AppointmentGenderPreference") return "Female";
  if (mbField === "Country") return "US";
  if (mbField === "State") return "CA";
  if (mbField === "PostalCode") return "94105";
  if (mbField === "City") return "FtCity";
  if (mbField === "AddressLine1") return "100 Ft Ave";
  if (mbField === "AddressLine2") return "Ste 2";
  if (mbField === "WorkExtension") return "12";
  if (mbField.includes("Phone")) return "5550100999";
  if (kind === "datetime") return "1990-01-15";
  if (kind === "boolean") return true;
  if (kind === "number") return "7";
  if (mbField === "FirstName") return "FtFirst";
  if (mbField === "LastName") return "FtLast";
  if (mbField === "MiddleName") return "FtMid";
  if (mbField === "Notes") return "FtNotes";
  if (mbField === "ReferredBy") return "FtRef";
  return `Ft${mbField.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8)}`;
}

function readMbField(client: Record<string, unknown>, mbField: string): unknown {
  if (mbField === "HomeLocation.Id") {
    const loc = client.HomeLocation;
    if (loc && typeof loc === "object") {
      return (loc as { Id?: unknown }).Id;
    }
  }
  return extractMindbodyValue(client, mbField);
}

async function main(): Promise<void> {
  loadEnvLocal();
  const pin = parseSyncOnlyClientIds();
  if (pin.length !== 1 || pin[0] !== PIN) {
    throw new Error(`Pin must be exactly ${PIN}`);
  }

  const hubspot = await getHubspotAccountByPortal(PORTAL_ID);
  if (!hubspot || hubspot.tenant_id !== TENANT_ID) {
    throw new Error("Sandbox portal/tenant mismatch");
  }
  const mindbody = await getMindbodyAccountByTenant(TENANT_ID);
  if (!mindbody || mindbody.site_id === 5721493) {
    throw new Error("Refusing this smoke on a locked live Mindbody site");
  }

  const originalMappings = await getFieldMappings(TENANT_ID, "contact");
  const customDefs = await listMindbodyCustomClientFieldDefinitions(mindbody);
  const writable = [
    ...[...MINDBODY_CONTACT_WRITABLE_FIELDS],
    ...customDefs.map((field) => `custom:${field.Id}`),
  ].filter((field) => isMindbodyContactFieldWritable(field));

  const accessToken = await getValidAccessToken(hubspot);
  await fetch("https://api.hubapi.com/crm/v3/properties/contacts/groups", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: "mindbody_sync",
      label: "MethodData Sync For Mindbody",
      displayOrder: -1,
    }),
  });
  const hsCatalog = await listHubspotProperties(accessToken, "contacts");
  const hsNames = new Set(hsCatalog.map((item) => item.name));

  const existingByMb = new Map(
    originalMappings.map((row) => [row.mindbody_field, row])
  );
  const usedHs = new Set(originalMappings.map((row) => row.hubspot_property));
  const expanded: FieldMapping[] = [...originalMappings];

  for (const mbField of writable) {
    if (existingByMb.has(mbField)) continue;
    if (mbField.startsWith("custom:")) {
      const id = Number(mbField.slice("custom:".length));
      const def = customDefs.find((item) => item.Id === id);
      const type = (def?.DataType ?? "").toLowerCase();
      if (
        !type.includes("text") &&
        type !== "string" &&
        !type.includes("memo") &&
        !type.includes("double") &&
        !type.includes("int") &&
        !type.includes("number")
      ) {
        continue;
      }
    }
    let hsName = hsPropName(mbField);
    if (usedHs.has(hsName) && !PREFERRED_HS[mbField]) {
      hsName = `${hsName}_x`.slice(0, 40);
    }
    if (!hsNames.has(hsName)) {
      const type = mbField.startsWith("custom:")
        ? customDefs.find((d) => `custom:${d.Id}` === mbField)?.DataType ?? "string"
        : mbField === "HomeLocation.Id" || mbField.includes("Is") || mbField.startsWith("Send")
          ? mbField === "HomeLocation.Id"
            ? "number"
            : "boolean"
          : mbField === "BirthDate" || mbField.includes("DateTime") || mbField.includes("Date")
            ? "datetime"
            : "string";
      const normalized =
        type.toLowerCase().includes("bool")
          ? "boolean"
          : type.toLowerCase().includes("date")
            ? "datetime"
            : type.toLowerCase().includes("int") || type.toLowerCase().includes("number")
              ? "number"
              : "string";
      await ensureHsProperty(accessToken, hsName, normalized);
      hsNames.add(hsName);
    }
    usedHs.add(hsName);
    expanded.push({
      id: `tmp-${mbField}`,
      tenant_id: TENANT_ID,
      entity_type: "contact",
      hubspot_property: hsName,
      mindbody_field: mbField,
      is_custom: hsName.startsWith("mbft_") || hsName.startsWith("mindbody_"),
      is_system: false,
      hubspot_property_type: "string",
      mindbody_field_type: "string",
      mindbody_source: null,
    });
  }

  await restoreMappings(expanded.filter((row) => !row.id.startsWith("tmp-")).concat(
    expanded.filter((row) => row.id.startsWith("tmp-"))
  ));
  const liveMappings = await getFieldMappings(TENANT_ID, "contact");

  const originalMb = (await fetchMindbodyClient(mindbody, PIN)) as unknown as Record<
    string,
    unknown
  > | null;
  if (!originalMb?.Email) throw new Error("Pinned client missing");
  const originalEmail = String(originalMb.Email);
  const originalFirst = String(originalMb.FirstName ?? "Test");
  const originalLast = String(originalMb.LastName ?? "Contact");

  const hubspotId = await searchContactByMindbodyId(accessToken, PIN);
  if (!hubspotId) throw new Error("Pinned HubSpot contact missing");
  const hsPropNames = [
    ...new Set([
      ...liveMappings.map((row) => row.hubspot_property),
      "email",
      "firstname",
      "lastname",
      "phone",
      "mindbody_client_id",
    ]),
  ];
  const originalHs = await getContact(accessToken, hubspotId, hsPropNames);

  const mutateFields = liveMappings
    .map((row) => row.mindbody_field)
    .filter((field) => {
      if (!isMindbodyContactFieldWritable(field) || SKIP_MUTATE.has(field)) {
        return false;
      }
      if (field.startsWith("custom:")) {
        const id = Number(field.slice("custom:".length));
        const def = customDefs.find((item) => item.Id === id);
        const type = (def?.DataType ?? "").toLowerCase();
        return (
          type.includes("text") ||
          type === "string" ||
          type.includes("memo") ||
          type.includes("double") ||
          type.includes("int") ||
          type.includes("number")
        );
      }
      return true;
    });

  const settings = await loadSettings();
  const bothWays: SyncSettings = {
    ...settings,
    contacts_enabled: true,
    contacts_direction: "bidirectional",
  };

  const hsTestProps: Record<string, string> = {};
  const expectedByMb: Record<string, unknown> = {};
  for (const mapping of liveMappings) {
    if (!mutateFields.includes(mapping.mindbody_field)) continue;
    const value = testValue(
      mapping.mindbody_field,
      mapping.mindbody_field.startsWith("custom:")
        ? customDefs.find(
            (item) => `custom:${item.Id}` === mapping.mindbody_field
          )?.DataType ?? "string"
        : mapping.mindbody_field_type ?? "string"
    );
    expectedByMb[mapping.mindbody_field] = value;
    hsTestProps[mapping.hubspot_property] = String(value);
  }

  const results: Array<{ field: string; reverse?: string; forward?: string }> = [];
  try {
    await updateContact(accessToken, hubspotId, hsTestProps);
    await sleep(ECHO_WAIT_MS);
    const reverse = await syncContactHubspotToMindbody(
      TENANT_ID,
      hubspot,
      mindbody,
      bothWays,
      hubspotId
    );
    if (reverse.action === "skipped") {
      throw new Error(reverse.reason ?? "Reverse sync skipped");
    }
    const afterReverse = (await fetchMindbodyClient(mindbody, PIN)) as unknown as Record<
      string,
      unknown
    >;
    for (const field of mutateFields) {
      const actual = readMbField(afterReverse, field);
      results.push({
        field,
        reverse: valuesMatch(field, expectedByMb[field], actual) ? "pass" : "fail",
      });
    }

    await addOrUpdateMindbodyClient(mindbody, {
      Id: PIN,
      Email: originalEmail,
      FirstName: String(expectedByMb.FirstName ?? originalFirst),
      LastName: String(expectedByMb.LastName ?? originalLast),
      ...Object.fromEntries(
        mutateFields
          .filter((field) => !field.startsWith("custom:") && field !== "HomeLocation.Id")
          .map((field) => [field, expectedByMb[field]])
      ),
      CustomClientFields: mutateFields
        .filter((field) => field.startsWith("custom:"))
        .map((field) => ({
          Id: Number(field.slice("custom:".length)),
          Value: String(expectedByMb[field]),
        })),
    });
    await sleep(ECHO_WAIT_MS);
    const forward = await syncContactMindbodyToHubspot(
      TENANT_ID,
      hubspot,
      mindbody,
      bothWays,
      PIN,
      `full-fields-${Date.now()}`
    );
    if (forward.action === "skipped") {
      throw new Error(forward.reason ?? "Forward sync skipped");
    }
    const afterForward = await getContact(accessToken, hubspotId, hsPropNames);
    for (const mapping of liveMappings) {
      if (!mutateFields.includes(mapping.mindbody_field)) continue;
      const row = results.find((item) => item.field === mapping.mindbody_field);
      const actual = afterForward[mapping.hubspot_property];
      const verdict = valuesMatch(
        mapping.mindbody_field,
        expectedByMb[mapping.mindbody_field],
        actual
      )
        ? "pass"
        : "fail";
      if (row) row.forward = verdict;
    }
  } finally {
    try {
      await addOrUpdateMindbodyClient(mindbody, {
        Id: PIN,
        Email: originalEmail,
        FirstName: originalFirst,
        LastName: originalLast,
        MiddleName: String(originalMb.MiddleName ?? ""),
        MobilePhone: String(originalMb.MobilePhone ?? ""),
        HomePhone: String(originalMb.HomePhone ?? ""),
        WorkPhone: String(originalMb.WorkPhone ?? ""),
        AddressLine1: String(originalMb.AddressLine1 ?? ""),
        AddressLine2: String(originalMb.AddressLine2 ?? ""),
        City: String(originalMb.City ?? ""),
        State: String(originalMb.State ?? ""),
        PostalCode: String(originalMb.PostalCode ?? ""),
        Country: String(originalMb.Country ?? ""),
        Notes: String(originalMb.Notes ?? ""),
        ReferredBy: String(originalMb.ReferredBy ?? ""),
        Gender: originalMb.Gender as string | undefined,
      });
    } catch (error) {
      console.error(
        "restore mindbody failed",
        error instanceof Error ? error.message : error
      );
    }
    try {
      const restoreHs: Record<string, string> = {};
      for (const name of Object.keys(hsTestProps)) {
        restoreHs[name] = originalHs[name] ?? "";
      }
      await updateContact(accessToken, hubspotId, restoreHs);
    } catch (error) {
      console.error(
        "restore hubspot failed",
        error instanceof Error ? error.message : error
      );
    }
    await restoreMappings(originalMappings);
  }

  const skipped = writable.filter((field) => SKIP_MUTATE.has(field) || !mutateFields.includes(field));
  const reverseFail = results.filter((row) => row.reverse === "fail").map((row) => row.field);
  const forwardFail = results.filter((row) => row.forward === "fail").map((row) => row.field);
  const unusedApply = applyHubspotContactToMindbody;
  void applyContactMappings;
  void unusedApply;

  console.log(
    JSON.stringify(
      {
        ok: reverseFail.length === 0 && forwardFail.length === 0,
        originalMappingCount: originalMappings.length,
        expandedMappingCount: liveMappings.length,
        tested: results,
        skippedDangerousOrIdentity: skipped,
        customFieldTypes: customDefs.map((item) => ({
          id: item.Id,
          dataType: item.DataType ?? null,
        })),
        reverseFail,
        forwardFail,
        restoredMappings: (await getFieldMappings(TENANT_ID, "contact")).length,
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
