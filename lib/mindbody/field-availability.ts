/**
 * Mindbody Push eventData (schema v1) vs our mapping catalog keys.
 * Webhook keys are from Mindbody Webhooks docs; a few extra keys were observed
 * on live client.updated (formId, formName, inactive, leadChannelId).
 *
 * Card/bank last-four fields exist on client webhooks but are not offered in
 * the mapping catalog.
 */
export type MindbodyFieldAvailability = "webhook" | "public_api";

/** client.created / client.updated / client.deactivated */
export const CLIENT_WEBHOOK_EVENT_DATA_KEYS = [
  "siteId",
  "clientId",
  "clientUniqueId",
  "creationDateTime",
  "status",
  "firstName",
  "lastName",
  "email",
  "mobilePhone",
  "homePhone",
  "workPhone",
  "addressLine1",
  "addressLine2",
  "city",
  "state",
  "postalCode",
  "country",
  "birthDateTime",
  "gender",
  "appointmentGenderPreference",
  "firstAppointmentDateTime",
  "referredBy",
  "isProspect",
  "isCompany",
  "isLiabilityReleased",
  "liabilityAgreementDateTime",
  "homeLocation",
  "clientNumberOfVisitsAtSite",
  "indexes",
  "indexes.indexName",
  "indexes.indexValue",
  "sendPromotionalEmails",
  "sendScheduleEmails",
  "sendAccountEmails",
  "sendPromotionalTexts",
  "sendScheduleTexts",
  "sendAccountTexts",
  "creditCardLastFour",
  "creditCardExpDate",
  "directDebitLastFour",
  "notes",
  "photoUrl",
  "previousEmail",
  "formId",
  "formName",
  "inactive",
  "leadChannelId",
] as const;

/** clientSale.created (including nested payments[] and items[]) */
export const SALE_WEBHOOK_EVENT_DATA_KEYS = [
  "siteId",
  "saleId",
  "purchasingClientId",
  "payments",
  "payments.paymentId",
  "payments.paymentMethodId",
  "payments.paymentMethodName",
  "payments.paymentAmountPaid",
  "payments.paymentLastFour",
  "payments.paymentNotes",
  "saleDateTime",
  "soldById",
  "soldByName",
  "locationId",
  "totalAmountPaid",
  "items",
  "items.itemId",
  "items.type",
  "items.name",
  "items.amountPaid",
  "items.amountDiscounted",
  "items.quantity",
  "items.recipientClientId",
  "items.paymentReferenceId",
] as const;

/** clientContract.created (updated/deleted are a subset) */
export const CONTRACT_WEBHOOK_EVENT_DATA_KEYS = [
  "siteId",
  "clientId",
  "clientUniqueId",
  "clientFirstName",
  "clientLastName",
  "clientEmail",
  "agreementDateTime",
  "contractSoldByStaffId",
  "contractSoldByStaffFirstName",
  "contractSoldByStaffLastName",
  "contractOriginationLocation",
  "contractId",
  "contractName",
  "clientContractId",
  "contractStartDateTime",
  "contractEndDateTime",
  "isAutoRenewing",
] as const;

/** appointmentBooking.created / updated */
export const APPOINTMENT_WEBHOOK_EVENT_DATA_KEYS = [
  "siteId",
  "appointmentId",
  "status",
  "isConfirmed",
  "hasArrived",
  "locationId",
  "clientId",
  "clientFirstName",
  "clientLastName",
  "clientEmail",
  "clientPhone",
  "staffId",
  "staffFirstName",
  "staffLastName",
  "startDateTime",
  "endDateTime",
  "durationMinutes",
  "genderRequested",
  "resources",
  "resources.id",
  "resources.name",
  "notes",
  "formulaNotes",
  "icdCodes",
  "icdCodes.code",
  "icdCodes.description",
  "providerId",
  "sessionTypeId",
  "appointmentName",
] as const;

