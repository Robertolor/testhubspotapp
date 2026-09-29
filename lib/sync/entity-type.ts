import type { EntityType } from "@/lib/db/types";

const SYNC_ENTITY_TYPES: readonly EntityType[] = [
  "contact",
  "deal",
  "line_item",
];

export function parseSyncEntityType(
  value: unknown,
  fallback: EntityType = "contact"
): EntityType | null {
  if (value == null || value === "") return fallback;
  if (typeof value !== "string") return null;
  return SYNC_ENTITY_TYPES.includes(value as EntityType)
    ? (value as EntityType)
    : null;
}
