import { decryptStoredText } from "@/lib/crypto/stored-text";
import { getSupabase } from "@/lib/db/client";
import type { MindbodyUsageTrigger } from "@/lib/mindbody/usage-context";

/**
 * Reads for the /ops usage dashboard. Everything comes from the
 * ops_mindbody_usage_* views (migration 20261022120000), plus studio labels.
 * Server-only: uses the service role.
 */

/** What Mindbody charges per call. Unconfirmed (docs/tasks/ops-mindbody-usage-dashboard.md §4.4a). */
export function mindbodyPricePerCall(): number {
  const value = Number(process.env.MINDBODY_PRICE_PER_CALL);
  return Number.isFinite(value) && value > 0 ? value : 0.002;
}

/** Charts fold the triggers into six groups, in a fixed order (fixed colours). */
export const TRIGGER_GROUPS = [
  { key: "webhooks", label: "Webhooks", triggers: ["mindbody_webhook", "hubspot_webhook"] },
  { key: "full_sync", label: "Full sync", triggers: ["manual_full_sync"] },
  { key: "test_sync", label: "Test sync", triggers: ["test_sync"] },
  { key: "retries", label: "Retries", triggers: ["replay", "held_redispatch"] },
  {
    key: "setup",
    label: "Settings & setup",
    triggers: ["settings_save", "mapping_catalog", "studio_name", "activation"],
  },
  { key: "other", label: "Other", triggers: ["tenant_delete", "ops_script", "unknown"] },
] as const satisfies readonly {
  key: string;
  label: string;
  triggers: readonly MindbodyUsageTrigger[];
}[];

export type TriggerGroupKey = (typeof TRIGGER_GROUPS)[number]["key"];

export function triggerGroup(trigger: string): TriggerGroupKey {
  const group = TRIGGER_GROUPS.find((g) =>
    (g.triggers as readonly string[]).includes(trigger)
  );
  return group?.key ?? "other";
}

export interface MonthlyTotals {
  month: string;
  calls: number;
  methoddata_calls: number;
  studio_key_calls: number;
  error_calls: number;
  throttled_calls: number;
  untagged_calls: number;
  studios: number;
}

export interface TenantMonthUsage {
  month: string;
  tenant_id: string | null;
  portal_id: number | null;
  site_id: number | null;
  calls: number;
  methoddata_calls: number;
  error_calls: number;
  throttled_calls: number;
  share_pct: number;
  top_trigger: string | null;
}

export interface DailyUsageRow {
  day: string;
  tenant_id: string | null;
  trigger: string;
  purpose: string;
  key_owner: string;
  calls: number;
  error_calls: number;
  sync_runs: number;
}

export interface UsageFlagRow {
  day: string;
  tenant_id: string | null;
  calls: number;
  over_daily_budget: boolean;
  repeated_full_syncs: boolean;
  repeated_test_syncs: boolean;
  token_storm: boolean;
  throttled: boolean;
  high_error_rate: boolean;
  untagged: boolean;
}

export interface StudioLabel {
  tenantId: string;
  name: string;
  portalId: number | null;
  siteId: number | null;
}

/** Postgres bigint counts arrive as strings or numbers; make them numbers. */
function numeric<T extends object>(row: T): T {
  const out: Record<string, unknown> = { ...(row as Record<string, unknown>) };
  for (const [key, value] of Object.entries(out)) {
    if (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value) && key !== "tenant_id") {
      out[key] = Number(value);
    }
  }
  return out as T;
}