/** classRosterBooking.created / status.updated */
export const VISIT_WEBHOOK_EVENT_DATA_KEYS = [
  "siteId",
  "locationId",
  "classId",
  "classRosterBookingId",
  "classStartDateTime",
  "classEndDateTime",
  "signedInStatus",
  "staffId",
  "staffName",
  "maxCapacity",
  "webCapacity",
  "totalBooked",
  "webBooked",
  "totalWaitlisted",
  "clientId",
  "clientUniqueId",
  "clientFirstName",
  "clientLastName",
  "clientEmail",
  "clientPhone",
  "clientPassId",
  "clientPassSessionsTotal",
  "clientPassSessionsDeducted",
  "clientPassSessionsRemaining",
  "clientPassActivationDateTime",
  "clientPassExpirationDateTime",
  "bookingOriginatedFromWaitlist",
  "clientsNumberOfVisitsAtSite",
  "itemId",
  "itemName",
  "itemSiteId",
] as const;

/**
 * Catalog key → Push eventData path. Presence here means the catalog field
 * can be filled from a webhook without a Public API GET.
 */
export const CONTACT_CATALOG_WEBHOOK_PATH: Record<string, string> = {
  Id: "clientId",
  UniqueId: "clientUniqueId",
  Email: "email",
  FirstName: "firstName",
  LastName: "lastName",
  MobilePhone: "mobilePhone",
  HomePhone: "homePhone",
  WorkPhone: "workPhone",
  AddressLine1: "addressLine1",
  AddressLine2: "addressLine2",
  City: "city",
  State: "state",
  PostalCode: "postalCode",
  Country: "country",
  BirthDate: "birthDateTime",
  Gender: "gender",
  CreationDate: "creationDateTime",
  FirstAppointmentDate: "firstAppointmentDateTime",
  IsProspect: "isProspect",
  IsCompany: "isCompany",
  Active: "inactive",
  Status: "status",
  Notes: "notes",
  ReferredBy: "referredBy",
  "HomeLocation.Id": "homeLocation",
  PhotoUrl: "photoUrl",
  PreviousEmail: "previousEmail",
  ClientNumberOfVisitsAtSite: "clientNumberOfVisitsAtSite",
  IsLiabilityReleased: "isLiabilityReleased",
  LiabilityAgreementDateTime: "liabilityAgreementDateTime",
  AppointmentGenderPreference: "appointmentGenderPreference",
  SendPromotionalEmails: "sendPromotionalEmails",
  SendScheduleEmails: "sendScheduleEmails",
  SendAccountEmails: "sendAccountEmails",
  SendPromotionalTexts: "sendPromotionalTexts",
  SendScheduleTexts: "sendScheduleTexts",
  SendAccountTexts: "sendAccountTexts",
  SiteId: "siteId",
  FormId: "formId",
  FormName: "formName",
  LeadChannelId: "leadChannelId",
  Indexes: "indexes",
};

/** Present on client webhooks; not offered in the mapping catalog (PCI). */
export const CLIENT_WEBHOOK_KEYS_EXCLUDED_FROM_CATALOG = [
  "creditCardLastFour",
  "creditCardExpDate",
  "directDebitLastFour",
] as const;

export const SALE_CATALOG_WEBHOOK_PATH: Record<string, string> = {
  saleId: "saleId",
  clientId: "purchasingClientId",
  totalAmount: "totalAmountPaid",
  paymentsTotal: "totalAmountPaid",
  amount: "totalAmountPaid",
  saleDateTime: "saleDateTime",
  soldById: "soldById",
  soldByName: "soldByName",
  locationId: "locationId",
  siteId: "siteId",
  paymentId: "payments.paymentId",
  paymentMethodId: "payments.paymentMethodId",
  paymentMethodName: "payments.paymentMethodName",
  paymentAmountPaid: "payments.paymentAmountPaid",
  paymentNotes: "payments.paymentNotes",
};

/** Present on sale webhooks; not offered in the mapping catalog (PCI). */
export const SALE_WEBHOOK_KEYS_EXCLUDED_FROM_CATALOG = [
  "payments.paymentLastFour",
] as const;

