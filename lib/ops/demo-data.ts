import type {
  DailyUsageRow,
  MonthlyTotals,
  OpsUsageSource,
  StudioLabel,
  SyncRunUsage,
  TenantMonthUsage,
  UsageFlagRow,
} from "@/lib/ops/usage-data";

/**
 * Made-up usage for /ops?demo=1: fictional studios with the patterns the
 * dashboard is meant to catch (busy and quiet studios, repeated full syncs,
 * test-sync loops, token storms, throttling, errors, legacy studio keys, a
 * shared site, a new and a deleted studio). Generated in memory from a fixed
 * seed relative to today, so it is stable between reloads. Never written to
 * the database; nothing here is real.
 */

const DEMO_DAYS = 95;

interface DemoStudio {
  index: number;
  name: string;
  portalId: number;
  siteId: number;
  keyOwner: "methoddata" | "studio";
  /** Mindbody-side changes per day (each ≈ 1–2 calls). */
  baseDaily: number;
  /** HubSpot contact edits per day (1–2 Mindbody writes each). */
  hubspotDaily: number;
  /** Days ago the studio connected (calls before that are zero). */
  joinedDaysAgo?: number;
  /** Days ago the studio uninstalled. */
  leftDaysAgo?: number;
  fullSyncDaysAgo?: number[];
  /** Clients in the studio (a full sync costs ~1.01 × this). */
  clients: number;
  testSyncLoopDaysAgo?: number[];
  tokenStormDaysAgo?: number[];
  throttledDaysAgo?: number[];
  errorProneDaysAgo?: number[];
  /** Days ago a few calls went out without a reason (an instrumentation gap). */
  untaggedDaysAgo?: number[];
}

const STUDIOS: DemoStudio[] = [
  { index: 1, name: "Harbor Light Yoga", portalId: 48211907, siteId: 731204, keyOwner: "methoddata", baseDaily: 140, hubspotDaily: 22, clients: 3900, fullSyncDaysAgo: [61] },
  { index: 2, name: "Ironclad Strength Co.", portalId: 47730215, siteId: 698115, keyOwner: "methoddata", baseDaily: 320, hubspotDaily: 45, clients: 6400, fullSyncDaysAgo: [9, 8, 8, 8, 6], throttledDaysAgo: [8] },
  { index: 3, name: "Bloom Pilates Studio", portalId: 49120388, siteId: 744610, keyOwner: "methoddata", baseDaily: 55, hubspotDaily: 6, clients: 1200, testSyncLoopDaysAgo: [4, 3] },
  { index: 4, name: "Summit Climbing Gym", portalId: 46602174, siteId: 652391, keyOwner: "methoddata", baseDaily: 210, hubspotDaily: 30, clients: 5200, tokenStormDaysAgo: [2], errorProneDaysAgo: [2] },
  { index: 5, name: "Tidewater Barre", portalId: 50018822, siteId: 760044, keyOwner: "methoddata", baseDaily: 38, hubspotDaily: 4, clients: 800, joinedDaysAgo: 12, fullSyncDaysAgo: [12] },
  { index: 6, name: "Northside Boxing Club", portalId: 45219930, siteId: 615087, keyOwner: "studio", baseDaily: 95, hubspotDaily: 12, clients: 2100 },
  { index: 7, name: "Cedar & Sage Wellness", portalId: 48890051, siteId: 739952, keyOwner: "methoddata", baseDaily: 75, hubspotDaily: 9, clients: 1700, errorProneDaysAgo: [20, 19, 18] },
  { index: 8, name: "Velocity Cycle House", portalId: 47512006, siteId: 688240, keyOwner: "methoddata", baseDaily: 180, hubspotDaily: 25, clients: 4300, throttledDaysAgo: [27, 26] },
  { index: 9, name: "Velocity Cycle House (Downtown)", portalId: 49955317, siteId: 688240, keyOwner: "methoddata", baseDaily: 180, hubspotDaily: 8, clients: 4300 },
  { index: 10, name: "Lotus Lane Hot Yoga", portalId: 46077741, siteId: 641178, keyOwner: "methoddata", baseDaily: 60, hubspotDaily: 7, clients: 1500, leftDaysAgo: 40 },
  { index: 11, name: "Prairie Martial Arts", portalId: 48450629, siteId: 726503, keyOwner: "studio", baseDaily: 30, hubspotDaily: 3, clients: 650, untaggedDaysAgo: [5, 31] },
  { index: 12, name: "Kinetic Physio & Movement", portalId: 50233476, siteId: 762981, keyOwner: "methoddata", baseDaily: 115, hubspotDaily: 18, clients: 2800, fullSyncDaysAgo: [33], testSyncLoopDaysAgo: [33] },
];

