"use client";

/* The phone layout of Appointments. What each button does lives in AppointmentManagement. */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react";
import { AdminButton, AdminCard, AdminEmptyState, AdminIconButton } from "@/components/admin/AdminUI";
import { formatSalonTime, type Tone } from "@/lib/admin-format";
import { cn } from "@/lib/utils";
import type { Appointment } from "./AppointmentManagement";
import { RowNote } from "./AppointmentNote";
import type { CalendarRange } from "./CalendarView";

/* Days are written as "2026-12-31", the way salon times start, so no time zone can shift them. */
const DAY = 86_400_000;
const parseDay = (day: string) => new Date(`${day}T00:00:00Z`);
const addDays = (day: string, count: number) => new Date(parseDay(day).getTime() + count * DAY).toISOString().slice(0, 10);
const showDay = (day: string, options: Intl.DateTimeFormatOptions) => parseDay(day).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
export const dayOf = (appointment: Appointment) => appointment.appointmentDateTime.slice(0, 10);

/** "Tomorrow, Wed, Dec 30". The year is added for days far from today. */
export const dayLabel = (day: string, today: string) => {
    const away = Math.round((parseDay(day).getTime() - parseDay(today).getTime()) / DAY);
    const near = { "-1": "Yesterday, ", "0": "Today, ", "1": "Tomorrow, " }[String(away)] ?? "";
    return near + showDay(day, { weekday: "short", month: "short", day: "numeric", ...(Math.abs(away) > 180 ? { year: "numeric" } : {}) });
};

export const StatusLines = ({ statuses }: { statuses: { label: string; tone: Tone }[] }) => <>{statuses.map(({ label, tone }) => <span key={label} className={cn("admin-status", tone !== "neutral" && `admin-status-${tone}`)}>{label}</span>)}</>;

export function PhoneAppointmentCard({ appointment, service, statuses, showNote, day, action, employee, onOpen }: {
    appointment: Appointment;
    service: string;
    statuses: { label: string; tone: Tone }[];
    showNote: boolean;
    /** Written on the card when the list is not grouped by day. */
    day?: string;
    action?: ReactNode;
    /** Who does it, with the way to change them. */
    employee?: ReactNode;
    onOpen: () => void;
}) {
    const note = appointment.notes?.trim(), salonNote = appointment.adminNotes?.trim();
    return <article className="admin-card admin-tap-card">
        <button type="button" onClick={onOpen} className="admin-tap-card-open">
            <span className="flex items-baseline justify-between gap-3 text-base font-semibold"><span className="min-w-0 truncate">{appointment.customer.firstName} {appointment.customer.lastName}</span><span className="shrink-0 tabular-nums">{formatSalonTime(appointment.appointmentDateTime)}</span></span>
            {day && <span className="block font-medium">{day}</span>}
            <span className="block truncate text-soft">{[service, appointment.selectedSize, appointment.selectedLength].filter(Boolean).join(" · ")}</span>
        </button>
        {employee}
        {showNote && (note || salonNote) && <RowNote appointment={appointment} note={(note || salonNote)!} salon={!note} />}
        {(statuses.length > 0 || action) && <div className="mt-1.5 flex items-center justify-between gap-3"><div className="min-w-0"><StatusLines statuses={statuses} /></div>{action && <div className="relative shrink-0">{action}</div>}</div>}
    </article>;
}

/** The appointments of each day together. Expects them in date order. */
export const groupByDay = (appointments: Appointment[]) => {
    const days: [string, Appointment[]][] = [];
    appointments.forEach(item => {
        const last = days[days.length - 1];
        if (last?.[0] === dayOf(item)) last[1].push(item);
        else days.push([dayOf(item), [item]]);
    });
    return days;
};

/** Cards under a heading for each day. */
export function PhoneDayGroups({ appointments, today, renderCard }: { appointments: Appointment[]; today: string; renderCard: (appointment: Appointment) => ReactNode }) {
    return <>{groupByDay(appointments).map(([day, items]) => <section key={day} className="mt-4 first:mt-0"><h2 className="admin-subtitle mb-2">{dayLabel(day, today)}</h2><div className="space-y-2">{items.map(renderCard)}</div></section>)}</>;
}