export const CONTRACT_CATALOG_WEBHOOK_PATH: Record<string, string> = {
  clientContractId: "clientContractId",
  clientUniqueId: "clientUniqueId",
  clientId: "clientId",
  contractName: "contractName",
  contractStartDateTime: "contractStartDateTime",
  contractEndDateTime: "contractEndDateTime",
  agreementDate: "agreementDateTime",
  locationId: "contractOriginationLocation",
  contractId: "contractId",
  isAutoRenewing: "isAutoRenewing",
  clientFirstName: "clientFirstName",
  clientLastName: "clientLastName",
  clientEmail: "clientEmail",
  contractSoldByStaffId: "contractSoldByStaffId",
  contractSoldByStaffFirstName: "contractSoldByStaffFirstName",
  contractSoldByStaffLastName: "contractSoldByStaffLastName",
  siteId: "siteId",
};

export const APPOINTMENT_CATALOG_WEBHOOK_PATH: Record<string, string> = {
  mindbody_appointment_id: "appointmentId",
  source_client_reference: "clientId",
  resolved_contact_client_id: "clientId",
  status_raw: "status",
  derived_stage: "status",
  start_datetime: "startDateTime",
  end_datetime: "endDateTime",
  session_type_id: "sessionTypeId",
  appointment_name: "appointmentName",
  staff_id: "staffId",
  staff_name: "staffFirstName",
  staff_first_name: "staffFirstName",
  staff_last_name: "staffLastName",
  resource_ids: "resources.id",
  resource_names: "resources.name",
  deal_name: "appointmentName",
  location_id: "locationId",
  duration_minutes: "durationMinutes",
  is_confirmed: "isConfirmed",
  has_arrived: "hasArrived",
  notes: "notes",
  client_email: "clientEmail",
  client_first_name: "clientFirstName",
  client_last_name: "clientLastName",
  client_phone: "clientPhone",
  gender_requested: "genderRequested",
  formula_notes: "formulaNotes",
  icd_codes: "icdCodes",
  provider_id: "providerId",
  site_id: "siteId",
};

export const VISIT_CATALOG_WEBHOOK_PATH: Record<string, string> = {
  mindbody_visit_id: "classRosterBookingId",
  source_client_id: "clientId",
  start_datetime: "classStartDateTime",
  end_datetime: "classEndDateTime",
  visit_name: "itemName",
  service_name: "itemName",
  status_raw: "signedInStatus",
  derived_stage: "signedInStatus",
  staff_id: "staffId",
  staff_name: "staffName",
  deal_name: "itemName",
  class_id: "classId",
  location_id: "locationId",
  signed_in_status: "signedInStatus",
  item_id: "itemId",
  item_name: "itemName",
  site_id: "siteId",
  client_unique_id: "clientUniqueId",
  client_first_name: "clientFirstName",
  client_last_name: "clientLastName",
  client_email: "clientEmail",
  client_phone: "clientPhone",
  max_capacity: "maxCapacity",
  web_capacity: "webCapacity",
  total_booked: "totalBooked",
  web_booked: "webBooked",
  total_waitlisted: "totalWaitlisted",
  client_pass_id: "clientPassId",
  client_pass_sessions_total: "clientPassSessionsTotal",
  client_pass_sessions_deducted: "clientPassSessionsDeducted",
  client_pass_sessions_remaining: "clientPassSessionsRemaining",
  client_pass_activation: "clientPassActivationDateTime",
  client_pass_expiration: "clientPassExpirationDateTime",
  booking_from_waitlist: "bookingOriginatedFromWaitlist",
  clients_visits_at_site: "clientsNumberOfVisitsAtSite",
  item_site_id: "itemSiteId",
};

export const LINE_ITEM_CATALOG_WEBHOOK_PATH: Record<string, string> = {
  line_item_key: "items",
  mindbody_sale_id: "saleId",
  name: "items.name",
  quantity: "items.quantity",
  unit_price: "items.amountPaid",
  line_total: "items.amountPaid",
  item_id: "items.itemId",
  recipient_client_id: "items.recipientClientId",
  is_service: "items.type",
  item_type: "items.type",
  amount_discounted: "items.amountDiscounted",
  payment_reference_id: "items.paymentReferenceId",
};

function fromMap(
  key: string,
  map: Record<string, string>
): MindbodyFieldAvailability {
  return key in map ? "webhook" : "public_api";
}