/** The hand-written studios above, plus ordinary ones up to DEMO_STUDIO_COUNT. */
export const DEMO_STUDIO_COUNT = 100;

const NAME_STARTS = [
  "Maple", "Granite", "Coastal", "Lumen", "Atlas", "Ember", "Willow", "Riverbend", "Juniper",
  "Blue Ridge", "Copper", "Evergreen", "Sunrise", "Highline", "True North", "Pacific", "Stonegate",
  "Aspen", "Driftwood", "Foxglove", "Hollow Creek", "Marigold", "Saltwater", "Brightside",
];
const NAME_ENDS = [
  "Yoga", "Pilates", "CrossFit", "Barre", "Fitness", "Boxing", "Cycle", "Dance Studio",
  "Martial Arts", "Climbing", "Wellness", "Strength Lab", "Hot Yoga", "Movement Co.",
];

function generatedStudios(): DemoStudio[] {
  const studios: DemoStudio[] = [];
  const used = new Set(STUDIOS.map((s) => s.name));
  for (let index = STUDIOS.length + 1; studios.length + STUDIOS.length < DEMO_STUDIO_COUNT; index++) {
    const r = (n: number) => random(index * 7919 + n);
    const name = `${NAME_STARTS[Math.floor(r(1) * NAME_STARTS.length)]} ${NAME_ENDS[Math.floor(r(2) * NAME_ENDS.length)]}`;
    if (used.has(name)) continue;
    used.add(name);
    const size = r(3);
    const clients = Math.round(300 + size * 5200);
    studios.push({
      index,
      name,
      portalId: 44000000 + Math.floor(r(4) * 6900000),
      siteId: 600000 + Math.floor(r(5) * 180000),
      keyOwner: r(6) < 0.1 ? "studio" : "methoddata",
      baseDaily: Math.round(12 + size * 230),
      hubspotDaily: Math.round(1 + size * 28),
      clients,
      joinedDaysAgo: r(7) < 0.12 ? Math.floor(r(8) * 80) : undefined,
      fullSyncDaysAgo: r(9) < 0.25 ? [Math.floor(r(10) * 90)] : undefined,
      testSyncLoopDaysAgo: r(11) < 0.04 ? [Math.floor(r(12) * 60)] : undefined,
      errorProneDaysAgo: r(13) < 0.05 ? [Math.floor(r(14) * 60)] : undefined,
    });
  }
  return studios;
}

const ALL_STUDIOS: DemoStudio[] = [...STUDIOS, ...generatedStudios()];

