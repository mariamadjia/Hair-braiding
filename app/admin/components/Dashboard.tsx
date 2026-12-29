"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { CategorySummary } from "@/lib/booking-types";
import { capturedDeposit, depositsCapturedBetween } from "@/lib/dashboard-numbers";
import { dashboardMemory, keepEarlyDashboard, rememberDashboard, takeEarlyDashboard, type DashboardData } from "../dashboard-memory";
import { parseServerTime } from "@/lib/server-time";
import { formatWholeCents, plural, statusLabel, updatedAt } from "@/lib/admin-format";
import { AdminButton, AdminCard, AdminCardHeader, AdminEmptyState, AdminLoadError, AdminLoading, AdminMeter, AdminPage, AdminPageHeader, AdminRefresh, AdminStat, StatusBadge } from "@/components/admin/AdminUI";

type Appointment = {
    id: number;
    customer?: { id?: number; firstName?: string; lastName?: string };
    service?: { name?: string };
    styleName?: string;
    selectedService?: string;
    appointmentDateTime: string;
    status: string;
    createdAt?: string;
    updatedAt?: string;
    cancelledByCustomer?: boolean;
    lastSelfServiceChangeAt?: string;
    rescheduledFromDateTime?: string;
    depositAmount?: number;
    amountCaptured?: number;
    paymentStatus?: string;
    paymentCapturedAt?: string;
};

type DashboardProps = {
    token: string;
    categorySummaries: CategorySummary[];
    servicesLoading?: boolean;
    onNavigate: (section: string) => void;
};

