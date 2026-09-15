import type { MindbodyMappingSource } from "@/lib/db/types";
import {
  dealFieldAvailability,
  dealWebhookPath,
  type MindbodyFieldAvailability,
} from "@/lib/mindbody/field-availability";

export type MindbodyDealSource = MindbodyMappingSource;

export type MindbodyDealCatalogEntity =
  | "sale"
  | "contract"
  | "appointment"
  | "visit";

export interface MindbodyDealFieldCatalogItem {
  key: string;
  label: string;
  type: string;
  source: MindbodyDealSource;
  availability: MindbodyFieldAvailability;
  webhookPath?: string;
}

type DealFieldDef = Omit<
  MindbodyDealFieldCatalogItem,
  "availability" | "webhookPath"
>;

const SALE_FIELDS: DealFieldDef[] = [
  { key: "saleId", label: "Sale ID", type: "string", source: "sale" },
  { key: "clientId", label: "Client ID", type: "string", source: "sale" },
  { key: "clientUniqueId", label: "Client unique ID", type: "string", source: "sale" },
  { key: "totalAmount", label: "Total amount", type: "number", source: "sale" },
  { key: "paymentsTotal", label: "Payments total", type: "number", source: "sale" },
  { key: "amount", label: "Amount", type: "number", source: "sale" },
  { key: "saleDateTime", label: "Sale date", type: "datetime", source: "sale" },
  { key: "originalSaleDateTime", label: "Original sale date", type: "datetime", source: "sale" },
  { key: "soldById", label: "Sold by ID", type: "string", source: "sale" },
  { key: "soldByName", label: "Sold by name", type: "string", source: "sale" },
  { key: "locationId", label: "Location ID", type: "number", source: "sale" },
  { key: "siteId", label: "Site ID", type: "number", source: "sale" },
  { key: "paymentId", label: "Payment ID", type: "string", source: "sale" },
  {
    key: "paymentMethodId",
    label: "Payment method ID",
    type: "string",
    source: "sale",
  },
  {
    key: "paymentMethodName",
    label: "Payment method name",
    type: "string",
    source: "sale",
  },
  {
    key: "paymentAmountPaid",
    label: "Payment amount paid",
    type: "number",
    source: "sale",
  },
  { key: "paymentNotes", label: "Payment notes", type: "string", source: "sale" },
];

const CONTRACT_FIELDS: DealFieldDef[] = [
  {
    key: "clientContractId",
    label: "Contract ID",
    type: "string",
    source: "contract",
  },
  {
    key: "clientUniqueId",
    label: "Client unique ID",
    type: "string",
    source: "contract",
  },
  { key: "contractName", label: "Contract name", type: "string", source: "contract" },
  {
    key: "contractStartDateTime",
    label: "Contract start",
    type: "datetime",
    source: "contract",
  },
  {
    key: "contractEndDateTime",
    label: "Contract end",
    type: "datetime",
    source: "contract",
  },
  { key: "agreementDate", label: "Agreement date", type: "datetime", source: "contract" },
  { key: "autopayStatus", label: "Autopay status", type: "string", source: "contract" },
  { key: "locationId", label: "Location ID", type: "number", source: "contract" },
  { key: "clientId", label: "Client ID", type: "string", source: "contract" },
  { key: "contractId", label: "Contract type ID", type: "string", source: "contract" },
  { key: "isAutoRenewing", label: "Auto renewing", type: "boolean", source: "contract" },
  { key: "clientFirstName", label: "Client first name", type: "string", source: "contract" },
  { key: "clientLastName", label: "Client last name", type: "string", source: "contract" },
  { key: "clientEmail", label: "Client email", type: "string", source: "contract" },
  {
    key: "contractSoldByStaffId",
    label: "Sold by staff ID",
    type: "string",
    source: "contract",
  },
  {
    key: "contractSoldByStaffFirstName",
    label: "Sold by staff first name",
    type: "string",
    source: "contract",
  },
  {
    key: "contractSoldByStaffLastName",
    label: "Sold by staff last name",
    type: "string",
    source: "contract",
  },
  { key: "siteId", label: "Site ID", type: "number", source: "contract" },
];