export function contactFieldAvailability(key: string): MindbodyFieldAvailability {
  if (key.startsWith("custom:")) return "public_api";
  return fromMap(key, CONTACT_CATALOG_WEBHOOK_PATH);
}

export function saleFieldAvailability(key: string): MindbodyFieldAvailability {
  return fromMap(key, SALE_CATALOG_WEBHOOK_PATH);
}

export function contractFieldAvailability(
  key: string
): MindbodyFieldAvailability {
  return fromMap(key, CONTRACT_CATALOG_WEBHOOK_PATH);
}

export function appointmentFieldAvailability(
  key: string
): MindbodyFieldAvailability {
  return fromMap(key, APPOINTMENT_CATALOG_WEBHOOK_PATH);
}

export function visitFieldAvailability(key: string): MindbodyFieldAvailability {
  return fromMap(key, VISIT_CATALOG_WEBHOOK_PATH);
}

export function lineItemFieldAvailability(
  key: string
): MindbodyFieldAvailability {
  return fromMap(key, LINE_ITEM_CATALOG_WEBHOOK_PATH);
}

export function dealFieldAvailability(
  source: "sale" | "contract" | "appointment" | "visit",
  key: string
): MindbodyFieldAvailability {
  switch (source) {
    case "sale":
      return saleFieldAvailability(key);
    case "contract":
      return contractFieldAvailability(key);
    case "appointment":
      return appointmentFieldAvailability(key);
    case "visit":
      return visitFieldAvailability(key);
  }
}

/** Mindbody Add/Update Client fields we will write on HubSpot → Mindbody. */
export const MINDBODY_CONTACT_WRITABLE_FIELDS = new Set([
  "Email",
  "FirstName",
  "LastName",
  "MiddleName",
  "MobilePhone",
  "HomePhone",
  "WorkPhone",
  "WorkExtension",
  "AddressLine1",
  "AddressLine2",
  "City",
  "State",
  "PostalCode",
  "Country",
  "BirthDate",
  "Gender",
  "AppointmentGenderPreference",
  "ReferredBy",
  "Notes",
  "IsProspect",
  "IsCompany",
  "Status",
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

const MINDBODY_CONTACT_IDENTITY_FIELDS = new Set(["Id", "UniqueId"]);

export function isMindbodyContactFieldWritable(fieldKey: string): boolean {
  const key = fieldKey.trim();
  if (!key || MINDBODY_CONTACT_IDENTITY_FIELDS.has(key)) return false;
  if (key.startsWith("custom:")) return true;
  return MINDBODY_CONTACT_WRITABLE_FIELDS.has(key);
}

export function contactWebhookPath(key: string): string | undefined {
  return CONTACT_CATALOG_WEBHOOK_PATH[key];
}

export function lineItemWebhookPath(key: string): string | undefined {
  return LINE_ITEM_CATALOG_WEBHOOK_PATH[key];
}

export function dealWebhookPath(
  source: "sale" | "contract" | "appointment" | "visit",
  key: string
): string | undefined {
  switch (source) {
    case "sale":
      return SALE_CATALOG_WEBHOOK_PATH[key];
    case "contract":
      return CONTRACT_CATALOG_WEBHOOK_PATH[key];
    case "appointment":
      return APPOINTMENT_CATALOG_WEBHOOK_PATH[key];
    case "visit":
      return VISIT_CATALOG_WEBHOOK_PATH[key];
  }
}

/** True when a Push eventData key is mapped, nested under a mapped parent, or excluded. */
export function webhookKeyIsCatalogued(
  key: string,
  catalogPaths: Iterable<string>,
  excluded: readonly string[] = []
): boolean {
  if (excluded.includes(key)) return true;
  const paths = new Set(catalogPaths);
  if (paths.has(key)) return true;
  const parts = key.split(".");
  for (let i = 1; i < parts.length; i++) {
    if (paths.has(parts.slice(0, i).join("."))) return true;
  }
  for (const path of paths) {
    if (path.startsWith(`${key}.`)) return true;
  }
  return false;
}