export function currentMonth(now = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

/** "2026-10" or "2026-10-01" → "2026-10-01"; anything else → null. */
export function parseMonth(value: string | undefined): string | null {
  const match = value?.match(/^(\d{4})-(\d{2})(?:-01)?$/);
  if (!match) return null;
  const month = Number(match[2]);
  return month >= 1 && month <= 12 ? `${match[1]}-${match[2]}-01` : null;
}

/** "2026-10-01" → "2026-11-01". */
export function nextMonth(month: string): string {
  const date = new Date(`${month}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 10);
}

/** Days the month chart shows: the whole month, or up to today for this month. */
export function monthChartDays(month: string, now = new Date()): number {
  if (month === currentMonth(now)) return now.getUTCDate();
  const end = new Date(`${nextMonth(month)}T00:00:00Z`);
  end.setUTCDate(0);
  return end.getUTCDate();
}

export function daysAgo(days: number, now = new Date()): string {
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - days));
  return date.toISOString().slice(0, 10);
}

/** Month-to-date total scaled to the whole month; null for past months. */
export function projectMonthEnd(calls: number, month: string, now = new Date()): number | null {
  if (month !== currentMonth(now)) return null;
  const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  const elapsed = now.getUTCDate() - 1 + now.getUTCHours() / 24 + now.getUTCMinutes() / 1440;
  return elapsed < 0.25 ? calls : Math.round((calls / elapsed) * daysInMonth);
}

export async function getMonthlyTotals(): Promise<MonthlyTotals[]> {
  const { data, error } = await getSupabase()
    .from("ops_mindbody_usage_monthly")
    .select("*")
    .order("month", { ascending: false })
    .limit(12);
  if (error) throw error;
  return (data ?? []).map((row) => numeric(row as MonthlyTotals));
}

export async function getTenantUsageForMonth(month: string): Promise<TenantMonthUsage[]> {
  const { data, error } = await getSupabase()
    .from("ops_mindbody_usage_by_tenant")
    .select("*")
    .eq("month", month)
    .order("calls", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => numeric(row as TenantMonthUsage));
}

export async function getDailyUsage(options: {
  fromDay: string;
  toDay?: string;
  tenantId?: string;
}): Promise<DailyUsageRow[]> {
  let query = getSupabase()
    .from("ops_mindbody_usage_daily")
    .select("*")
    .gte("day", options.fromDay)
    .order("day", { ascending: true })
    .limit(5000);
  if (options.toDay) query = query.lt("day", options.toDay);
  if (options.tenantId) query = query.eq("tenant_id", options.tenantId);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((row) => numeric(row as DailyUsageRow));
}

export async function getUsageFlags(options: {
  fromDay: string;
  tenantId?: string;
}): Promise<UsageFlagRow[]> {
  let query = getSupabase()
    .from("ops_mindbody_usage_flags")
    .select("*")
    .gte("day", options.fromDay)
    .order("day", { ascending: false })
    .limit(200);
  if (options.tenantId) query = query.eq("tenant_id", options.tenantId);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((row) => numeric(row as UsageFlagRow));
}

/** Studio names for display: the Mindbody site name, else the HubSpot domain, else the portal. */
export async function getStudioLabels(tenantIds: string[]): Promise<Map<string, StudioLabel>> {
  const labels = new Map<string, StudioLabel>();
  const ids = [...new Set(tenantIds.filter(Boolean))];
  if (ids.length === 0) return labels;

  const supabase = getSupabase();
  const [hubspot, mindbody] = await Promise.all([
    supabase.from("hubspot_accounts").select("tenant_id, portal_id, hub_domain").in("tenant_id", ids),
    supabase.from("mindbody_accounts").select("tenant_id, site_id, site_name").in("tenant_id", ids),
  ]);
  if (hubspot.error) throw hubspot.error;
  if (mindbody.error) throw mindbody.error;

  for (const id of ids) {
    const hs = hubspot.data?.find((row) => row.tenant_id === id);
    const mb = mindbody.data?.find((row) => row.tenant_id === id);
    const siteName = decryptStoredText((mb?.site_name as string | null) ?? null);
    const hubDomain = decryptStoredText((hs?.hub_domain as string | null) ?? null);
    const portalId = (hs?.portal_id as number | null) ?? null;
    labels.set(id, {
      tenantId: id,
      name: siteName || hubDomain || (portalId ? `Portal ${portalId}` : "Deleted studio"),
      portalId,
      siteId: (mb?.site_id as number | null) ?? null,
    });
  }
  return labels;
}

export interface SyncRunUsage {
  id: string;
  startedAt: string;
  triggerSource: string;
  entityType: string | null;
  status: string;
  recordsProcessed: number;
  calls: number;
}

/** The studio's latest sync runs, each with the Mindbody calls it made. */
export async function getRecentSyncRunUsage(tenantId: string, limit = 10): Promise<SyncRunUsage[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("sync_runs")
    .select("id, started_at, trigger_source, entity_type, status, records_processed")
    .eq("tenant_id", tenantId)
    .order("started_at", { ascending: false })
    .limit(limit);
  if (error) throw error;

  return Promise.all(
    (data ?? []).map(async (run) => {
      const { count } = await supabase
        .from("mindbody_api_calls")
        .select("id", { count: "exact", head: true })
        .eq("sync_run_id", run.id);
      return {
        id: run.id as string,
        startedAt: run.started_at as string,
        triggerSource: run.trigger_source as string,
        entityType: (run.entity_type as string | null) ?? null,
        status: run.status as string,
        recordsProcessed: (run.records_processed as number | null) ?? 0,
        calls: count ?? 0,
      };
    })
  );
}

/** Where the dashboard reads from: the database, or made-up demo data (lib/ops/demo-data.ts). */
export interface OpsUsageSource {
  getMonthlyTotals(): Promise<MonthlyTotals[]>;
  getTenantUsageForMonth(month: string): Promise<TenantMonthUsage[]>;
  getDailyUsage(options: { fromDay: string; toDay?: string; tenantId?: string }): Promise<DailyUsageRow[]>;
  getUsageFlags(options: { fromDay: string; tenantId?: string }): Promise<UsageFlagRow[]>;
  getStudioLabels(tenantIds: string[]): Promise<Map<string, StudioLabel>>;
  getRecentSyncRunUsage(tenantId: string): Promise<SyncRunUsage[]>;
}

export const dbUsageSource: OpsUsageSource = {
  getMonthlyTotals,
  getTenantUsageForMonth,
  getDailyUsage,
  getUsageFlags,
  getStudioLabels,
  getRecentSyncRunUsage: (tenantId) => getRecentSyncRunUsage(tenantId),
};

/** Rows of [day, group → calls] for every day in the range, zero-filled. */
export function dailyCallsByGroup(
  rows: DailyUsageRow[],
  fromDay: string,
  days: number
): { day: string; groups: Record<TriggerGroupKey, number>; total: number }[] {
  const out: { day: string; groups: Record<TriggerGroupKey, number>; total: number }[] = [];
  const start = new Date(`${fromDay}T00:00:00Z`);
  const index = new Map<string, number>();
  for (let i = 0; i < days; i++) {
    const day = new Date(start.getTime() + i * 86_400_000).toISOString().slice(0, 10);
    index.set(day, out.length);
    out.push({
      day,
      groups: Object.fromEntries(TRIGGER_GROUPS.map((g) => [g.key, 0])) as Record<TriggerGroupKey, number>,
      total: 0,
    });
  }
  for (const row of rows) {
    const at = index.get(String(row.day).slice(0, 10));
    if (at === undefined) continue;
    out[at].groups[triggerGroup(row.trigger)] += row.calls;
    out[at].total += row.calls;
  }
  return out;
}

/** Calls per purpose (what the calls did), largest first. */
export function callsByPurpose(rows: DailyUsageRow[]): { purpose: string; calls: number; errors: number }[] {
  const totals = new Map<string, { calls: number; errors: number }>();
  for (const row of rows) {
    const entry = totals.get(row.purpose) ?? { calls: 0, errors: 0 };
    entry.calls += row.calls;
    entry.errors += row.error_calls;
    totals.set(row.purpose, entry);
  }
  return [...totals.entries()]
    .map(([purpose, value]) => ({ purpose, ...value }))
    .sort((a, b) => b.calls - a.calls);
}