const APPOINTMENT_FIELDS: DealFieldDef[] = [
  { key: "mindbody_appointment_id", label: "Appointment ID", type: "string", source: "appointment" },
  { key: "record_key", label: "Record key", type: "string", source: "appointment" },
  { key: "source_client_reference", label: "Source client reference", type: "string", source: "appointment" },
  { key: "resolved_contact_client_id", label: "Resolved contact client ID", type: "string", source: "appointment" },
  { key: "status_raw", label: "Status", type: "string", source: "appointment" },
  { key: "derived_stage", label: "Derived stage", type: "string", source: "appointment" },
  { key: "start_datetime", label: "Start date/time", type: "datetime", source: "appointment" },
  { key: "end_datetime", label: "End date/time", type: "datetime", source: "appointment" },
  { key: "session_type_id", label: "Session type ID", type: "string", source: "appointment" },
  { key: "appointment_name", label: "Appointment name", type: "string", source: "appointment" },
  { key: "staff_id", label: "Staff ID", type: "string", source: "appointment" },
  { key: "staff_name", label: "Staff name", type: "string", source: "appointment" },
  { key: "staff_first_name", label: "Staff first name", type: "string", source: "appointment" },
  { key: "staff_last_name", label: "Staff last name", type: "string", source: "appointment" },
  { key: "resource_ids", label: "Resource IDs", type: "string", source: "appointment" },
  { key: "resource_names", label: "Resource names", type: "string", source: "appointment" },
  { key: "deal_name", label: "Deal name", type: "string", source: "appointment" },
  { key: "location_id", label: "Location ID", type: "string", source: "appointment" },
  { key: "duration_minutes", label: "Duration (minutes)", type: "number", source: "appointment" },
  { key: "is_confirmed", label: "Confirmed", type: "boolean", source: "appointment" },
  { key: "has_arrived", label: "Has arrived", type: "boolean", source: "appointment" },
  { key: "notes", label: "Notes", type: "string", source: "appointment" },
  { key: "client_email", label: "Client email", type: "string", source: "appointment" },
  { key: "client_first_name", label: "Client first name", type: "string", source: "appointment" },
  { key: "client_last_name", label: "Client last name", type: "string", source: "appointment" },
  { key: "client_phone", label: "Client phone", type: "string", source: "appointment" },
  { key: "gender_requested", label: "Gender requested", type: "string", source: "appointment" },
  { key: "formula_notes", label: "Formula notes", type: "string", source: "appointment" },
  { key: "icd_codes", label: "ICD codes", type: "string", source: "appointment" },
  { key: "provider_id", label: "Provider ID", type: "string", source: "appointment" },
  { key: "site_id", label: "Site ID", type: "number", source: "appointment" },
];

const VISIT_FIELDS: DealFieldDef[] = [
  { key: "mindbody_visit_id", label: "Visit ID", type: "string", source: "visit" },
  { key: "record_key", label: "Record key", type: "string", source: "visit" },
  { key: "source_client_id", label: "Source client ID", type: "string", source: "visit" },
  { key: "start_datetime", label: "Start date/time", type: "datetime", source: "visit" },
  { key: "end_datetime", label: "End date/time", type: "datetime", source: "visit" },
  { key: "visit_name", label: "Visit name", type: "string", source: "visit" },
  { key: "service_name", label: "Service name", type: "string", source: "visit" },
  { key: "status_raw", label: "Status", type: "string", source: "visit" },
  { key: "derived_stage", label: "Derived stage", type: "string", source: "visit" },
  { key: "program_id", label: "Program ID", type: "string", source: "visit" },
  { key: "program_name", label: "Program name", type: "string", source: "visit" },
  { key: "schedule_type", label: "Schedule type", type: "string", source: "visit" },
  { key: "staff_id", label: "Staff ID", type: "string", source: "visit" },
  { key: "staff_name", label: "Staff name", type: "string", source: "visit" },
  { key: "deal_name", label: "Deal name", type: "string", source: "visit" },
  { key: "class_id", label: "Class ID", type: "string", source: "visit" },
  { key: "location_id", label: "Location ID", type: "string", source: "visit" },
  { key: "signed_in_status", label: "Signed-in status", type: "string", source: "visit" },
  { key: "item_id", label: "Item ID", type: "string", source: "visit" },
  { key: "item_name", label: "Item name", type: "string", source: "visit" },
  { key: "site_id", label: "Site ID", type: "number", source: "visit" },
  { key: "client_unique_id", label: "Client unique ID", type: "string", source: "visit" },
  { key: "client_first_name", label: "Client first name", type: "string", source: "visit" },
  { key: "client_last_name", label: "Client last name", type: "string", source: "visit" },
  { key: "client_email", label: "Client email", type: "string", source: "visit" },
  { key: "client_phone", label: "Client phone", type: "string", source: "visit" },
  { key: "max_capacity", label: "Max capacity", type: "number", source: "visit" },
  { key: "web_capacity", label: "Web capacity", type: "number", source: "visit" },
  { key: "total_booked", label: "Total booked", type: "number", source: "visit" },
  { key: "web_booked", label: "Web booked", type: "number", source: "visit" },
  { key: "total_waitlisted", label: "Total waitlisted", type: "number", source: "visit" },
  { key: "client_pass_id", label: "Client pass ID", type: "string", source: "visit" },
  {
    key: "client_pass_sessions_total",
    label: "Pass sessions total",
    type: "number",
    source: "visit",
  },
  {
    key: "client_pass_sessions_deducted",
    label: "Pass sessions deducted",
    type: "number",
    source: "visit",
  },
  {
    key: "client_pass_sessions_remaining",
    label: "Pass sessions remaining",
    type: "number",
    source: "visit",
  },
  {
    key: "client_pass_activation",
    label: "Pass activation date",
    type: "datetime",
    source: "visit",
  },
  {
    key: "client_pass_expiration",
    label: "Pass expiration date",
    type: "datetime",
    source: "visit",
  },
  {
    key: "booking_from_waitlist",
    label: "Booked from waitlist",
    type: "boolean",
    source: "visit",
  },
  {
    key: "clients_visits_at_site",
    label: "Client visits at site",
    type: "number",
    source: "visit",
  },
  { key: "item_site_id", label: "Item site ID", type: "number", source: "visit" },
];

