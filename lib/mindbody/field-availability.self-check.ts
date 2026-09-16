import {
  APPOINTMENT_CATALOG_WEBHOOK_PATH,
  APPOINTMENT_WEBHOOK_EVENT_DATA_KEYS,
  CLIENT_WEBHOOK_EVENT_DATA_KEYS,
  CLIENT_WEBHOOK_KEYS_EXCLUDED_FROM_CATALOG,
  CONTACT_CATALOG_WEBHOOK_PATH,
  CONTRACT_CATALOG_WEBHOOK_PATH,
  CONTRACT_WEBHOOK_EVENT_DATA_KEYS,
  LINE_ITEM_CATALOG_WEBHOOK_PATH,
  SALE_CATALOG_WEBHOOK_PATH,
  SALE_WEBHOOK_EVENT_DATA_KEYS,
  SALE_WEBHOOK_KEYS_EXCLUDED_FROM_CATALOG,
  VISIT_CATALOG_WEBHOOK_PATH,
  VISIT_WEBHOOK_EVENT_DATA_KEYS,
  appointmentFieldAvailability,
  contactFieldAvailability,
  contractFieldAvailability,
  isMindbodyContactFieldWritable,
  lineItemFieldAvailability,
  saleFieldAvailability,
  visitFieldAvailability,
  webhookKeyIsCatalogued,
} from "./field-availability";
import { listMindbodyStaticContactFields } from "./field-catalog";
import { listMindbodyLineItemFields } from "./line-item-field-catalog";
import {
  listMindbodyAppointmentFields,
  listMindbodyContractFields,
  listMindbodySaleFields,
  listMindbodyVisitFields,
} from "./deal-field-catalog";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function assertWebhookCoverage(
  eventKeys: readonly string[],
  catalogPaths: Record<string, string>,
  excluded: readonly string[],
  label: string
): void {
  const missing = eventKeys.filter(
    (key) => !webhookKeyIsCatalogued(key, Object.values(catalogPaths), excluded)
  );
  assert(
    missing.length === 0,
    `${label} webhook keys not tagged in catalog: ${missing.join(", ")}`
  );
}

function assertCatalogTags(
  fields: {
    key: string;
    availability: "webhook" | "public_api";
    webhookPath?: string;
  }[]
): void {
  for (const field of fields) {
    assert(
      field.availability === "webhook" || field.availability === "public_api",
      `${field.key} missing availability`
    );
    if (field.availability === "webhook") {
      assert(
        Boolean(field.webhookPath),
        `${field.key} tagged webhook but missing webhookPath`
      );
    } else {
      assert(
        !field.webhookPath,
        `${field.key} tagged public_api but has webhookPath ${field.webhookPath}`
      );
    }
  }
}

export function runFieldAvailabilitySelfCheck(): void {
  assert(contactFieldAvailability("Email") === "webhook", "Email is on client webhook");
  assert(contactFieldAvailability("Id") === "webhook", "Id maps from clientId");
  assert(isMindbodyContactFieldWritable("Email"), "Email is writable on reverse");
  assert(isMindbodyContactFieldWritable("Notes"), "Notes is writable on reverse");
  assert(isMindbodyContactFieldWritable("custom:3"), "custom fields are writable");
  assert(isMindbodyContactFieldWritable("HomeLocation.Id"), "home location id is writable");
  assert(!isMindbodyContactFieldWritable("Id"), "Id is identity, not a reverse write");
  assert(
    !isMindbodyContactFieldWritable("AccountBalance"),
    "AccountBalance is not writable"
  );
  assert(
    !isMindbodyContactFieldWritable("HomeLocation.Name"),
    "home location name is not writable"
  );
  assert(contactFieldAvailability("FormId") === "webhook", "FormId is on live client webhook");
  assert(
    contactFieldAvailability("AccountBalance") === "public_api",
    "AccountBalance is GET-only"
  );
  assert(
    contactFieldAvailability("custom:3") === "public_api",
    "custom client fields are GET-only"
  );
  assert(
    contactFieldAvailability("EmergencyContactInfoName") === "public_api",
    "emergency contact is GET-only"
  );
  assert(saleFieldAvailability("saleId") === "webhook", "saleId on sale webhook");
  assert(
    saleFieldAvailability("clientUniqueId") === "public_api",
    "sale webhook has purchasingClientId not unique id"
  );
  assert(
    saleFieldAvailability("originalSaleDateTime") === "public_api",
    "originalSaleDateTime is GET-only"
  );
  assert(
    contractFieldAvailability("clientContractId") === "webhook",
    "contract id on webhook"
  );
  assert(
    contractFieldAvailability("autopayStatus") === "public_api",
    "autopayStatus is not on contract webhook (isAutoRenewing is)"
  );
  assert(
    appointmentFieldAvailability("mindbody_appointment_id") === "webhook",
    "appointment id on webhook"
  );
  assert(
    visitFieldAvailability("program_id") === "public_api",
    "program_id is not on class roster webhook"
  );
  assert(
    lineItemFieldAvailability("name") === "webhook",
    "line name on sale items[]"
  );
  assert(
    lineItemFieldAvailability("description") === "public_api",
    "line description is GET-only"
  );

  assertWebhookCoverage(
    CLIENT_WEBHOOK_EVENT_DATA_KEYS,
    CONTACT_CATALOG_WEBHOOK_PATH,
    CLIENT_WEBHOOK_KEYS_EXCLUDED_FROM_CATALOG,
    "client"
  );
  assertWebhookCoverage(
    SALE_WEBHOOK_EVENT_DATA_KEYS,
    { ...SALE_CATALOG_WEBHOOK_PATH, ...LINE_ITEM_CATALOG_WEBHOOK_PATH },
    SALE_WEBHOOK_KEYS_EXCLUDED_FROM_CATALOG,
    "sale"
  );
  assertWebhookCoverage(
    CONTRACT_WEBHOOK_EVENT_DATA_KEYS,
    CONTRACT_CATALOG_WEBHOOK_PATH,
    [],
    "contract"
  );
  assertWebhookCoverage(
    APPOINTMENT_WEBHOOK_EVENT_DATA_KEYS,
    APPOINTMENT_CATALOG_WEBHOOK_PATH,
    [],
    "appointment"
  );
  assertWebhookCoverage(
    VISIT_WEBHOOK_EVENT_DATA_KEYS,
    VISIT_CATALOG_WEBHOOK_PATH,
    [],
    "visit"
  );

  const catalogs = [
    ...listMindbodyStaticContactFields(),
    ...listMindbodySaleFields(),
    ...listMindbodyContractFields(),
    ...listMindbodyAppointmentFields(),
    ...listMindbodyVisitFields(),
    ...listMindbodyLineItemFields(),
  ];
  assertCatalogTags(catalogs);
}

runFieldAvailabilitySelfCheck();
console.log("field availability self-check passed");
