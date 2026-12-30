"use client";

/* Choosing who does an appointment: the line in the list, the choices, and the window they open in. */
import { useEffect, useState } from "react";
import { AdminAlert, AdminButton, AdminDialog, AdminLoading } from "@/components/admin/AdminUI";
import { formatSalonTime, salonNow, salonToday } from "@/lib/admin-format";
import { API_BASE_URL } from "@/lib/config/api";
import { bookingFit, fitsAppointment, type Booking, type Fit, type StaffHours } from "@/lib/staff-hours";
import { cn } from "@/lib/utils";
import { getAuthToken } from "@/lib/utils/auth";
import type { Appointment } from "./AppointmentManagement";
import { dayLabel, dayOf } from "./AppointmentPhone";

type Person = StaffHours & { id: number; firstName: string; lastName: string; phone?: string | null; status: string };
type Owner = { adminId: number; staffId: number | null };
export type Assignment = { assignedStaffId?: number; assignedStaffName?: string; assignedToAdministrator?: boolean };

/** The owner signs in with an account called "Admin User", so the server only says "Owner" and their name is written here. */
const OWNER = "Owner (Mariam)";
/** The name to show for whoever does the appointment. */
export const doneBy = ({ assignedStaffName }: Assignment) => assignedStaffName === "Owner" ? OWNER : assignedStaffName;

/** Who is chosen: "staff-3", "admin-5" for the owner before their first appointment, or "" for no one. */
export type Choice = string;
export const choiceOf = (appointment: { assignedStaffId?: number | null }): Choice => appointment.assignedStaffId ? `staff-${appointment.assignedStaffId}` : "";