const SALE_PRIORITY = new Set(["saleId", "totalAmount", "clientId"]);
const CONTRACT_PRIORITY = new Set([
  "clientContractId",
  "contractName",
  "contractStartDateTime",
]);

function tagDealFields(items: DealFieldDef[]): MindbodyDealFieldCatalogItem[] {
  return items.map((field) => ({
    ...field,
    availability: dealFieldAvailability(field.source, field.key),
    webhookPath: dealWebhookPath(field.source, field.key),
  }));
}

function sortDealFields(items: MindbodyDealFieldCatalogItem[]): MindbodyDealFieldCatalogItem[] {
  const priority =
    items[0]?.source === "sale" ? SALE_PRIORITY : CONTRACT_PRIORITY;
  return [...items].sort((a, b) => {
    const aPriority = priority.has(a.key) ? 0 : 1;
    const bPriority = priority.has(b.key) ? 0 : 1;
    if (aPriority !== bPriority) return aPriority - bPriority;
    return a.label.localeCompare(b.label, undefined, { sensitivity: "base" });
  });
}

export function parseMindbodyDealCatalogEntity(
  value: string | null
): MindbodyDealCatalogEntity | null {
  if (
    value === "sale" ||
    value === "contract" ||
    value === "appointment" ||
    value === "visit"
  ) {
    return value;
  }
  return null;
}

export function listMindbodySaleFields(): MindbodyDealFieldCatalogItem[] {
  return sortDealFields(tagDealFields(SALE_FIELDS));
}

export function listMindbodyContractFields(): MindbodyDealFieldCatalogItem[] {
  return sortDealFields(tagDealFields(CONTRACT_FIELDS));
}

export function listMindbodyAppointmentFields(): MindbodyDealFieldCatalogItem[] {
  return sortDealFields(tagDealFields(APPOINTMENT_FIELDS));
}

export function listMindbodyVisitFields(): MindbodyDealFieldCatalogItem[] {
  return sortDealFields(tagDealFields(VISIT_FIELDS));
}

export function listMindbodyDealFieldsForSource(
  source: MindbodyDealSource
): MindbodyDealFieldCatalogItem[] {
  switch (source) {
    case "sale":
      return listMindbodySaleFields();
    case "contract":
      return listMindbodyContractFields();
    case "appointment":
      return listMindbodyAppointmentFields();
    case "visit":
      return listMindbodyVisitFields();
  }
}

export function inferDealMindbodySource(fieldKey: string): MindbodyDealSource | null {
  if (SALE_FIELDS.some((field) => field.key === fieldKey)) return "sale";
  if (CONTRACT_FIELDS.some((field) => field.key === fieldKey)) return "contract";
  if (APPOINTMENT_FIELDS.some((field) => field.key === fieldKey)) return "appointment";
  if (VISIT_FIELDS.some((field) => field.key === fieldKey)) return "visit";
  return null;
}