const SALON_TIME_ZONE = "America/Chicago";
const salonDateParts = (date = new Date()) => {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: SALON_TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(date);
    const value = (type: "year" | "month" | "day") => Number(parts.find((part) => part.type === type)?.value);
    return { year: value("year"), month: value("month"), day: value("day") };
};
const localDateTime = (date: Date) => {
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};
const parseSalonDateTime = (value: string) => new Date(`${value.replace(/Z$/, "")}Z`);
const salonDayKey = (value: string) => value.slice(0, 10);
const dateKey = ({ year, month, day }: ReturnType<typeof salonDateParts>) =>
    `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
const createdDayKey = (value?: string) => {
    if (!value) return "";
    const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/.test(value);
    const instant = new Date(hasTimezone ? value : `${value}Z`);
    return Number.isNaN(instant.getTime()) ? "" : dateKey(salonDateParts(instant));
};
const customerName = (appointment: Appointment) =>
    [appointment.customer?.firstName, appointment.customer?.lastName].filter(Boolean).join(" ") || "Customer";
const serviceName = (appointment: Appointment) =>
    appointment.styleName || appointment.selectedService || appointment.service?.name || "Service not specified";
const percentChange = (current: number, previous: number) =>
    previous === 0 ? (current > 0 ? 100 : 0) : Math.round(((current - previous) / previous) * 100);

/** Appointments around this month, and the newest requests. */
async function fetchDashboard(): Promise<DashboardData<Appointment>> {
    const today = salonDateParts();
    const anchor = new Date(today.year, today.month - 1, today.day);
    const rangeStart = new Date(anchor.getFullYear(), anchor.getMonth() - 1, 1);
    const rangeEnd = new Date(anchor.getFullYear(), anchor.getMonth() + 2, 1);
    const params = new URLSearchParams({
        dateRange: "true",
        startDate: localDateTime(rangeStart),
        endDate: localDateTime(rangeEnd),
        size: "200",
    });
    const recentParams = new URLSearchParams({
        page: "0",
        size: "200",
        sortBy: "createdAt",
        sortDir: "desc",
    });
    const [scheduleResponse, recentResponse] = await Promise.all([
        fetch(`/api/appointments?${params}`, { cache: "no-store" }),
        fetch(`/api/appointments?${recentParams}`, { cache: "no-store" }),
    ]);
    const [scheduleBody, recentBody] = await Promise.all([
        scheduleResponse.json().catch(() => null),
        recentResponse.json().catch(() => null),
    ]);
    if (!scheduleResponse.ok) throw new Error(scheduleBody?.error || "Today’s schedule could not be loaded.");
    if (!recentResponse.ok) throw new Error(recentBody?.error || "Recent appointments could not be loaded.");
    return {
        appointments: Array.isArray(scheduleBody) ? scheduleBody : scheduleBody?.content ?? [],
        recentRequests: Array.isArray(recentBody) ? recentBody : recentBody?.content ?? [],
        at: new Date(),
    };
}

/** Asks for the numbers while the sign-in is still being checked, so the two do not wait for each other. */
export const startDashboardEarly = () => keepEarlyDashboard(fetchDashboard());

export function Dashboard({ token, categorySummaries, servicesLoading = false, onNavigate }: DashboardProps) {
    const [appointments, setAppointments] = useState<Appointment[]>(() => (dashboardMemory()?.appointments ?? []) as Appointment[]);
    const [recentRequests, setRecentRequests] = useState<Appointment[]>(() => (dashboardMemory()?.recentRequests ?? []) as Appointment[]);
    const [loading, setLoading] = useState(() => !dashboardMemory());
    const [error, setError] = useState("");
    const [lastUpdated, setLastUpdated] = useState<Date | null>(() => dashboardMemory()?.at ?? null);

    const loadDashboard = useCallback(async (quiet = false) => {
        if (!quiet) setLoading(true);
        if (!quiet) setError("");
        try {
            const early = takeEarlyDashboard<Appointment>();
            // An early request can fail only because the sign-in was not ready yet, so ask again.
            const next = await (early ? early.catch(fetchDashboard) : fetchDashboard());
            rememberDashboard(next);
            setAppointments(next.appointments);
            setRecentRequests(next.recentRequests);
            setLastUpdated(next.at);
        } catch (err) {
            if (!quiet) setError(err instanceof Error ? err.message : "The dashboard could not be loaded.");
        } finally {
            if (!quiet) setLoading(false);
        }
    }, [token]);

    useEffect(() => {
        void loadDashboard(Boolean(dashboardMemory()));
        const refresh = () => { if (document.visibilityState === "visible") void loadDashboard(true); };
        const timer = window.setInterval(refresh, 15_000);
        window.addEventListener("focus", refresh);
        document.addEventListener("visibilitychange", refresh);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener("focus", refresh);
            document.removeEventListener("visibilitychange", refresh);
        };
    }, [loadDashboard]);

    const dashboard = useMemo(() => {
        const now = new Date();
        const salonToday = salonDateParts(now);
        const todayKey = dateKey(salonToday);
        const calendarAnchor = new Date(salonToday.year, salonToday.month - 1, salonToday.day);
        const yesterday = new Date(calendarAnchor); yesterday.setDate(yesterday.getDate() - 1);
        const weekStart = new Date(calendarAnchor); weekStart.setDate(weekStart.getDate() - 6);
        const previousWeekStart = new Date(weekStart); previousWeekStart.setDate(previousWeekStart.getDate() - 7);
        const previousWeekEnd = new Date(weekStart); previousWeekEnd.setDate(previousWeekEnd.getDate() - 1);
        const monthStart = new Date(calendarAnchor.getFullYear(), calendarAnchor.getMonth(), 1);
        const nextMonthStart = new Date(calendarAnchor.getFullYear(), calendarAnchor.getMonth() + 1, 1);
        const previousMonthStart = new Date(calendarAnchor.getFullYear(), calendarAnchor.getMonth() - 1, 1);
        const yesterdayKey = localDateTime(yesterday).slice(0, 10);
        const weekStartKey = localDateTime(weekStart).slice(0, 10);
        const previousWeekStartKey = localDateTime(previousWeekStart).slice(0, 10);
        const previousWeekEndKey = localDateTime(previousWeekEnd).slice(0, 10);
        const nextMonthStartKey = localDateTime(nextMonthStart).slice(0, 10);
        const monthStartKey = localDateTime(monthStart).slice(0, 10);
        const previousMonthStartKey = localDateTime(previousMonthStart).slice(0, 10);

        const scheduleStatuses = ["PENDING", "APPROVED", "COMPLETED"];
        const todaySchedule = appointments
            .filter((item) => salonDayKey(item.appointmentDateTime) === todayKey && scheduleStatuses.includes(item.status))
            .sort((a, b) => a.appointmentDateTime.localeCompare(b.appointmentDateTime));
        const todayBookings = recentRequests.filter((item) => createdDayKey(item.createdAt) === todayKey).length;
        const yesterdayBookings = recentRequests.filter((item) => createdDayKey(item.createdAt) === yesterdayKey).length;
        // Both lists together also cover deposits taken now for appointments further ahead.
        const knownBookings = [...appointments, ...recentRequests];
        const weekRevenue = depositsCapturedBetween(knownBookings, weekStartKey, todayKey);
        const previousWeekRevenue = depositsCapturedBetween(knownBookings, previousWeekStartKey, previousWeekEndKey);
        const monthAppointments = appointments.filter((item) => {
            const key = salonDayKey(item.appointmentDateTime);
            return key >= monthStartKey && key < nextMonthStartKey;
        });
        const previousMonthAppointments = appointments.filter((item) => {
            const key = salonDayKey(item.appointmentDateTime);
            return key >= previousMonthStartKey && key < monthStartKey;
        });
        const uniqueCustomers = (items: Appointment[]) =>
            new Set(items.map((item) => item.customer?.id ?? customerName(item))).size;

        const statusRaw = {
            confirmed: appointments.filter((item) => item.status === "APPROVED").length,
            pending: appointments.filter((item) => item.status === "PENDING").length,
            completed: appointments.filter((item) => item.status === "COMPLETED").length,
            cancelled: appointments.filter((item) => item.status === "CANCELLED" || item.status === "DENIED").length,
        };
        const statusTotal = Object.values(statusRaw).reduce((sum, count) => sum + count, 0);
        const statusPercent = (count: number) => statusTotal ? Math.round((count / statusTotal) * 100) : 0;

        const popularCounts = new Map<string, { bookings: number; capturedDeposits: number }>();
        monthAppointments.forEach((item) => {
            const name = serviceName(item);
            const current = popularCounts.get(name) ?? { bookings: 0, capturedDeposits: 0 };
            current.bookings += 1;
            current.capturedDeposits += capturedDeposit(item);
            popularCounts.set(name, current);
        });

        return {
            now,
            todaySchedule,
            stats: {
                todayBookings,
                weekRevenue,
                monthCustomers: uniqueCustomers(monthAppointments),
                totalServices: categorySummaries.reduce((sum, item) => sum + (item.styleCount ?? 0), 0),
                trends: {
                    bookings: percentChange(todayBookings, yesterdayBookings),
                    revenue: percentChange(weekRevenue, previousWeekRevenue),
                    customers: percentChange(uniqueCustomers(monthAppointments), uniqueCustomers(previousMonthAppointments)),
                },
            },
            bookingStatus: {
                confirmed: statusPercent(statusRaw.confirmed),
                pending: statusPercent(statusRaw.pending),
                completed: statusPercent(statusRaw.completed),
                cancelled: statusPercent(statusRaw.cancelled),
            },
            popularServices: Array.from(popularCounts.entries())
                .map(([name, values]) => ({ name, ...values }))
                .sort((a, b) => b.bookings - a.bookings)
                .slice(0, 5),
            recentActivity: [...recentRequests]
                .filter((item) => item.updatedAt || item.createdAt)
                .sort((a, b) => new Date(b.updatedAt || b.createdAt!).getTime() - new Date(a.updatedAt || a.createdAt!).getTime())
                .slice(0, 5),
        };
    }, [appointments, categorySummaries, recentRequests]);

    const statusRows = [
        ["APPROVED", dashboard.bookingStatus.confirmed, "bg-success"],
        ["PENDING", dashboard.bookingStatus.pending, "bg-warning"],
        ["COMPLETED", dashboard.bookingStatus.completed, "bg-info"],
        ["CANCELLED", dashboard.bookingStatus.cancelled, "bg-line-strong"],
    ] as const;
    const { stats } = dashboard;
    const deposits = (amount: number) => formatWholeCents(Math.round(amount * 100));

    return (
        <AdminPage aria-label="Dashboard" aria-busy={loading}>
            <AdminPageHeader title="Dashboard" description="What is happening at the salon today." meta={updatedAt(lastUpdated)} actions={<AdminRefresh loading={loading} onClick={() => void loadDashboard()} />} />
            {error && <AdminLoadError onRetry={() => void loadDashboard()}>{error}</AdminLoadError>}

            {/* Until the first load works there is nothing true to show, so no zeros. */}
            {(!error || lastUpdated) && <>
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" aria-label="Key figures">
                <AdminStat label="New requests today" value={loading ? "—" : stats.todayBookings} trend={loading ? undefined : stats.trends.bookings} trendLabel="from yesterday" onClick={() => onNavigate("bookings")} />
                <AdminStat label="Deposits paid, last 7 days" value={loading ? "—" : deposits(stats.weekRevenue)} trend={loading ? undefined : stats.trends.revenue} trendLabel="from the week before" onClick={() => onNavigate("pricing")} />
                <AdminStat label="Customers this month" value={loading ? "—" : stats.monthCustomers} trend={loading ? undefined : stats.trends.customers} trendLabel="from last month" onClick={() => onNavigate("customers")} />
                <AdminStat label="Services offered" value={servicesLoading && !stats.totalServices ? "—" : stats.totalServices} onClick={() => onNavigate("categories")} />
            </section>

            <div className="grid gap-5 lg:grid-cols-3">
                <AdminCard className="lg:col-span-2" aria-labelledby="schedule-heading">
                    <AdminCardHeader id="schedule-heading" title="Today’s schedule" description={loading ? undefined : plural(dashboard.todaySchedule.length, "appointment")} actions={<><AdminButton size="sm" onClick={() => onNavigate("availability")}>Availability</AdminButton><AdminButton size="sm" onClick={() => onNavigate("bookings")}>All appointments</AdminButton></>} />
                    {loading ? <AdminLoading label="Loading schedule…" />
                        : dashboard.todaySchedule.length === 0 ? <AdminEmptyState title="Nothing scheduled today" description="Appointments for today will appear here." />
                        : <ul className="divide-y divide-line">{dashboard.todaySchedule.map((appointment) => (
                            <li key={appointment.id}>
                                <button type="button" onClick={() => onNavigate("bookings")} className="flex w-full items-center gap-4 px-4 py-3 text-left hover:bg-subtle sm:px-5">
                                    <span className="w-16 shrink-0 font-medium tabular-nums">{parseSalonDateTime(appointment.appointmentDateTime).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" })}</span>
                                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{customerName(appointment)}</span><span className="block truncate text-soft">{serviceName(appointment)}</span></span>
                                    <StatusBadge status={appointment.status} />
                                </button>
                            </li>
                        ))}</ul>}
                </AdminCard>

                <AdminCard aria-labelledby="status-heading">
                    <AdminCardHeader id="status-heading" title="Appointments by status" description="Last month to next month" />
                    <div className="admin-card-body space-y-4">
                        {!loading && appointments.length === 0 ? <p className="text-soft">There are no appointments in this period.</p>
                            : statusRows.map(([status, percent, color]) => <AdminMeter key={status} label={status === "CANCELLED" ? "Cancelled or denied" : statusLabel(status)} percent={percent} color={color} />)}
                    </div>
                </AdminCard>
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
                <AdminCard>
                    <AdminCardHeader title="Popular services" description="Most requested this month" />
                    {loading ? <AdminLoading label="Loading services…" /> : dashboard.popularServices.length === 0 ? <AdminEmptyState title="No requests this month" description="The most requested services will appear here." />
                        : <ol className="divide-y divide-line">{dashboard.popularServices.map((service, index) => (
                            <li key={service.name} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                                <span className="w-4 shrink-0 text-faint tabular-nums">{index + 1}</span>
                                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{service.name}</span><span className="block text-soft">{plural(service.bookings, "appointment")}</span></span>
                                <span className="text-right"><span className="block font-medium tabular-nums">{deposits(service.capturedDeposits)}</span><span className="admin-meta block">deposits</span></span>
                            </li>
                        ))}</ol>}
                </AdminCard>

                <AdminCard>
                    <AdminCardHeader title="Recent requests" description="Latest appointment requests" />
                    {loading ? <AdminLoading label="Loading requests…" /> : dashboard.recentActivity.length === 0 ? <AdminEmptyState title="No recent requests" description="New appointment requests will appear here." />
                        : <ul className="divide-y divide-line">{dashboard.recentActivity.map((appointment) => (
                            <li key={appointment.id}>
                                <button type="button" onClick={() => onNavigate("bookings")} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-subtle sm:px-5">
                                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{customerName(appointment)}</span><span className="block truncate text-soft">{serviceName(appointment)}</span></span>
                                    <span className="admin-meta shrink-0">{(parseServerTime(appointment.createdAt) ?? new Date()).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: SALON_TIME_ZONE })}</span>
                                </button>
                            </li>
                        ))}</ul>}
                </AdminCard>
            </div>
            </>}
        </AdminPage>
    );
}