const localDate = (day: string) => { const [year, month, date] = day.split("-").map(Number); return new Date(year, month - 1, date); };

/** One week, or the whole month, with the chosen day's appointments under it. */
export function PhoneCalendar({ appointments, today, busy, onRangeChange, renderCard }: {
    appointments: Appointment[];
    today: string;
    busy: boolean;
    onRangeChange: (range: CalendarRange) => void | Promise<void>;
    renderCard: (appointment: Appointment) => ReactNode;
}) {
    const [day, setDay] = useState(today);
    const [monthOpen, setMonthOpen] = useState(false);
    const month = day.slice(0, 7);
    // Whole weeks around the month, so a week that crosses into the next month is complete.
    const days = useMemo(() => {
        const first = `${month}-01`;
        const start = addDays(first, -parseDay(first).getUTCDay());
        const length = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();
        const weeks = Math.ceil((parseDay(first).getUTCDay() + length) / 7);
        return Array.from({ length: weeks * 7 }, (_, index) => addDays(start, index));
    }, [month]);
    useEffect(() => { void onRangeChange({ start: localDate(days[0]), end: localDate(addDays(days[days.length - 1], 1)) }); }, [days, onRangeChange]);

    const counts = useMemo(() => {
        const map = new Map<string, number>();
        appointments.forEach(item => map.set(dayOf(item), (map.get(dayOf(item)) ?? 0) + 1));
        return map;
    }, [appointments]);
    const items = appointments.filter(item => dayOf(item) === day).sort((a, b) => a.appointmentDateTime.localeCompare(b.appointmentDateTime));
    const weekStart = Math.floor(days.indexOf(day) / 7) * 7;
    const shown = monthOpen ? days : days.slice(weekStart, weekStart + 7);
    const move = (direction: -1 | 1) => setDay(monthOpen
        ? new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 1 + direction, 1)).toISOString().slice(0, 10)
        : addDays(day, direction * 7));
    const period = monthOpen ? "month" : "week";

    return <section aria-label="Appointment calendar" aria-busy={busy}>
        <div className="flex items-center gap-1">
            <AdminIconButton label={`Previous ${period}`} ghost onClick={() => move(-1)} className="-ml-2"><ChevronLeft /></AdminIconButton>
            <AdminButton variant="ghost" aria-expanded={monthOpen} title={monthOpen ? "Show one week" : "Show the whole month"} onClick={() => setMonthOpen(!monthOpen)} className="min-w-0 flex-1 px-1 text-ink min-[22.5rem]:text-base">{showDay(day, { month: "long", year: "numeric" })}{monthOpen ? <ChevronUp /> : <ChevronDown />}</AdminButton>
            <AdminIconButton label={`Next ${period}`} ghost onClick={() => move(1)}><ChevronRight /></AdminIconButton>
            <AdminButton onClick={() => setDay(today)}>Today</AdminButton>
        </div>
        <div className="admin-day-grid" aria-hidden="true">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(name => <span key={name} className="admin-meta pt-1 text-center">{name}</span>)}</div>
        <div className="admin-day-grid">{shown.map(date => {
            const count = counts.get(date) ?? 0;
            return <button key={date} type="button" aria-pressed={date === day} aria-current={date === today ? "date" : undefined} data-outside={(monthOpen && !date.startsWith(month)) || undefined}
                aria-label={`${showDay(date, { weekday: "long", month: "long", day: "numeric" })}${count ? `, ${count} ${count === 1 ? "appointment" : "appointments"}` : ""}`}
                onClick={() => setDay(date)} className="admin-day">{Number(date.slice(8))}<i aria-hidden="true" className={cn(!count && "invisible")} /></button>;
        })}</div>
        <h2 className="admin-subtitle mb-2 mt-4">{dayLabel(day, today)}</h2>
        <div className={cn("space-y-2 transition-opacity", busy && "opacity-60")}>{items.length ? items.map(renderCard) : <AdminCard><AdminEmptyState title={busy ? "Loading…" : "No appointments on this day"} /></AdminCard>}</div>
        <p className="admin-meta mt-3 text-center">San Antonio (Central) time</p>
    </section>;
}