const request = async (path: string, options: RequestInit = {}) => {
    const token = getAuthToken();
    const response = await fetch(`${API_BASE_URL}${path}`, { ...options, cache: "no-store", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new Error(body?.error || body?.message || "The employee could not be saved. Try again.");
    return body;
};

/** Saves who does the appointment. The server checks again that they are free. */
export const assignEmployee = async (appointmentId: number, choice: Choice): Promise<Assignment> => {
    const id = Number(choice.split("-")[1]);
    const body = await request(`/api/admin/staff/appointments/${appointmentId}/assignment`, { method: "PUT", body: JSON.stringify(choice.startsWith("admin-") ? { adminId: id } : { staffId: id || null }) });
    return { assignedStaffId: body?.assignedStaffId ?? undefined, assignedStaffName: body?.assignedStaffName ?? undefined, assignedToAdministrator: body?.assignedToAdministrator ?? undefined };
};

export type Braider = { choice: Choice; name: string };
/** Everyone who can have braided the hair: the owner first, then the active employees. */
export const loadBraiders = async (): Promise<Braider[]> => {
    const [staff, owner] = await Promise.all([request("/api/admin/staff") as Promise<Person[] | null>, (request("/api/admin/staff/owner") as Promise<Owner | null>).catch(() => null)]);
    return [
        ...(owner?.adminId ? [{ choice: owner.staffId ? `staff-${owner.staffId}` : `admin-${owner.adminId}`, name: OWNER }] : []),
        ...(Array.isArray(staff) ? staff : []).filter(person => person.active && person.status === "ACTIVE").map(person => ({ choice: `staff-${person.id}`, name: `${person.firstName} ${person.lastName}` }))
    ];
};

const endOf = (appointment: Appointment) => appointment.appointmentEndDateTime
    || new Date(Date.parse(`${appointment.appointmentDateTime.replace(/Z$/, "")}Z`) + (appointment.durationMinutes ?? 60) * 60_000).toISOString().slice(0, 19);

const explain = (fit: Fit, day: string) => {
    if (fit.fits) return "Free";
    switch (fit.reason) {
        case "timeOff": return `Time off until ${dayLabel(fit.until, salonToday())}`;
        case "booked": return `Busy: ${fit.customer} at ${formatSalonTime(fit.start)}`;
        case "hours": return `Only works ${fit.hours.map(({ start, end }) => `${formatSalonTime(`${day}T${start}`)} to ${formatSalonTime(`${day}T${end}`)}`).join(" and ")}`;
        case "off": return "Off that day";
        default: return "Hours not set yet";
    }
};

/** The owner and every employee, with whether they are free. */
export function EmployeeChoices({ appointment, value, onChange, approving = false, titleHidden = false }: {
    appointment: Appointment;
    value: Choice;
    onChange: (choice: Choice) => void;
    /** Shown while approving, where having no employees is no reason to say anything. */
    approving?: boolean;
    titleHidden?: boolean;
}) {
    const [people, setPeople] = useState<Person[] | null>(null);
    const [owner, setOwner] = useState<Owner | null>(null);
    const [bookings, setBookings] = useState<Booking[] | null>(null);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const day = dayOf(appointment);

    useEffect(() => {
        let current = true;
        const params = new URLSearchParams({ startDate: `${day}T00:00:00`, endDate: `${day}T23:59:59`, size: "200" });
        void Promise.all([
            request("/api/admin/staff"),
            // Without the day's appointments no one is called free, and the server still refuses a clash.
            request(`/api/appointments/date-range?${params}`).catch(() => null),
            request("/api/admin/staff/owner").catch(() => null)
        ]).then(([staff, page, salonOwner]) => {
            if (!current) return;
            setOwner(salonOwner?.adminId ? salonOwner : null);
            const items: Appointment[] | null = page && (Array.isArray(page) ? page : page.content ?? []);
            setPeople(Array.isArray(staff) ? staff : []);
            setBookings(items && items.filter(item => ["PENDING", "APPROVED"].includes(item.status)).map(item => ({
                id: item.id, start: item.appointmentDateTime, end: item.appointmentEndDateTime || item.appointmentDateTime, staffId: item.assignedStaffId,
                customer: `${item.customer.firstName} ${item.customer.lastName}`
            })));
        }).catch(() => { if (current) setFailed(true); });
        return () => { current = false; };
    }, [appointment.id, appointment.assignedStaffId, attempt, day]);

    const title = "Who will do it?";
    if (failed) return <div><AdminAlert tone="error">Employees could not be loaded.</AdminAlert><AdminButton className="mt-2" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>Try again</AdminButton></div>;
    if (!people) return <AdminLoading label="Checking who is free…" className="py-6" />;

    const assigned = choiceOf(appointment);
    const visit = { id: appointment.id, start: appointment.appointmentDateTime, end: endOf(appointment) };
    // The owner sets no hours, so only another appointment can stop them.
    const owners = (owner ? [owner] : []).map(person => {
        const fit = bookingFit(person.staffId, visit, bookings ?? []);
        return { key: person.staffId ? `staff-${person.staffId}` : `admin-${person.adminId}`, name: OWNER, firstName: OWNER, phone: false, employee: false, open: fit.fits, free: fit.fits, label: fit.fits ? "" : explain(fit, day) };
    });
    const employees = people.filter(person => (person.active && person.status === "ACTIVE") || `staff-${person.id}` === assigned).map(person => {
        const active = person.active && person.status === "ACTIVE";
        const fit = fitsAppointment({ ...person, availability: person.availability ?? [], timeOff: person.timeOff ?? [], dateOverrides: person.dateOverrides ?? [] }, visit, bookings ?? []);
        return { key: `staff-${person.id}`, firstName: person.firstName, phone: Boolean(person.phone), employee: true, name: `${person.firstName} ${person.lastName}`, open: active && fit.fits, free: fit.fits, label: !active ? "Not active" : fit.fits && !bookings ? "" : explain(fit, day) };
    }).sort((a, b) => Number(b.open) - Number(a.open));
    const shown = [...owners, ...employees];
    if (!shown.length) return approving ? null : <p className="text-soft">No employees yet. Add them on the Employees page.</p>;

    const chosen = shown.find(item => item.key === value);
    const upcoming = appointment.appointmentDateTime.slice(0, 16) > salonNow();
    const told = chosen?.employee && upcoming && (value !== assigned || approving) && ["PENDING", "APPROVED"].includes(appointment.status)
        ? `${chosen.firstName} will get an email${chosen.phone ? " and a text" : ""} ${appointment.status === "APPROVED" ? "in a minute or two" : approving ? "after you approve" : "once it is approved"}.` : "";
    const row = "flex min-h-12 items-center gap-3 px-3.5 py-2.5 has-checked:bg-selected";
    return <fieldset>
        <legend className={titleHidden ? "sr-only" : "admin-label"}>{title}</legend>
        <div className="divide-y divide-line overflow-hidden rounded-lg border border-line">
            {shown.map(({ key, name, open, free, label }) => <label key={key} className={cn(row, open ? "cursor-pointer" : "cursor-not-allowed")}>
                <input type="radio" name={`employee-${appointment.id}`} checked={value === key} disabled={!open} onChange={() => onChange(key)} />
                <span className="min-w-0 [overflow-wrap:anywhere]"><span className={cn("block font-medium", !open && "text-soft")}>{name}</span>{label && <span className={cn("block", free && open ? "text-success" : "text-soft")}>{label}</span>}</span>
            </label>)}
            <label className={cn(row, "cursor-pointer")}><input type="radio" name={`employee-${appointment.id}`} checked={value === ""} onChange={() => onChange("")} />No one yet</label>
        </div>
        {!shown.some(item => item.open) && <p className="admin-helper">No one is free at this time.</p>}
        {told && <p className="admin-helper" role="status">{told}</p>}
    </fieldset>;
}

/** "With Aicha Diallo  Change", or "Choose employee". Finished and cancelled visits only say who did it. */
export function EmployeeLine({ appointment, onChoose, className }: { appointment: Appointment; onChoose?: () => void; className?: string }) {
    const name = doneBy(appointment);
    const customer = `${appointment.customer.firstName} ${appointment.customer.lastName}`;
    if ((!name && !onChoose) || ["CANCELLED", "DENIED"].includes(appointment.status)) return null;
    return <p className={cn("flex flex-wrap items-center gap-x-3", className)}>
        {name && <span className="min-w-0 [overflow-wrap:anywhere]">With <span className="font-semibold">{name}</span></span>}
        {onChoose && <button type="button" onClick={onChoose} aria-label={`${name ? "Change" : "Choose"} employee for ${customer}`} className="admin-text-action relative -my-1.5 text-sm font-normal max-sm:-my-2.5">{name ? "Change" : "Choose employee"}</button>}
    </p>;
}

export function EmployeeDialog({ appointment, onClose, onSaved }: { appointment: Appointment; onClose: () => void; onSaved: (assignment: Assignment) => void }) {
    const assigned = choiceOf(appointment);
    const [value, setValue] = useState(assigned);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const save = async () => {
        if (value === assigned) return onClose();
        setSaving(true); setError("");
        try { onSaved(await assignEmployee(appointment.id, value)); }
        catch (reason) { setError(reason instanceof Error ? reason.message : "The employee could not be saved. Try again."); setSaving(false); }
    };
    return <AdminDialog size="sm" title="Who will do it?" busy={saving} onClose={onClose} bodyClassName="space-y-4"
        description={`${appointment.customer.firstName} ${appointment.customer.lastName} · ${dayLabel(dayOf(appointment), salonToday())}, ${formatSalonTime(appointment.appointmentDateTime)} to ${formatSalonTime(endOf(appointment))}`}
        footer={<><AdminButton disabled={saving} onClick={onClose}>Cancel</AdminButton><AdminButton variant="primary" loading={saving} disabled={value === assigned} onClick={() => void save()}>Save</AdminButton></>}>
        {error && <AdminAlert tone="error">{error}</AdminAlert>}
        <EmployeeChoices appointment={appointment} value={value} onChange={next => { setValue(next); setError(""); }} titleHidden />
    </AdminDialog>;
}
