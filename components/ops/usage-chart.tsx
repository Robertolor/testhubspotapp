import { TRIGGER_GROUPS, type TriggerGroupKey } from "@/lib/ops/usage-data";

/**
 * Categorical slots 1-6 of the validated reference palette (dataviz skill),
 * in fixed order: a group keeps its colour whatever else is on screen. Aqua,
 * yellow and magenta are under 3:1 on white, so the chart always has a legend
 * with labels and a table view.
 */
export const GROUP_COLORS: Record<TriggerGroupKey, string> = {
  webhooks: "#2a78d6",
  full_sync: "#eb6834",
  test_sync: "#1baf7a",
  retries: "#eda100",
  setup: "#e87ba4",
  other: "#008300",
};

export function formatCount(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

function shortDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

const CHART_HEIGHT_PX = 160;

/**
 * Pixel heights for one day's stack, bottom first. Segments under a pixel are
 * dropped (their numbers stay in the tooltip and table), a day with any calls
 * shows at least 2px, and the 2px surface gap only goes between segments tall
 * enough to keep their colour readable.
 */
export function stackSegments(
  groups: Record<TriggerGroupKey, number>,
  max: number
): { key: TriggerGroupKey; px: number; gapAbove: boolean }[] {
  const scale = CHART_HEIGHT_PX / Math.max(1, max);
  const visible = TRIGGER_GROUPS.map((g) => ({ key: g.key, px: groups[g.key] * scale })).filter(
    (s) => s.px >= 1
  );
  const total = TRIGGER_GROUPS.reduce((sum, g) => sum + groups[g.key], 0);
  if (visible.length === 0 && total > 0) {
    const biggest = [...TRIGGER_GROUPS].sort((a, b) => groups[b.key] - groups[a.key])[0];
    return [{ key: biggest.key, px: 2, gapAbove: false }];
  }
  return visible.map((s, i) => ({
    key: s.key,
    px: Math.max(1, Math.round(s.px)),
    gapAbove: i > 0 && s.px >= 4 && visible[i - 1].px >= 4,
  }));
}

export function UsageLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-brand-muted">
      {TRIGGER_GROUPS.map((group) => (
        <li key={group.key} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="inline-block h-2.5 w-2.5 rounded-sm"
            style={{ backgroundColor: GROUP_COLORS[group.key] }}
          />
          {group.label}
        </li>
      ))}
    </ul>
  );
}

/** Daily Mindbody calls, stacked by reason. Hover a day for its numbers. */
export function DailyUsageChart({
  days,
  caption,
}: {
  days: { day: string; groups: Record<TriggerGroupKey, number>; total: number }[];
  caption: string;
}) {
  const max = Math.max(1, ...days.map((d) => d.total));
  const total = days.reduce((sum, d) => sum + d.total, 0);

  return (
    <figure className="space-y-3">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-semibold text-brand-ink">{caption}</span>
        <span className="text-xs text-brand-muted">{formatCount(total)} calls</span>
      </figcaption>
      <UsageLegend />
      <div className="flex gap-2">
        <div className="flex h-40 flex-col justify-between text-right text-[11px] tabular-nums text-brand-muted">
          <span>{formatCount(max)}</span>
          <span>0</span>
        </div>
        <div className="relative h-40 flex-1 border-b border-brand-border">
          <div aria-hidden className="absolute inset-x-0 top-0 border-t border-dashed border-brand-border" />
          <div className="absolute inset-0 flex items-end gap-[2px]">
            {days.map((d) => {
              const tip = [
                `${shortDay(d.day)}: ${formatCount(d.total)} calls`,
                ...TRIGGER_GROUPS.filter((g) => d.groups[g.key] > 0).map(
                  (g) => `${g.label}: ${formatCount(d.groups[g.key])}`
                ),
              ].join("\n");
              return (
                <div
                  key={d.day}
                  title={tip}
                  className="group flex h-full min-w-0 flex-1 cursor-default flex-col justify-end hover:bg-brand-paper"
                >
                  <div className="flex flex-col-reverse overflow-hidden rounded-t-[4px]">
                    {stackSegments(d.groups, max).map((segment) => (
                      <div
                        key={segment.key}
                        style={{
                          height: segment.px,
                          marginTop: segment.gapAbove ? 2 : 0,
                          backgroundColor: GROUP_COLORS[segment.key],
                        }}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="flex justify-between pl-8 text-[11px] text-brand-muted">
        <span>{days[0] ? shortDay(days[0].day) : ""}</span>
        <span>{days.length > 2 ? shortDay(days[Math.floor(days.length / 2)].day) : ""}</span>
        <span>{days.length > 1 ? shortDay(days[days.length - 1].day) : ""}</span>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-xs font-medium text-brand-link">Show as table</summary>
        <div className="mt-2 max-h-72 overflow-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead className="text-brand-muted">
              <tr>
                <th className="py-1 pr-3 font-medium">Day (UTC)</th>
                {TRIGGER_GROUPS.map((g) => (
                  <th key={g.key} className="py-1 pr-3 text-right font-medium">
                    {g.label}
                  </th>
                ))}
                <th className="py-1 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {[...days].reverse().map((d) => (
                <tr key={d.day} className="border-t border-brand-border">
                  <td className="py-1 pr-3">{d.day}</td>
                  {TRIGGER_GROUPS.map((g) => (
                    <td key={g.key} className="py-1 pr-3 text-right">
                      {formatCount(d.groups[g.key])}
                    </td>
                  ))}
                  <td className="py-1 text-right font-medium">{formatCount(d.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
