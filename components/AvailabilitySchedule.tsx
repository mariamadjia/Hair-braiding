"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Copy, Minus, Plus, Trash2 } from "lucide-react";
import { AdminAlert, AdminButton, AdminCard, AdminCardHeader, AdminDialog, AdminEmptyState, AdminField, AdminIconButton, AdminListDetail, AdminLoadError, AdminLoading, AdminSwitch } from "@/components/admin/AdminUI";
import { formatSalonDateTime, plural } from "@/lib/admin-format";
import { API_BASE_URL } from "@/lib/config/api";

type SavedSlot = { startTime: string; endTime: string; capacity: number };
type AvailabilityWindow = { id: string; startTime: string; endTime: string };
type DayAvailability = {
    dayOfWeek: string;
    version: number | null;
    enabled: boolean;
    windows: AvailabilityWindow[];
    capacities: Record<string, number>;
};
type ExistingAppointment = { id: number; appointmentDateTime: string; status: string; selectedService?: string; customer?: { firstName?: string; lastName?: string } };
type BlockedDate = { id: number; startDateTime: string; endDateTime: string; reason: string; isRecurring: boolean; recurrencePattern?: string };
type TemplateChoice = { name: string; description: string; schedule: Record<string, AvailabilityWindow[]> };

const DAYS = [
    { key: "MONDAY", label: "Monday" }, { key: "TUESDAY", label: "Tuesday" },
    { key: "WEDNESDAY", label: "Wednesday" }, { key: "THURSDAY", label: "Thursday" },
    { key: "FRIDAY", label: "Friday" }, { key: "SATURDAY", label: "Saturday" },
    { key: "SUNDAY", label: "Sunday" }
];

const dayLabel = (key: string) => DAYS.find(day => day.key === key)?.label ?? key;

const windowId = () => `window-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const responseItems = <T,>(payload: unknown, label: string): T[] => {
    if (Array.isArray(payload)) return payload as T[];
    if (payload && typeof payload === "object" && Array.isArray((payload as { content?: unknown }).content)) {
        return (payload as { content: T[] }).content;
    }
    throw new Error(`${label} could not be read. Refresh the page and try again.`);
};
const minutes = (time: string) => {
    const [hour, minute] = time.split(":").map(Number);
    return hour * 60 + minute;
};
const timeValue = (value: number) => `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
const displayTime = (time: string) => {
    const [hourText, minute] = time.split(":");
    const hour = Number(hourText);
    return `${hour % 12 || 12}:${minute} ${hour >= 12 ? "PM" : "AM"}`;
};

const startsForWindow = (window: AvailabilityWindow, gap: number) => {
    const starts: string[] = [];
    for (let value = minutes(window.startTime); value + gap <= minutes(window.endTime); value += gap) starts.push(timeValue(value));
    return starts;
};

const windowsFromSlots = (slots: SavedSlot[]): AvailabilityWindow[] => {
    if (!slots.length) return [];
    const sorted = [...slots].sort((a, b) => a.startTime.localeCompare(b.startTime));
    const windows: AvailabilityWindow[] = [];
    let start = sorted[0].startTime;
    let end = sorted[0].endTime;
    for (const slot of sorted.slice(1)) {
        if (slot.startTime === end) end = slot.endTime;
        else {
            windows.push({ id: windowId(), startTime: start, endTime: end });
            start = slot.startTime;
            end = slot.endTime;
        }
    }
    windows.push({ id: windowId(), startTime: start, endTime: end });
    return windows;
};

const TEMPLATES: TemplateChoice[] = [
    { name: "Weekdays", description: "Monday to Friday, 9:00 AM–5:00 PM", schedule: Object.fromEntries(DAYS.map(day => [day.key, ["SATURDAY", "SUNDAY"].includes(day.key) ? [] : [{ id: windowId(), startTime: "09:00", endTime: "17:00" }]])) },
    { name: "Salon week", description: "Tuesday to Saturday, with later evenings Tuesday to Friday", schedule: Object.fromEntries(DAYS.map(day => [day.key, ["SUNDAY", "MONDAY"].includes(day.key) ? [] : [{ id: windowId(), startTime: "09:00", endTime: day.key === "SATURDAY" ? "17:00" : "19:00" }]])) },
    { name: "Split day", description: "Monday to Saturday, 9:00 AM–1:00 PM and 2:00–6:00 PM", schedule: Object.fromEntries(DAYS.map(day => [day.key, day.key === "SUNDAY" ? [] : [{ id: windowId(), startTime: "09:00", endTime: "13:00" }, { id: windowId(), startTime: "14:00", endTime: "18:00" }]])) }
];

