"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Printer } from "lucide-react";
import { API_BASE_URL } from "@/lib/config/api";
import { getAuthToken } from "@/lib/utils/auth";
import { AdminButton, AdminCard, AdminCardHeader, AdminDetails, AdminEmptyState, AdminLoadError, AdminLoading, AdminMeter, AdminPage, AdminPageHeader, AdminRefresh, AdminStat } from "@/components/admin/AdminUI";
import { formatCents as moneyExact, formatSalonDate, formatWholeCents as money, plural } from "@/lib/admin-format";

type Summary = {
  netCollectedCents: number; completedRevenueCents: number; bookedRevenueCents: number; depositsCents: number; checkoutPaymentsCents: number;
  noShowChargesCents: number; outstandingCents: number; totalBookings: number; completedAppointments: number;
  noShowAppointments: number; averageTicketCents: number; completionRate: number;
};
type Report = {
  from: string; to: string; revenueNote: string; summary: Summary;
  daily: { date: string; bookings: number; completed: number; netCollectedCents: number; completedRevenueCents: number }[];
  services: { serviceName: string; bookings: number; completed: number; netCollectedCents: number; completedRevenueCents: number; averageTicketCents: number }[];
};
type Period = "week" | "month" | "year" | "custom";

const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const rangeFor = (period: Exclude<Period, "custom">) => {
  const now = new Date();
  if (period === "week") { const from = new Date(now); from.setDate(now.getDate() - ((now.getDay() + 6) % 7)); const to = new Date(from); to.setDate(from.getDate() + 6); return { from: iso(from), to: iso(to) }; }
  if (period === "year") return { from: iso(new Date(now.getFullYear(), 0, 1)), to: iso(new Date(now.getFullYear(), 11, 31)) };
  return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: iso(new Date(now.getFullYear(), now.getMonth() + 1, 0)) };
};
const shortDate = (value: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(new Date(`${value}T12:00:00`));

export default function BookingReports() {
  const initial = useMemo(() => rangeFor("month"), []);
  const [period, setPeriod] = useState<Period>("month");
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const token = getAuthToken();
      const response = await fetch(`${API_BASE_URL}/api/admin/reports/bookings?from=${from}&to=${to}`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, cache: "no-store" });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || body.message || "The report could not be loaded.");
      setReport(body);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The report could not be loaded."); }
    finally { setLoading(false); }
  }, [from, to]);
  useEffect(() => { void load(); }, [load]);

  const changePeriod = (value: Period) => {
    setPeriod(value);
    if (value !== "custom") { const range = rangeFor(value); setFrom(range.from); setTo(range.to); }
  };
  const exportCsv = () => {
    if (!report) return;
    const rows: (string | number)[][] = [["AH Braiding analytics report", `${report.from} to ${report.to}`], [], ["METRIC", "VALUE"], ["Revenue collected", moneyExact(report.summary.netCollectedCents)], ["Value of completed appointments", moneyExact(report.summary.completedRevenueCents)], ["Booked revenue", moneyExact(report.summary.bookedRevenueCents)], ["Outstanding", moneyExact(report.summary.outstandingCents)], ["Completed appointments", report.summary.completedAppointments], ["Total bookings", report.summary.totalBookings], [], ["SERVICE", "BOOKINGS", "COMPLETED", "COLLECTED", "AVERAGE TICKET"], ...report.services.map(item => [item.serviceName, item.bookings, item.completed, moneyExact(item.netCollectedCents), moneyExact(item.averageTicketCents)])];
    const csv = rows.map(row => row.map(value => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `salon-analytics-${report.from}-to-${report.to}.csv`; anchor.click(); URL.revokeObjectURL(url);
  };

  const topServices = [...(report?.services ?? [])].sort((left, right) => right.bookings - left.bookings || right.completed - left.completed).slice(0, 5);
  const maxServiceBookings = Math.max(1, ...topServices.map(item => item.bookings));

  const summary = report?.summary;
  return <AdminPage>
    <AdminPageHeader className="print:hidden" title="Reports" description="Money, bookings and popular styles." actions={<>
      <select aria-label="Report period" value={period} onChange={event => changePeriod(event.target.value as Period)} className="admin-input !w-auto"><option value="week">This week</option><option value="month">This month</option><option value="year">This year</option><option value="custom">Custom dates</option></select>
      <AdminButton onClick={exportCsv} disabled={!report}><Download />Export</AdminButton>
      <AdminButton onClick={() => window.print()} disabled={!report}><Printer />Print</AdminButton>
    </>} />

    {period === "custom" && <div className="flex flex-wrap items-end gap-3 print:hidden"><label><span className="admin-label">From</span><input type="date" value={from} max={to} onChange={event => setFrom(event.target.value)} className="admin-input" /></label><label><span className="admin-label">To</span><input type="date" value={to} min={from} onChange={event => setTo(event.target.value)} className="admin-input" /></label><AdminRefresh loading={loading} onClick={() => void load()} /></div>}
    {error && <AdminLoadError onRetry={() => void load()}>{error}</AdminLoadError>}
    {loading && !report ? <AdminLoading label="Loading report…" /> : report && summary && <>
      <h1 className="admin-page-title hidden print:block">AH Braiding report</h1>
      <p className="admin-meta">{formatSalonDate(report.from)} to {formatSalonDate(report.to)}</p>
      <section aria-label="Key figures" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <AdminStat label="Money collected" value={money(summary.netCollectedCents)} note="Visits, deposits and no-show fees, minus refunds" />
        <AdminStat label="Still owed" value={money(summary.outstandingCents)} note="From approved appointments" />
        <AdminStat label="Bookings" value={summary.totalBookings.toLocaleString("en-US")} note="Not counting cancelled ones" />
        <AdminStat label="Completed" value={summary.completedAppointments.toLocaleString("en-US")} note={`${summary.completionRate}% of bookings`} />
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <AdminCard><AdminCardHeader title="Money collected by day" /><div className="admin-card-body"><RevenueChart key={`${report.from}-${report.to}`} values={report.daily} /></div></AdminCard>
        <AdminCard><AdminCardHeader title="Most booked styles" />{topServices.length ? <div className="admin-card-body space-y-4">{topServices.map(item => <AdminMeter key={item.serviceName} label={item.serviceName} percent={Math.round(item.bookings / maxServiceBookings * 100)} valueLabel={plural(item.bookings, "booking")} />)}</div> : <Empty />}</AdminCard>
      </section>

      <AdminCard><AdminCardHeader title="Services" />{report.services.length ? <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Service</th><th className="admin-num">Bookings</th><th className="admin-num">Completed</th><th className="admin-num">Collected</th></tr></thead><tbody>{report.services.map(item => <tr key={item.serviceName}><td className="font-medium">{item.serviceName}</td><td className="admin-num">{item.bookings}</td><td className="admin-num">{item.completed}</td><td className="admin-num">{moneyExact(item.netCollectedCents)}</td></tr>)}</tbody></table></div> : <Empty />}</AdminCard>

      <AdminCard><AdminCardHeader title="More figures" /><div className="admin-card-body"><AdminDetails className="sm:grid-cols-4" items={[["Value of completed visits", moneyExact(summary.completedRevenueCents)], ["Average per visit", moneyExact(summary.averageTicketCents)], ["Value of all bookings", moneyExact(summary.bookedRevenueCents)], ["No-shows", summary.noShowAppointments]]} /></div></AdminCard>

      <p className="admin-meta max-w-prose">Deposits you kept from cancelled appointments are included in money collected. Completed appointments count as paid in full. Money is shown on the appointment date, before card processing fees.</p>
    </>}
  </AdminPage>;
}

const Empty = () => <AdminEmptyState title="No bookings in this period" />;

function RevenueChart({ values }: { values: Report["daily"] }) {
  const populated = values.filter(item => item.netCollectedCents !== 0 || item.bookings !== 0);
  const data = populated.length > 1 ? populated : values.slice(0, Math.min(values.length, 7));
  const [activeIndex, setActiveIndex] = useState(Math.max(0, data.length - 1));
  // A narrower drawing on phones keeps its text readable.
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const measure = () => setNarrow(window.innerWidth < 640);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  const width = narrow ? 340 : 680, height = 250, left = narrow ? 44 : 58, right = width - 20, top = 15, bottom = 210;
  const max = Math.max(...data.map(item => item.netCollectedCents), 0) || 10000;
  const points = data.map((item, index) => ({ x: data.length === 1 ? (left + right) / 2 : left + index * (right - left) / (data.length - 1), y: bottom - Math.max(0, item.netCollectedCents) / max * (bottom - top), item }));
  const line = points.map(point => `${point.x},${point.y}`).join(" ");
  const area = points.length ? `${left},${bottom} ${line} ${right},${bottom}` : "";
  const labelStep = Math.ceil(points.length / (narrow ? 4 : 8));
  const active = points[activeIndex] ?? null;
  const select = (index: number) => setActiveIndex(Math.max(0, Math.min(points.length - 1, index)));
  return <div><svg viewBox={`0 0 ${width} ${height}`} className="h-[240px] w-full overflow-visible" role="img" aria-label="Money collected by day">{[0, .25, .5, .75, 1].map(fraction => { const y = bottom - (bottom - top) * fraction; return <g key={fraction}><line x1={left} y1={y} x2={right} y2={y} className="stroke-line" /><text x={left - 9} y={y + 4} textAnchor="end" fontSize="11" className="fill-soft">{money(Math.round(max * fraction))}</text></g>; })}{area && <polygon points={area} className="fill-strong" fillOpacity=".08" />}{line && <polyline points={line} fill="none" className="stroke-strong" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}{active && <line x1={active.x} y1={top} x2={active.x} y2={bottom} className="stroke-strong" strokeWidth="1" strokeDasharray="4 4" opacity=".55" />}{points.map((point, index) => <g key={point.item.date} role="button" tabIndex={0} aria-label={`${shortDate(point.item.date)}, ${moneyExact(point.item.netCollectedCents)} collected, ${point.item.bookings} bookings, ${point.item.completed} completed`} onMouseEnter={() => select(index)} onClick={() => select(index)} onFocus={() => select(index)} onKeyDown={event => { if (event.key === "ArrowRight") { event.preventDefault(); select(index + 1); } if (event.key === "ArrowLeft") { event.preventDefault(); select(index - 1); } }} className="cursor-pointer"><circle cx={point.x} cy={point.y} r="14" fill="transparent" /><circle cx={point.x} cy={point.y} r={index === activeIndex ? 5 : 3} className="fill-strong stroke-surface" strokeWidth="1.5" /></g>)}</svg><div className="flex justify-between pl-11 text-xs text-soft sm:pl-[58px]">{points.map((point, index) => <button type="button" key={point.item.date} onClick={() => select(index)} className={`${index === activeIndex ? "font-medium text-ink" : ""} ${index !== points.length - 1 && (index % labelStep !== 0 || points.length - 1 - index < labelStep) ? "hidden" : ""}`}>{shortDate(point.item.date)}</button>)}</div>{active && <p className="mt-3 rounded-md bg-subtle px-3 py-2 text-soft" aria-live="polite"><span className="font-medium text-ink">{shortDate(active.item.date)}: {moneyExact(active.item.netCollectedCents)}</span> from {plural(active.item.bookings, "booking")}, {active.item.completed} completed</p>}</div>;
}
