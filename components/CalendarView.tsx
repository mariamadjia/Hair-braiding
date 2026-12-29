"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { AdminButton, AdminCard, AdminEmptyState, AdminIconButton, AdminSegmented } from "@/components/admin/AdminUI";
import { statusLabel, statusTone } from "@/lib/admin-format";
import { appointmentStatus } from "@/lib/appointment-status";
import { cn } from "@/lib/utils";
import type { Appointment } from "./AppointmentManagement";

export type CalendarRange = { start: Date; end: Date };

type Props = {
    appointments: Appointment[];
    onAppointmentClick: (appointment: Appointment) => void;
    onRangeChange: (range: CalendarRange) => void | Promise<void>;
    view?: "month" | "week" | "day";
};

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
const sameDay = (left: Date, right: Date) => left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth() && left.getDate() === right.getDate();

export default function CalendarView({ appointments, onAppointmentClick, onRangeChange, view = "month" }: Props) {
    const [currentDate, setCurrentDate] = useState(startOfDay(new Date()));
    const [selectedView, setSelectedView] = useState<"month" | "week" | "day">(view);
    const [expandedDay, setExpandedDay] = useState<string | null>(null);

    useEffect(() => {
        if (window.matchMedia("(max-width: 639px)").matches) setSelectedView("day");
    }, []);

    const visibleRange = useMemo<CalendarRange>(() => {
        if (selectedView === "month") {
            return { start: new Date(currentDate.getFullYear(), currentDate.getMonth(), 1), end: new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1) };
        }
        if (selectedView === "week") {
            const start = addDays(currentDate, -currentDate.getDay());
            return { start, end: addDays(start, 7) };
        }
        return { start: startOfDay(currentDate), end: addDays(currentDate, 1) };
    }, [currentDate, selectedView]);

    useEffect(() => { void onRangeChange(visibleRange); }, [onRangeChange, visibleRange]);

    const grouped = useMemo(() => {
        const map = new Map<string, Appointment[]>();
        appointments.forEach(appointment => {
            const [year, month, day] = appointment.appointmentDateTime.slice(0, 10).split("-").map(Number);
            if (!year || !month || !day) return;
            const key = `${year}-${month - 1}-${day}`;
            map.set(key, [...(map.get(key) ?? []), appointment]);
        });
        map.forEach(items => items.sort((a, b) => a.appointmentDateTime.localeCompare(b.appointmentDateTime)));
        return map;
    }, [appointments]);

    const appointmentsFor = (date: Date) => grouped.get(`${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`) ?? [];
    const eventClass = (appointment: Appointment) => ({
        warning: "border-warning-line bg-warning-soft text-warning", success: "border-success-line bg-success-soft text-success", info: "border-info-line bg-info-soft text-info",
        error: "border-error-line bg-error-soft text-error", neutral: "border-line-strong bg-fill text-soft",
    }[statusTone(appointmentStatus(appointment))]);
    const time = (value: string) => {
        const date = new Date(`${value.replace(/Z$/, "")}Z`);
        return Number.isNaN(date.getTime()) ? "Time not set" : date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
    };
    const eventTime = (appointment: Appointment) => {
        if (appointment.appointmentEndDateTime) return `${time(appointment.appointmentDateTime)}–${time(appointment.appointmentEndDateTime)}`;
        return time(appointment.appointmentDateTime);
    };

    const title = selectedView === "month"
        ? `${MONTHS[currentDate.getMonth()]} ${currentDate.getFullYear()}`
        : selectedView === "week"
            ? `${visibleRange.start.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${addDays(visibleRange.end, -1).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
            : currentDate.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });

    const move = (direction: -1 | 1) => {
        setExpandedDay(null);
        if (selectedView === "month") setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + direction, 1));
        else setCurrentDate(addDays(currentDate, direction * (selectedView === "week" ? 7 : 1)));
    };

    const Event = ({ appointment, compact = false }: { appointment: Appointment; compact?: boolean }) => {
        const status = statusLabel(appointmentStatus(appointment));
        return <button type="button" onClick={() => onAppointmentClick(appointment)}
            aria-label={`${appointment.customer.firstName} ${appointment.customer.lastName}, ${eventTime(appointment)}, ${status}`} title={status}
            className={cn("block w-full rounded-md border text-left transition-colors hover:border-current", compact ? "px-1.5 py-1 text-xs" : "p-2.5", eventClass(appointment))}>
            <span className="block truncate tabular-nums">{compact ? time(appointment.appointmentDateTime) : eventTime(appointment)}</span>
            <span className="block truncate font-medium text-ink">{appointment.customer.firstName} {appointment.customer.lastName}</span>
            {!compact && <><span className="block truncate text-soft">{appointment.selectedService || appointment.service?.name || "Appointment"}</span><span className="block text-xs">{status}</span></>}
        </button>;
    };

    const monthCells = useMemo(() => {
        const first = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
        const start = addDays(first, -first.getDay());
        return Array.from({ length: 42 }, (_, index) => addDays(start, index));
    }, [currentDate]);

    const weekDays = useMemo(() => Array.from({ length: 7 }, (_, index) => addDays(visibleRange.start, index)), [visibleRange]);

    const today = new Date();
    const dayNumber = (date: Date) => <span className={cn("flex size-6 items-center justify-center rounded-full tabular-nums", sameDay(date, today) && "bg-brand font-medium text-on-brand")}>{date.getDate()}</span>;

    return (
        <AdminCard className="overflow-hidden" aria-label="Appointment calendar">
            <header className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-center gap-1">
                    <AdminIconButton label={`Previous ${selectedView}`} ghost onClick={() => move(-1)} className="-ml-2"><ChevronLeft /></AdminIconButton>
                    <AdminIconButton label={`Next ${selectedView}`} ghost onClick={() => move(1)}><ChevronRight /></AdminIconButton>
                    <h2 className="admin-section-title ml-1">{title}</h2>
                </div>
                <div className="flex items-center gap-2">
                    <AdminButton onClick={() => setCurrentDate(startOfDay(new Date()))}>Today</AdminButton>
                    <AdminSegmented className="max-sm:flex-1" label="Calendar period" value={selectedView} onChange={setSelectedView} options={[{ value: "month", label: "Month" }, { value: "week", label: "Week" }, { value: "day", label: "Day" }]} />
                </div>
            </header>

            {selectedView === "month" && <div className="grid grid-cols-7 gap-px bg-line">
                {DAYS.map(day => <div key={day} className="bg-subtle py-2 text-center text-xs font-medium text-soft">{day}</div>)}
                {monthCells.map(date => {
                    const items = appointmentsFor(date);
                    const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
                    const expanded = expandedDay === key;
                    const shown = expanded ? items : items.slice(0, 3);
                    return <div key={key} className={cn("min-h-16 min-w-0 space-y-1 p-1.5 sm:min-h-28", date.getMonth() === currentDate.getMonth() ? "bg-surface" : "bg-subtle text-faint")}>
                        {dayNumber(date)}
                        {/* Phones have no room for names here, so they get a count that opens the day. */}
                        {items.length > 0 && <button type="button" aria-label={`Show ${items.length} ${items.length === 1 ? "appointment" : "appointments"} on ${MONTHS[date.getMonth()]} ${date.getDate()}`} onClick={() => { setCurrentDate(startOfDay(date)); setSelectedView("day"); }} className="block w-full rounded bg-brand py-1 text-center text-xs font-medium text-on-brand sm:hidden">{items.length}</button>}
                        <div className="space-y-1 max-sm:hidden">{shown.map(item => <Event key={item.id} appointment={item} compact />)}</div>{items.length > 3 && <button type="button" className="px-1.5 text-xs font-medium text-soft hover:underline max-sm:hidden" onClick={() => setExpandedDay(expanded ? null : key)}>{expanded ? "Show less" : `${items.length - 3} more`}</button>}
                    </div>;
                })}
            </div>}

            {selectedView === "week" && <div className="grid gap-px bg-line xl:grid-cols-7">{weekDays.map(date => <div key={date.toISOString()} className="min-w-0 space-y-2 bg-surface p-2">
                <div className="flex items-center gap-1.5 text-soft"><span className="text-xs font-medium">{DAYS[date.getDay()]}</span>{dayNumber(date)}</div>
                {appointmentsFor(date).length ? appointmentsFor(date).map(item => <Event key={item.id} appointment={item} />) : <p className="admin-meta xl:py-4">No appointments</p>}
            </div>)}</div>}

            {selectedView === "day" && (appointmentsFor(currentDate).length ? <div className="space-y-2 p-4 sm:p-5">{appointmentsFor(currentDate).map(item => <Event key={item.id} appointment={item} />)}</div> : <AdminEmptyState title="No appointments on this day" />)}

            <footer className="admin-meta flex flex-wrap gap-x-4 gap-y-1 border-t border-line px-4 py-3 sm:px-5" aria-label="What the colors mean">
                {[["bg-warning", "Needs a reply or payment"], ["bg-success", "Approved"], ["bg-info", "Processing or completed"], ["bg-error", "Problem, denied or no-show"], ["bg-faint", "Cancelled"]].map(([color, label]) => <span key={label} className="flex items-center gap-1.5"><i aria-hidden="true" className={cn("size-2 rounded-full", color)} />{label}</span>)}
                <span className="sm:ml-auto">San Antonio (Central) time</span>
            </footer>
        </AdminCard>
    );
}