export default function AvailabilitySchedule({ onManageBlockedDates }: { onManageBlockedDates?: () => void }) {
    const [schedule, setSchedule] = useState<DayAvailability[]>([]);
    const [slotGap, setSlotGap] = useState(60);
    const [defaultCapacity, setDefaultCapacity] = useState(1);
    const [expandedDay, setExpandedDay] = useState<string | null>("MONDAY");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);
    const [appointments, setAppointments] = useState<ExistingAppointment[]>([]);
    const [blockedDates, setBlockedDates] = useState<BlockedDate[]>([]);
    const [removalWarnings, setRemovalWarnings] = useState<ExistingAppointment[]>([]);
    const [templatePreview, setTemplatePreview] = useState<TemplateChoice | null>(null);
    const scheduleRef = useRef(schedule);
    const slotGapRef = useRef(slotGap);
    const defaultCapacityRef = useRef(defaultCapacity);
    const appointmentsRef = useRef(appointments);
    scheduleRef.current = schedule;
    slotGapRef.current = slotGap;
    defaultCapacityRef.current = defaultCapacity;
    appointmentsRef.current = appointments;

    const markChanged = () => {
        setSuccess(false);
        window.dispatchEvent(new CustomEvent("unsavedChanges", { detail: { hasChanges: true } }));
    };

    useEffect(() => {
        void loadSchedule();
        const save = (event: Event) => {
            const detail = (event as CustomEvent).detail;
            if (detail?.tab === "hours") void saveSchedule();
        };
        window.addEventListener("triggerSave", save);
        return () => window.removeEventListener("triggerSave", save);
    }, []);

    const loadSchedule = async () => {
        setLoading(true);
        setError(null);
        try {
            const requestOptions: RequestInit = { credentials: "include", cache: "no-store" };
            const startDate = new Date();
            const endDate = new Date();
            endDate.setMonth(endDate.getMonth() + 3);
            const range = new URLSearchParams({
                startDate: `${startDate.toISOString().slice(0, 10)}T00:00:00`,
                endDate: `${endDate.toISOString().slice(0, 10)}T23:59:59`
            });
            const [settingsResponse, hoursResponse, appointmentsResponse, blockedResponse] = await Promise.all([
                fetch(`${API_BASE_URL}/api/appointments/settings`, requestOptions),
                fetch(`${API_BASE_URL}/api/availability/business-hours`, requestOptions),
                fetch(`${API_BASE_URL}/api/appointments/upcoming?size=200`, requestOptions),
                fetch(`${API_BASE_URL}/api/availability/blocked-times?${range}`, requestOptions)
            ]);
            if (!settingsResponse.ok || !hoursResponse.ok || !appointmentsResponse.ok || !blockedResponse.ok) throw new Error("Your hours could not be loaded.");
            const settings = await settingsResponse.json();
            const hours = responseItems<any>(await hoursResponse.json(), "Business hours");
            const upcomingAppointments = responseItems<ExistingAppointment>(await appointmentsResponse.json(), "Upcoming appointments");
            const upcomingBlocks = responseItems<BlockedDate>(await blockedResponse.json(), "Blocked dates");
            const gap = settings.slotDurationMinutes || 60;
            const capacity = settings.maxAppointmentsPerSlot || 1;
            setSlotGap(gap);
            setDefaultCapacity(capacity);
            setAppointments(upcomingAppointments);
            setBlockedDates(upcomingBlocks);

            const loaded = await Promise.all(DAYS.map(async day => {
                const businessDay = hours.find((item: any) => item.dayOfWeek === day.key);
                if (!businessDay?.isOpen) return { dayOfWeek: day.key, version: businessDay?.version ?? null, enabled: false, windows: [], capacities: {} };
                const response = await fetch(`${API_BASE_URL}/api/time-slots/${day.key}`, requestOptions);
                if (!response.ok) throw new Error(`The hours for ${day.label} could not be loaded. Refresh the page or sign in again.`);
                const slots = responseItems<SavedSlot>(await response.json(), `${day.label} time slots`);
                const fallback = [{
                    id: windowId(),
                    startTime: businessDay.openTime?.slice(0, 5) || "09:00",
                    endTime: businessDay.closeTime?.slice(0, 5) || "17:00"
                }];
                return {
                    dayOfWeek: day.key,
                    version: businessDay.version ?? null,
                    enabled: true,
                    windows: slots.length ? windowsFromSlots(slots) : fallback,
                    capacities: Object.fromEntries(slots.map(slot => [slot.startTime.slice(0, 5), slot.capacity || capacity]))
                };
            }));
            setSchedule(loaded);
        } catch (caught) {
            setSchedule([]);
            setError(caught instanceof Error ? caught.message : "Your hours could not be loaded.");
        } finally {
            setLoading(false);
        }
    };

    const updateDay = (key: string, updater: (day: DayAvailability) => DayAvailability) => {
        setSchedule(previous => previous.map(day => day.dayOfWeek === key ? updater(day) : day));
        markChanged();
    };

    const updateWindow = (dayKey: string, id: string, field: "startTime" | "endTime", value: string) =>
        updateDay(dayKey, day => ({ ...day, windows: day.windows.map(window => window.id === id ? { ...window, [field]: value } : window) }));

    const generatedStarts = (day: DayAvailability) => day.windows.flatMap(window => startsForWindow(window, slotGap));

    const validate = (days: DayAvailability[]) => {
        for (const day of days) {
            if (!day.enabled) continue;
            if (!day.windows.length) throw new Error(`${dayLabel(day.dayOfWeek)} needs at least one set of hours.`);
            const sorted = [...day.windows].sort((a, b) => a.startTime.localeCompare(b.startTime));
            for (const [index, window] of sorted.entries()) {
                if (minutes(window.endTime) <= minutes(window.startTime)) throw new Error(`${dayLabel(day.dayOfWeek)}: the closing time must be after the opening time.`);
                if (index && minutes(window.startTime) < minutes(sorted[index - 1].endTime)) throw new Error(`${dayLabel(day.dayOfWeek)}: the hours overlap. Change one of them.`);
            }
        }
    };

    const appointmentsRemovedBy = (days: DayAvailability[]) => appointmentsRef.current.filter(appointment => {
        if (["DENIED", "CANCELLED"].includes(appointment.status)) return false;
        const [datePart, timePart] = appointment.appointmentDateTime.split("T");
        const appointmentDate = new Date(`${datePart}T12:00:00`);
        const dayKey = DAYS[(appointmentDate.getDay() + 6) % 7]?.key;
        const day = days.find(item => item.dayOfWeek === dayKey);
        const starts = day?.windows.flatMap(window => startsForWindow(window, slotGapRef.current)) || [];
        return !day?.enabled || !starts.includes(timePart.slice(0, 5));
    });

    const saveSchedule = async (confirmed = false) => {
        const current = scheduleRef.current;
        const currentGap = slotGapRef.current;
        const currentDefaultCapacity = defaultCapacityRef.current;
        try {
            validate(current);
        } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Check the hours and try again.");
            return;
        }
        const removed = appointmentsRemovedBy(current);
        if (!confirmed && removed.length) {
            setRemovalWarnings(removed);
            return;
        }
        setSaving(true);
        setError(null);
        setSuccess(false);
        window.dispatchEvent(new CustomEvent("saveStatus", { detail: { saving: true } }));
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 20000);
        try {
            const payload = { days: current.map(day => ({
                dayOfWeek: day.dayOfWeek,
                version: day.version,
                isAvailable: day.enabled,
                timeSlots: day.enabled ? day.windows.flatMap(window => startsForWindow(window, currentGap).map(start => ({
                    dayOfWeek: day.dayOfWeek,
                    startTime: start,
                    endTime: timeValue(Math.min(minutes(start) + currentGap, minutes(window.endTime))),
                    capacity: day.capacities[start] || currentDefaultCapacity
                }))) : []
            })) };
            const response = await fetch(`${API_BASE_URL}/api/availability/schedule`, {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
                signal: controller.signal
            });
            if (!response.ok) {
                const body = await response.json().catch(() => ({}));
                throw new Error(body.error || "The hours could not be saved. Try again.");
            }
            // The submitted schedule is already the authoritative UI state.
            // Refresh only optimistic-lock versions instead of reloading
            // settings, appointments, blocked dates, and every day's slots.
            setSuccess(true);
            setRemovalWarnings([]);
            window.dispatchEvent(new CustomEvent("unsavedChanges", { detail: { hasChanges: false } }));
            window.dispatchEvent(new CustomEvent("saveStatus", { detail: { saving: false, success: true } }));

            // Version synchronization is bookkeeping and must not keep the
            // save overlay/spinner visible after the server has committed.
            void fetch(`${API_BASE_URL}/api/availability/business-hours`, {
                credentials: "include",
                cache: "no-store"
            }).then(async hoursResponse => {
                if (!hoursResponse.ok) return;
                const savedHours = responseItems<any>(await hoursResponse.json(), "Business hours");
                setSchedule(previous => previous.map(day => ({
                    ...day,
                    version: savedHours.find((item: any) => item.dayOfWeek === day.dayOfWeek)?.version ?? day.version
                })));
            }).catch(() => {
                // The next full load will recover versions if this optional
                // background synchronization is interrupted.
            });
        } catch (caught) {
            const message = caught instanceof DOMException && caught.name === "AbortError"
                ? "Saving took longer than 20 seconds. Check your connection and try again."
                : caught instanceof Error ? caught.message : "The hours could not be saved. Try again.";
            setError(message);
            window.dispatchEvent(new CustomEvent("saveStatus", { detail: { saving: false, error: message } }));
        } finally {
            window.clearTimeout(timeout);
            setSaving(false);
        }
    };

    const copyMonday = () => {
        const monday = schedule.find(day => day.dayOfWeek === "MONDAY");
        if (!monday) return;
        setSchedule(previous => previous.map(day => day.dayOfWeek === "MONDAY" ? day : ({
            ...day, enabled: monday.enabled,
            windows: monday.windows.map(window => ({ ...window, id: windowId() })),
            capacities: { ...monday.capacities }
        })));
        markChanged();
    };

    const applyTemplate = (template: TemplateChoice) => {
        setSchedule(previous => previous.map(day => {
            const windows = template.schedule[day.dayOfWeek] || [];
            return { ...day, enabled: windows.length > 0, windows: windows.map(window => ({ ...window, id: windowId() })), capacities: {} };
        }));
        setTemplatePreview(null);
        markChanged();
    };

    const applyCapacityToDay = (dayKey: string, capacity: number) => updateDay(dayKey, day => ({
        ...day,
        capacities: Object.fromEntries(generatedStarts(day).map(start => [start, capacity]))
    }));

    const upcomingBlockedOccurrences = useMemo(() => {
        const today = new Date(); today.setHours(0, 0, 0, 0);
        return Array.from({ length: 14 }, (_, offset) => {
            const date = new Date(today); date.setDate(today.getDate() + offset);
            const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
            const blocks = blockedDates.filter(block => {
                const blockDate = block.startDateTime.slice(0, 10);
                if (!block.isRecurring) return blockDate <= key && block.endDateTime.slice(0, 10) >= key;
                const origin = new Date(`${blockDate}T12:00:00`);
                if (key < blockDate) return false;
                if (block.recurrencePattern === "DAILY") return true;
                if (block.recurrencePattern === "WEEKLY") return origin.getDay() === date.getDay();
                return block.recurrencePattern === "MONTHLY" && origin.getDate() === date.getDate();
            });
            return { date, blocks };
        });
    }, [blockedDates]);

    const selectedDay = schedule.find(day => day.dayOfWeek === expandedDay) || schedule[0];
    const selectedStarts = selectedDay?.enabled ? generatedStarts(selectedDay) : [];
    const blockedOccurrenceCount = upcomingBlockedOccurrences.filter(item => item.blocks.length > 0).length;

    const hoursText = (windows: AvailabilityWindow[]) => windows.map(window => `${displayTime(window.startTime)}–${displayTime(window.endTime)}`).join(", ");
    const toggleDay = (key: string) => updateDay(key, current => ({ ...current, enabled: !current.enabled, windows: !current.enabled && !current.windows.length ? [{ id: windowId(), startTime: "09:00", endTime: "17:00" }] : current.windows }));

    if (loading) return <AdminLoading label="Loading hours…" />;

    return (
        <div className="space-y-5">
            {error && (schedule.length ? <AdminAlert tone="error">{error}</AdminAlert> : <AdminLoadError onRetry={() => void loadSchedule()}>{error}</AdminLoadError>)}
            {success && <AdminAlert tone="success" onDismiss={() => setSuccess(false)}>Hours saved. Customers now see the new times.</AdminAlert>}

            {selectedDay && <AdminCard className="overflow-hidden">
                <AdminCardHeader title="Weekly hours" description={`Customers can start every ${slotGap} minutes. Change this in Booking rules.`} actions={<>
                    <select aria-label="Use a schedule template" defaultValue="" onChange={event => { const template = TEMPLATES.find(item => item.name === event.target.value); if (template) setTemplatePreview(template); event.target.value = ""; }} className="admin-input !w-auto">
                        <option value="" disabled>Use a template</option>
                        {TEMPLATES.map(template => <option key={template.name} value={template.name}>{template.name}</option>)}
                    </select>
                    <AdminButton type="button" onClick={copyMonday}><Copy />Copy Monday to all days</AdminButton>
                </>} />
                <AdminListDetail backLabel="All days" list={schedule.map(day => {
                    const label = dayLabel(day.dayOfWeek);
                    return <div key={day.dayOfWeek} className="relative">
                        <button type="button" aria-current={day.dayOfWeek === selectedDay.dayOfWeek} onClick={() => setExpandedDay(day.dayOfWeek)} className="admin-list-item !pr-16">
                            <span className="block font-medium">{label}</span>
                            <span className="block text-soft">{day.enabled ? hoursText(day.windows) : "Closed"}</span>
                        </button>
                        <AdminSwitch label={`${label}: open for booking`} checked={day.enabled} onChange={() => toggleDay(day.dayOfWeek)} className="admin-switch !absolute right-4 top-1/2 -translate-y-1/2" />
                    </div>;
                })}>
                    <h3 className="admin-section-title">{dayLabel(selectedDay.dayOfWeek)}</h3>
                    {selectedDay.enabled ? <>
                        <p className="text-soft">{selectedStarts.length ? `Customers can choose from ${plural(selectedStarts.length, "start time")}, ${displayTime(selectedStarts[0])} to ${displayTime(selectedStarts[selectedStarts.length - 1])}.` : "These hours are too short for a booking. Make them longer."}</p>
                        <div className="mt-4 space-y-3">
                            {selectedDay.windows.map((window, index) => <div key={window.id} className="flex max-w-md items-end gap-2">
                                <AdminField label="Opens" className="flex-1"><input type="time" value={window.startTime} onChange={event => updateWindow(selectedDay.dayOfWeek, window.id, "startTime", event.target.value)} className="admin-input" /></AdminField>
                                <AdminField label="Closes" className="flex-1"><input type="time" value={window.endTime} onChange={event => updateWindow(selectedDay.dayOfWeek, window.id, "endTime", event.target.value)} className="admin-input" /></AdminField>
                                {selectedDay.windows.length > 1 && <AdminIconButton label={`Remove hours ${index + 1}`} danger onClick={() => updateDay(selectedDay.dayOfWeek, current => ({ ...current, windows: current.windows.filter(item => item.id !== window.id) }))}><Trash2 /></AdminIconButton>}
                            </div>)}
                            <AdminButton type="button" variant="ghost" className="-ml-3" onClick={() => updateDay(selectedDay.dayOfWeek, current => ({ ...current, windows: [...current.windows, { id: windowId(), startTime: "14:00", endTime: "18:00" }] }))}><Plus />Add more hours</AdminButton>
                        </div>
                        {selectedStarts.length > 0 && <div className="mt-5 border-t border-line pt-5">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div><h4 className="admin-subtitle">Customers per start time</h4><p className="text-soft">How many people can book the same time.</p></div>
                                <AdminButton type="button" size="sm" onClick={() => applyCapacityToDay(selectedDay.dayOfWeek, defaultCapacity)}>Set all to {defaultCapacity}</AdminButton>
                            </div>
                            <ul className="mt-3 grid gap-x-8 sm:grid-cols-2">{selectedStarts.map(start => {
                                const capacity = selectedDay.capacities[start] || defaultCapacity;
                                const setCapacity = (value: number) => updateDay(selectedDay.dayOfWeek, current => ({ ...current, capacities: { ...current.capacities, [start]: Math.max(1, Math.min(10, value)) } }));
                                return <li key={start} className="flex items-center justify-between border-b border-line py-1.5 tabular-nums"><span>{displayTime(start)}</span><span className="flex items-center gap-1">
                                    <AdminIconButton label={`Fewer customers at ${displayTime(start)}`} ghost size="sm" disabled={capacity <= 1} onClick={() => setCapacity(capacity - 1)}><Minus /></AdminIconButton>
                                    <span className="w-6 text-center font-medium">{capacity}</span>
                                    <AdminIconButton label={`More customers at ${displayTime(start)}`} ghost size="sm" disabled={capacity >= 10} onClick={() => setCapacity(capacity + 1)}><Plus /></AdminIconButton>
                                </span></li>;
                            })}</ul>
                        </div>}
                    </> : <AdminEmptyState title="Closed" description="Customers can’t book this day." action={<AdminButton type="button" variant="primary" onClick={() => toggleDay(selectedDay.dayOfWeek)}>Open this day</AdminButton>} />}
                </AdminListDetail>
            </AdminCard>}

            {selectedDay && <button type="button" onClick={onManageBlockedDates} className="admin-card flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-subtle sm:px-5">
                <span className="flex-1"><span className="block font-medium">Blocked dates</span><span className="block text-soft">{blockedOccurrenceCount ? `${plural(blockedOccurrenceCount, "day")} with blocked time in the next 14 days` : "Nothing blocked in the next 14 days"}</span></span>
                <ChevronRight className="size-4 text-faint" />
            </button>}

            {templatePreview && <AdminDialog title={`Use “${templatePreview.name}”?`} description={templatePreview.description} onClose={() => setTemplatePreview(null)} footer={<>
                <AdminButton type="button" onClick={() => setTemplatePreview(null)}>Cancel</AdminButton>
                <AdminButton type="button" variant="primary" onClick={() => applyTemplate(templatePreview)}>Use template</AdminButton>
            </>}>
                <ul className="divide-y divide-line">{DAYS.map(day => { const windows = templatePreview.schedule[day.key] || []; return <li key={day.key} className="flex justify-between gap-4 py-2"><span className="font-medium">{day.label}</span><span className="text-right text-soft">{windows.length ? hoursText(windows) : "Closed"}</span></li>; })}</ul>
                <p className="mt-3 text-soft">This replaces the hours for every day. Customers won’t see it until you save.</p>
            </AdminDialog>}

            {removalWarnings.length > 0 && <AdminDialog role="alertdialog" title="Some appointments are outside these hours" description="They stay booked. New customers just won’t be able to choose those times." busy={saving} onClose={() => setRemovalWarnings([])} footer={<>
                <AdminButton type="button" disabled={saving} onClick={() => setRemovalWarnings([])}>Go back</AdminButton>
                <AdminButton type="button" variant="primary" loading={saving} onClick={() => void saveSchedule(true)}>Save anyway</AdminButton>
            </>}>
                <ul className="divide-y divide-line">{removalWarnings.map(appointment => <li key={appointment.id} className="py-2.5"><p className="font-medium">{appointment.customer?.firstName} {appointment.customer?.lastName}</p><p className="text-soft">{formatSalonDateTime(appointment.appointmentDateTime)} · {appointment.selectedService || "Appointment"}</p></li>)}</ul>
            </AdminDialog>}
        </div>
    );
}
