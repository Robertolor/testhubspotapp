import Link from "next/link";
import { requireOperator } from "@/lib/auth/operator";
import { DailyUsageChart, formatCount } from "@/components/ops/usage-chart";
import {
  DemoBanner,
  ErrorNotice,
  FlagList,
  formatUsd,
  formatUsdPerCall,
  monthLabel,
  MonthPicker,
  opsQuery,
  StatTile,
  triggerLabel,
} from "@/components/ops/ops-ui";
import { createDemoUsageSource } from "@/lib/ops/demo-data";
import {
  currentMonth,
  dailyCallsByGroup,
  daysAgo,
  dbUsageSource,
  mindbodyPricePerCall,
  parseMonth,
  projectMonthEnd,
} from "@/lib/ops/usage-data";
import { errorMessage } from "@/lib/log/safe";

const CHART_DAYS = 30;

export default async function OpsOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requireOperator("/ops");
  const params = await searchParams;
  const month = parseMonth(typeof params.month === "string" ? params.month : undefined) ?? currentMonth();
  const chartFrom = daysAgo(CHART_DAYS - 1);
  const demo = params.demo === "1";
  const source = demo ? createDemoUsageSource() : dbUsageSource;

  let data;
  try {
    const [monthly, tenants, daily, flags] = await Promise.all([
      source.getMonthlyTotals(),
      source.getTenantUsageForMonth(month),
      source.getDailyUsage({ fromDay: chartFrom }),
      source.getUsageFlags({ fromDay: daysAgo(6) }),
    ]);
    const labels = await source.getStudioLabels([
      ...tenants.map((t) => t.tenant_id ?? ""),
      ...flags.map((f) => f.tenant_id ?? ""),
    ]);
    data = { monthly, tenants, daily, flags, labels };
  } catch (error) {
    return <ErrorNotice message={errorMessage(error)} />;
  }

  const { monthly, tenants, daily, flags, labels } = data;
  const price = mindbodyPricePerCall();
  const totals = monthly.find((m) => m.month === month);
  const calls = totals?.calls ?? 0;
  const paidCalls = totals?.methoddata_calls ?? 0;
  const projected = projectMonthEnd(calls, month);
  const months = [...new Set([currentMonth(), ...monthly.map((m) => m.month)])].sort().reverse().slice(0, 6);
  const studioName = (tenantId: string | null) =>
    (tenantId && labels.get(tenantId)?.name) || "No studio";

  return (
    <>
      {demo ? <DemoBanner exitHref={`/ops${opsQuery({ month })}`} /> : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-brand-ink">Mindbody API usage</h1>
          <p className="mt-1 text-sm text-brand-muted">
            Every call the app makes to Mindbody, by studio and reason. Days and months are UTC.
          </p>
        </div>
        <MonthPicker months={months} selected={month} basePath="/ops" demo={demo} />
      </div>

      <section aria-label={`Totals for ${monthLabel(month)}`} className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label={`Calls in ${monthLabel(month)}`} value={formatCount(calls)} hint={`${totals?.studios ?? 0} studios`} />
        <StatTile
          label="Est. Mindbody cost"
          value={formatUsd(paidCalls * price)}
          hint={`${formatCount(paidCalls)} calls on Method Data's key × ${formatUsdPerCall(price)}`}
        />
        <StatTile
          label="Projected month end"
          value={projected === null ? "—" : formatCount(projected)}
          hint={projected === null ? "Past month" : `≈ ${formatUsd((projected * paidCalls) / Math.max(calls, 1) * price)}`}
        />
        <StatTile
          label="Errors / throttled"
          value={`${formatCount(totals?.error_calls ?? 0)} / ${formatCount(totals?.throttled_calls ?? 0)}`}
          hint={(totals?.untagged_calls ?? 0) > 0 ? `${formatCount(totals?.untagged_calls ?? 0)} untagged calls` : "No untagged calls"}
        />
      </section>

      <section className="rounded-md border border-brand-border bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-brand-ink">Flags, last 7 days</h2>
        <FlagList flags={flags} studioName={studioName} demo={demo} />
      </section>

      <section className="rounded-md border border-brand-border bg-white p-5">
        <DailyUsageChart
          days={dailyCallsByGroup(daily, chartFrom, CHART_DAYS)}
          caption="All studios, last 30 days, by reason"
        />
      </section>

      <section className="rounded-md border border-brand-border bg-white p-5">
        <h2 className="text-sm font-semibold text-brand-ink">Studios in {monthLabel(month)}</h2>
        {tenants.length === 0 ? (
          <p className="mt-2 text-sm text-brand-muted">No Mindbody calls recorded this month.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm tabular-nums">
              <thead className="text-xs text-brand-muted">
                <tr>
                  <th className="py-2 pr-4 font-medium">Studio</th>
                  <th className="py-2 pr-4 font-medium">Portal</th>
                  <th className="py-2 pr-4 font-medium">Site</th>
                  <th className="py-2 pr-4 text-right font-medium">Calls</th>
                  <th className="py-2 pr-4 text-right font-medium">Share</th>
                  <th className="py-2 pr-4 text-right font-medium">Est. cost</th>
                  <th className="py-2 pr-4 text-right font-medium">Errors</th>
                  <th className="py-2 font-medium">Top reason</th>
                </tr>
              </thead>
              <tbody>
                {tenants.map((t) => {
                  const label = t.tenant_id ? labels.get(t.tenant_id) : undefined;
                  return (
                    <tr key={t.tenant_id ?? "none"} className="border-t border-brand-border">
                      <td className="py-2 pr-4">
                        {t.tenant_id ? (
                          <Link href={`/ops/studios/${t.tenant_id}${opsQuery({ month, demo })}`} className="font-medium text-brand-link hover:underline">
                            {label?.name ?? "Studio"}
                          </Link>
                        ) : (
                          <span className="text-brand-muted">No studio</span>
                        )}
                      </td>
                      <td className="py-2 pr-4">{t.portal_id ?? label?.portalId ?? "—"}</td>
                      <td className="py-2 pr-4">{t.site_id ?? label?.siteId ?? "—"}</td>
                      <td className="py-2 pr-4 text-right font-medium">{formatCount(t.calls)}</td>
                      <td className="py-2 pr-4 text-right">{t.share_pct}%</td>
                      <td className="py-2 pr-4 text-right">{formatUsd(t.methoddata_calls * price)}</td>
                      <td className="py-2 pr-4 text-right">{formatCount(t.error_calls)}</td>
                      <td className="py-2 capitalize">{triggerLabel(t.top_trigger)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