export function demoTenantId(index: number): string {
  return `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
}

/** Deterministic 0..1 random from a seed (mulberry32). */
function random(seed: number): number {
  let t = (seed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function dayString(daysAgo: number, now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo))
    .toISOString()
    .slice(0, 10);
}

/** Internal day row with the extra counts the flags need. */
interface DemoRow extends DailyUsageRow {
  throttled_calls: number;
}

function push(
  rows: DemoRow[],
  day: string,
  studio: DemoStudio,
  trigger: string,
  purpose: string,
  calls: number,
  extra: Partial<Pick<DemoRow, "error_calls" | "throttled_calls" | "sync_runs" | "key_owner">> = {}
) {
  if (calls <= 0) return;
  rows.push({
    day,
    tenant_id: demoTenantId(studio.index),
    trigger,
    purpose,
    key_owner: extra.key_owner ?? studio.keyOwner,
    calls,
    error_calls: extra.error_calls ?? 0,
    throttled_calls: extra.throttled_calls ?? 0,
    sync_runs: extra.sync_runs ?? 0,
  });
}

function count(list: number[] | undefined, daysAgo: number): number {
  return list?.filter((d) => d === daysAgo).length ?? 0;
}

function buildRows(now: Date): DemoRow[] {
  const rows: DemoRow[] = [];
  for (const studio of ALL_STUDIOS) {
    for (let ago = DEMO_DAYS - 1; ago >= 0; ago--) {
      if (studio.joinedDaysAgo !== undefined && ago > studio.joinedDaysAgo) continue;
      if (studio.leftDaysAgo !== undefined && ago < studio.leftDaysAgo) continue;
      const day = dayString(ago, now);
      const seed = studio.index * 1000 + ago;
      const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
      const weekly = weekday === 0 ? 0.55 : weekday === 6 ? 0.75 : 1;
      const jitter = 0.8 + random(seed) * 0.4;
      const events = Math.round(studio.baseDaily * weekly * jitter);
      const errorProne = count(studio.errorProneDaysAgo, ago) > 0;

      // Mindbody webhooks: client changes read the client; sales read purchases.
      const clientEvents = Math.round(events * 0.7);
      const saleEvents = events - clientEvents;
      push(rows, day, studio, "mindbody_webhook", "read_client", clientEvents, {
        error_calls: errorProne ? Math.round(clientEvents * 0.18) : Math.round(random(seed + 1) * 2),
      });
      push(rows, day, studio, "mindbody_webhook", "purchases", Math.round(saleEvents * 1.3));

      // HubSpot edits write to Mindbody (update, sometimes add).
      const edits = Math.round(studio.hubspotDaily * weekly * (0.7 + random(seed + 2) * 0.6));
      push(rows, day, studio, "hubspot_webhook", "write_client", Math.round(edits * 1.15), {
        error_calls: errorProne ? Math.round(edits * 0.25) : 0,
      });

      // Sign-in tokens: a couple a day; a burst on token-storm days.
      const storm = count(studio.tokenStormDaysAgo, ago) > 0;
      push(rows, day, studio, "mindbody_webhook", "token", storm ? 26 : 1 + Math.round(random(seed + 3)));

      // Retries: replays and the hourly re-send of held webhooks.
      if (random(seed + 4) < 0.25) push(rows, day, studio, "replay", "read_client", 1 + Math.round(random(seed + 5) * 6));
      if (random(seed + 6) < 0.1) push(rows, day, studio, "held_redispatch", "read_client", 3 + Math.round(random(seed + 7) * 12));

      // Field Mappings page loads and settings saves.
      if (random(seed + 8) < 0.15) push(rows, day, studio, "mapping_catalog", "custom_fields", 1 + Math.round(random(seed + 9) * 3));
      if (random(seed + 10) < 0.04) {
        push(rows, day, studio, "settings_save", "site_info", 2);
        push(rows, day, studio, "settings_save", "token", 2);
        push(rows, day, studio, "settings_save", "push_subscription", 3, { key_owner: "methoddata" });
      }

      // Full syncs: list clients 100 at a time, then re-read each one.
      const fullSyncs = count(studio.fullSyncDaysAgo, ago);
      if (fullSyncs > 0) {
        const throttled = count(studio.throttledDaysAgo, ago) > 0 ? 140 : 0;
        push(rows, day, studio, "manual_full_sync", "list_clients", Math.ceil(studio.clients / 100) * fullSyncs, { sync_runs: fullSyncs });
        push(rows, day, studio, "manual_full_sync", "read_client", studio.clients * fullSyncs, {
          sync_runs: fullSyncs,
          error_calls: throttled,
          throttled_calls: throttled,
        });
        push(rows, day, studio, "manual_full_sync", "token", fullSyncs, { sync_runs: fullSyncs });
      } else if (count(studio.throttledDaysAgo, ago) > 0) {
        push(rows, day, studio, "mindbody_webhook", "read_client", 35, { error_calls: 35, throttled_calls: 35 });
      }

      // Test syncs: ~45 calls each; loop days run many.
      const loops = count(studio.testSyncLoopDaysAgo, ago) > 0 ? 7 + Math.round(random(seed + 11) * 5) : random(seed + 12) < 0.05 ? 1 : 0;
      if (loops > 0) {
        push(rows, day, studio, "test_sync", "list_clients", loops, { sync_runs: loops });
        push(rows, day, studio, "test_sync", "contracts", loops * 20, { sync_runs: loops });
        push(rows, day, studio, "test_sync", "visits", loops * 20, { sync_runs: loops });
        push(rows, day, studio, "test_sync", "sales", loops * 3, { sync_runs: loops });
      }

      if (count(studio.untaggedDaysAgo, ago) > 0) push(rows, day, studio, "unknown", "other", 3);
    }
  }
  return rows;
}

function groupBy<T>(items: T[], keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

function monthOf(day: string): string {
  return `${day.slice(0, 7)}-01`;
}

function isError(row: DemoRow): number {
  return row.error_calls;
}

/** Same thresholds as the ops_mindbody_usage_flags view. */
function flagsFrom(rows: DemoRow[]): UsageFlagRow[] {
  const byKey = groupBy(rows, (row) => `${row.day}|${row.tenant_id}`);
  const flags: UsageFlagRow[] = [];
  for (const [key, group] of byKey) {
    const [day, tenantId] = key.split("|");
    const sum = (pick: (r: DemoRow) => number) => group.reduce((s, r) => s + pick(r), 0);
    const calls = sum((r) => r.calls);
    const errors = sum(isError);
    const flag: UsageFlagRow = {
      day,
      tenant_id: tenantId,
      calls,
      over_daily_budget: calls > 2000,
      repeated_full_syncs: Math.max(0, ...group.filter((r) => r.trigger === "manual_full_sync").map((r) => r.sync_runs)) > 2,
      repeated_test_syncs: Math.max(0, ...group.filter((r) => r.trigger === "test_sync").map((r) => r.sync_runs)) > 5,
      token_storm: sum((r) => (r.purpose === "token" ? r.calls : 0)) > 10,
      throttled: sum((r) => r.throttled_calls) > 0,
      high_error_rate: calls >= 20 && errors * 10 > calls,
      untagged: sum((r) => (r.trigger === "unknown" ? r.calls : 0)) > 0,
    };
    if (
      flag.over_daily_budget ||
      flag.repeated_full_syncs ||
      flag.repeated_test_syncs ||
      flag.token_storm ||
      flag.throttled ||
      flag.high_error_rate ||
      flag.untagged
    ) {
      flags.push(flag);
    }
  }
  return flags.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
}

function topTrigger(rows: DemoRow[]): string | null {
  const totals = new Map<string, number>();
  for (const row of rows) totals.set(row.trigger, (totals.get(row.trigger) ?? 0) + row.calls);
  return [...totals.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

function strip(row: DemoRow): DailyUsageRow {
  const { throttled_calls: _throttled, ...rest } = row;
  void _throttled;
  return rest;
}

export function createDemoUsageSource(now = new Date()): OpsUsageSource {
  const rows = buildRows(now);
  let flags: UsageFlagRow[] | undefined;

  return {
    async getMonthlyTotals(): Promise<MonthlyTotals[]> {
      const months = groupBy(rows, (row) => monthOf(row.day));
      return [...months.entries()]
        .map(([month, group]) => ({
          month,
          calls: group.reduce((s, r) => s + r.calls, 0),
          methoddata_calls: group.filter((r) => r.key_owner === "methoddata").reduce((s, r) => s + r.calls, 0),
          studio_key_calls: group.filter((r) => r.key_owner === "studio").reduce((s, r) => s + r.calls, 0),
          error_calls: group.reduce((s, r) => s + r.error_calls, 0),
          throttled_calls: group.reduce((s, r) => s + r.throttled_calls, 0),
          untagged_calls: group.filter((r) => r.trigger === "unknown").reduce((s, r) => s + r.calls, 0),
          studios: new Set(group.map((r) => r.tenant_id)).size,
        }))
        .sort((a, b) => (a.month < b.month ? 1 : -1));
    },

    async getTenantUsageForMonth(month: string): Promise<TenantMonthUsage[]> {
      const inMonth = rows.filter((r) => monthOf(r.day) === month);
      const total = inMonth.reduce((s, r) => s + r.calls, 0);
      const byTenant = groupBy(inMonth, (row) => row.tenant_id!);
      return [...byTenant.entries()]
        .map(([tenantId, group]) => {
          const studio = ALL_STUDIOS.find((s) => demoTenantId(s.index) === tenantId)!;
          const calls = group.reduce((s, r) => s + r.calls, 0);
          return {
            month,
            tenant_id: tenantId,
            portal_id: studio.leftDaysAgo !== undefined ? null : studio.portalId,
            site_id: studio.siteId,
            calls,
            methoddata_calls: group.filter((r) => r.key_owner === "methoddata").reduce((s, r) => s + r.calls, 0),
            error_calls: group.reduce((s, r) => s + r.error_calls, 0),
            throttled_calls: group.reduce((s, r) => s + r.throttled_calls, 0),
            share_pct: total ? Math.round((1000 * calls) / total) / 10 : 0,
            top_trigger: topTrigger(group),
          };
        })
        .sort((a, b) => b.calls - a.calls);
    },

    async getDailyUsage({ fromDay, toDay, tenantId }) {
      return rows
        .filter((r) => r.day >= fromDay && (!toDay || r.day < toDay) && (!tenantId || r.tenant_id === tenantId))
        .map(strip);
    },

    async getUsageFlags({ fromDay, tenantId }) {
      flags ??= flagsFrom(rows);
      return flags.filter((f) => f.day >= fromDay && (!tenantId || f.tenant_id === tenantId));
    },

    async getStudioLabels(tenantIds: string[]): Promise<Map<string, StudioLabel>> {
      const labels = new Map<string, StudioLabel>();
      for (const id of tenantIds) {
        const studio = ALL_STUDIOS.find((s) => demoTenantId(s.index) === id);
        if (!studio) continue;
        const deleted = studio.leftDaysAgo !== undefined;
        labels.set(id, {
          tenantId: id,
          name: deleted ? `${studio.name} (uninstalled)` : studio.name,
          portalId: deleted ? null : studio.portalId,
          siteId: studio.siteId,
        });
      }
      return labels;
    },

    async getRecentSyncRunUsage(tenantId: string): Promise<SyncRunUsage[]> {
      const studio = ALL_STUDIOS.find((s) => demoTenantId(s.index) === tenantId);
      if (!studio) return [];
      const runs: SyncRunUsage[] = [];
      for (const ago of [...(studio.fullSyncDaysAgo ?? [])].sort((a, b) => a - b)) {
        runs.push({
          id: `demo-full-${studio.index}-${ago}-${runs.length}`,
          startedAt: `${dayString(ago, now)}T${String(9 + (runs.length % 8)).padStart(2, "0")}:${String((runs.length * 17) % 60).padStart(2, "0")}:00Z`,
          triggerSource: "manual",
          entityType: "contact",
          status: count(studio.throttledDaysAgo, ago) > 0 ? "partial" : "completed",
          recordsProcessed: Math.round(studio.clients * 0.97),
          calls: studio.clients + Math.ceil(studio.clients / 100) + 1,
        });
      }
      for (const ago of studio.testSyncLoopDaysAgo ?? []) {
        for (let i = 0; i < 3; i++) {
          runs.push({
            id: `demo-test-${studio.index}-${ago}-${i}`,
            startedAt: `${dayString(ago, now)}T1${i}:0${i}:00Z`,
            triggerSource: "manual",
            entityType: "contact",
            status: "completed",
            recordsProcessed: 20,
            calls: 44,
          });
        }
      }
      return runs.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1)).slice(0, 10);
    },
  };
}
