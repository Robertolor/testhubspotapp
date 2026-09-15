import {
  lineItemFieldAvailability,
  lineItemWebhookPath,
  type MindbodyFieldAvailability,
} from "@/lib/mindbody/field-availability";

export interface MindbodyLineItemFieldCatalogItem {
  key: string;
  label: string;
  type: string;
  availability: MindbodyFieldAvailability;
  webhookPath?: string;
}

const LINE_ITEM_FIELDS: Omit<
  MindbodyLineItemFieldCatalogItem,
  "availability" | "webhookPath"
>[] = [
  { key: "line_item_key", label: "Line item key", type: "string" },
  { key: "mindbody_sale_id", label: "Sale ID", type: "string" },
  { key: "sale_detail_id", label: "Sale detail ID", type: "string" },
  { key: "name", label: "Name", type: "string" },
  { key: "description", label: "Description", type: "string" },
  { key: "quantity", label: "Quantity", type: "number" },
  { key: "unit_price", label: "Unit price", type: "number" },
  { key: "line_total", label: "Line total", type: "number" },
  { key: "item_id", label: "Item ID", type: "string" },
  { key: "contract_id", label: "Contract ID", type: "string" },
  { key: "recipient_client_id", label: "Recipient client ID", type: "string" },
  { key: "is_service", label: "Is service", type: "boolean" },
  { key: "category_id", label: "Category ID", type: "string" },
  { key: "subcategory_id", label: "Subcategory ID", type: "string" },
  { key: "returned", label: "Returned", type: "boolean" },
  { key: "item_type", label: "Item type", type: "string" },
  { key: "amount_discounted", label: "Amount discounted", type: "number" },
  { key: "payment_reference_id", label: "Payment reference ID", type: "string" },
];

export function listMindbodyLineItemFields(): MindbodyLineItemFieldCatalogItem[] {
  return LINE_ITEM_FIELDS.map((field) => ({
    ...field,
    availability: lineItemFieldAvailability(field.key),
    webhookPath: lineItemWebhookPath(field.key),
  }));
}
