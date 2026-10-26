import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOperator } from "@/lib/auth/operator";
import { DailyUsageChart, formatCount } from "@/components/ops/usage-chart";
import {
  DemoBanner,
  ErrorNotice,
  FlagList,
  formatUsd,
  monthLabel,
  MonthPicker,
  opsQuery,
  StatTile,
} from "@/components/ops/ops-ui";
import { createDemoUsageSource } from "@/lib/ops/demo-data";
import {
  callsByPurpose,
  currentMonth,
  dailyCallsByGroup,
  daysAgo,
  dbUsageSource,
  mindbodyPricePerCall,
  parseMonth,
} from "@/lib/ops/usage-data";
import { errorMessage } from "@/lib/log/safe";

const CHART_DAYS = 30;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function nextMonth(month: string): string {
  const date = new Date(`${month}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 10);
}

export default async function OpsStudioPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { tenantId } = await params;
  if (!UUID.test(tenantId)) notFound();
  await requireOperator(`/ops/studios/${tenantId}`);
  const query = await searchParams;
  const month = parseMonth(typeof query.month === "string" ? query.month : undefined) ?? currentMonth();
  const chartFrom = daysAgo(CHART_DAYS - 1);
  const demo = query.demo === "1";
  const source = demo ? createDemoUsageSource() : dbUsageSource;

  let data;
  try {
    const [labels, monthly, monthRows, chartRows, flags, runs, tenantMonth] = await Promise.all([
      source.getStudioLabels([tenantId]),
      source.getMonthlyTotals(),
      source.getDailyUsage({ fromDay: month, toDay: nextMonth(month), tenantId }),
      source.getDailyUsage({ fromDay: chartFrom, tenantId }),
      source.getUsageFlags({ fromDay: daysAgo(29), tenantId }),
      source.getRecentSyncRunUsage(tenantId),
      source.getTenantUsageForMonth(month),
    ]);
    data = { labels, monthly, monthRows, chartRows, flags, runs, tenantMonth };
  } catch (error) {
    return <ErrorNotice message={errorMessage(error)} />;
  }

  const { labels, monthly, monthRows, chartRows, flags, runs, tenantMonth } = data;
  const label = labels.get(tenantId);
  const usage = tenantMonth.find((t) => t.tenant_id === tenantId);
  const price = mindbodyPricePerCall();
  const purposes = callsByPurpose(monthRows);
  const months = [...new Set([currentMonth(), ...monthly.map((m) => m.month)])].sort().reverse().slice(0, 6);

  return (
    <>
      {demo ? <DemoBanner exitHref={`/ops${opsQuery({ month })}`} /> : null}
      <div>
        <Link href={`/ops${opsQuery({ month, demo })}`} className="text-sm text-brand-link hover:underline">
          ← All studios
        </Link>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-brand-ink">{label?.name ?? "Studio"}</h1>
            <p className="mt-1 text-sm text-brand-muted">
              Portal {label?.portalId ?? "—"} · Mindbody site {label?.siteId ?? "not connected"}
            </p>
          </div>
          <MonthPicker months={months} selected={month} basePath={`/ops/studios/${tenantId}`} demo={demo} />
        </div>
      </div>

      <section aria-label={`Totals for ${monthLabel(month)}`} className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label={`Calls in ${monthLabel(month)}`} value={formatCount(usage?.calls ?? 0)} hint={`${usage?.share_pct ?? 0}% of all studios`} />
        <StatTile
          label="Est. Mindbody cost"
          value={formatUsd((usage?.methoddata_calls ?? 0) * price)}
          hint={`${formatCount(usage?.methoddata_calls ?? 0)} calls on Method Data's key`}
        />
        <StatTile label="Errors" value={formatCount(usage?.error_calls ?? 0)} />
        <StatTile label="Throttled (429)" value={formatCount(usage?.throttled_calls ?? 0)} />
      </section>

      <section className="rounded-md border border-brand-border bg-white p-5">
        <DailyUsageChart days={dailyCallsByGroup(chartRows, chartFrom, CHART_DAYS)} caption="Last 30 days, by reason" />
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-md border border-brand-border bg-white p-5">
          <h2 className="text-sm font-semibold text-brand-ink">What the calls did ({monthLabel(month)})</h2>
          {purposes.length === 0 ? (
            <p className="mt-2 text-sm text-brand-muted">No calls this month.</p>
          ) : (
            <table className="mt-3 w-full text-left text-sm tabular-nums">
              <thead className="text-xs text-brand-muted">
                <tr>
                  <th className="py-1 pr-4 font-medium">Purpose</th>
                  <th className="py-1 pr-4 text-right font-medium">Calls</th>
                  <th className="py-1 text-right font-medium">Errors</th>
                </tr>
              </thead>
              <tbody>
                {purposes.map((p) => (
                  <tr key={p.purpose} className="border-t border-brand-border">
                    <td className="py-1 pr-4">{p.purpose.replace(/_/g, " ")}</td>
                    <td className="py-1 pr-4 text-right">{formatCount(p.calls)}</td>
                    <td className="py-1 text-right">{formatCount(p.errors)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="rounded-md border border-brand-border bg-white p-5">
          <h2 className="text-sm font-semibold text-brand-ink">Flags, last 30 days</h2>
          <div className="mt-2">
            <FlagList flags={flags} studioName={() => label?.name ?? "Studio"} demo={demo} />
          </div>
        </section>
      </div>

      <section className="rounded-md border border-brand-border bg-white p-5">
        <h2 className="text-sm font-semibold text-brand-ink">Recent sync runs</h2>
        {runs.length === 0 ? (
          <p className="mt-2 text-sm text-brand-muted">No sync runs yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm tabular-nums">
              <thead className="text-xs text-brand-muted">
                <tr>
                  <th className="py-1 pr-4 font-medium">Started (UTC)</th>
                  <th className="py-1 pr-4 font-medium">Source</th>
                  <th className="py-1 pr-4 font-medium">Entity</th>
                  <th className="py-1 pr-4 font-medium">Status</th>
                  <th className="py-1 pr-4 text-right font-medium">Records</th>
                  <th className="py-1 text-right font-medium">Mindbody calls</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((run) => (
                  <tr key={run.id} className="border-t border-brand-border">
                    <td className="py-1 pr-4">{run.startedAt.slice(0, 16).replace("T", " ")}</td>
                    <td className="py-1 pr-4">{run.triggerSource}</td>
                    <td className="py-1 pr-4">{run.entityType ?? "—"}</td>
                    <td className="py-1 pr-4">{run.status}</td>
                    <td className="py-1 pr-4 text-right">{formatCount(run.recordsProcessed)}</td>
                    <td className="py-1 text-right font-medium">{formatCount(run.calls)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
