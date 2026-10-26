import { requireOperator } from "@/lib/auth/operator";
import { DailyUsageChart, formatCount } from "@/components/ops/usage-chart";
import { StudiosTable } from "@/components/ops/studios-table";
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
  monthChartDays,
  nextMonth,
  parseMonth,
  projectMonthEnd,
} from "@/lib/ops/usage-data";
import { errorMessage } from "@/lib/log/safe";

export default async function OpsOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requireOperator("/ops");
  const params = await searchParams;
  const month = parseMonth(typeof params.month === "string" ? params.month : undefined) ?? currentMonth();
  const demo = params.demo === "1";
  const source = demo ? createDemoUsageSource() : dbUsageSource;

  let data;
  try {
    const [monthly, tenants, daily, flags] = await Promise.all([
      source.getMonthlyTotals(),
      source.getTenantUsageForMonth(month),
      source.getDailyUsage({ fromDay: month, toDay: nextMonth(month) }),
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
          days={dailyCallsByGroup(daily, month, monthChartDays(month))}
          caption={`All studios, ${monthLabel(month)}, by day and reason`}
        />
      </section>

      <section className="rounded-md border border-brand-border bg-white p-5">
        <h2 className="text-sm font-semibold text-brand-ink">Studios in {monthLabel(month)}</h2>
        {tenants.length === 0 ? (
          <p className="mt-2 text-sm text-brand-muted">No Mindbody calls recorded this month.</p>
        ) : (
          <StudiosTable
            rows={tenants.map((t) => {
              const label = t.tenant_id ? labels.get(t.tenant_id) : undefined;
              return {
                key: t.tenant_id ?? "none",
                href: t.tenant_id ? `/ops/studios/${t.tenant_id}${opsQuery({ month, demo })}` : null,
                name: t.tenant_id ? (label?.name ?? "Studio") : "No studio",
                portal: String(t.portal_id ?? label?.portalId ?? "—"),
                site: String(t.site_id ?? label?.siteId ?? "—"),
                calls: t.calls,
                share: `${t.share_pct}%`,
                cost: formatUsd(t.methoddata_calls * price),
                errors: t.error_calls,
                topReason: triggerLabel(t.top_trigger),
              };
            })}
          />
        )}
      </section>
    </>
  );
}
