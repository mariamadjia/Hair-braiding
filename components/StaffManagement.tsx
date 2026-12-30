"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { API_BASE_URL } from "@/lib/config/api";
import { getAuthToken } from "@/lib/utils/auth";
import { ChevronRight, Clock, Mail, Phone, Plus, UserRound } from "lucide-react";
import { AdminAlert, AdminBadge, AdminButton, AdminCard, AdminDialog, AdminEmptyState, AdminField, AdminLine, AdminLoadError, AdminLoading, AdminPage, AdminPageHeader, RequiredNote, confirmAction } from "@/components/admin/AdminUI";
import { formatSalonTime, salonToday, smsLink } from "@/lib/admin-format";
import { changeLastDay, comingChanges, staffDay, usualHours, wholeDays, type Hours, type StaffChange, type StaffHours } from "@/lib/staff-hours";
import { usePhone } from "@/lib/use-phone";
import { cn } from "@/lib/utils";
import { dayLabel } from "./AppointmentPhone";

type Staff = StaffHours & { id: number; firstName: string; lastName: string; email: string; phone?: string | null; status: string };
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const FEW_CHANGES = 8;
const NEW_EMPLOYEE = { firstName: "", lastName: "", email: "", phone: "" };
const time = (value: string) => formatSalonTime(`2000-01-01T${value}`);
const hoursText = (hours: Hours[]) => hours.map(({ start, end }) => `${time(start)}–${time(end)}`).join(", ");
const TEXTS_HINT = "They get a text and an email about their appointments. Ask them first if texts are OK.";
/** The same numbers the salon can text: 10 digits, or with a country code. */
const validPhone = (value: string) => { const digits = value.replace(/\D/g, ""); return digits.length === 10 || (digits.length === 11 && digits.startsWith("1")) || (value.trim().startsWith("+") && digits.length > 7); };
const message = (error: unknown, fallback: string) => error instanceof Error ? error.message : fallback;

/** What someone is doing today, in two short lines. */
const todayText = (person: Staff, today: string): { main: string; more?: string; working?: boolean } => {
  const now = staffDay(person, today);
  switch (now.state) {
    case "inactive": return { main: "Can’t sign in" };
    case "unset": return { main: "Hours not set yet" };
    case "working": return { main: "Working today", more: hoursText(now.hours), working: true };
    case "timeOff": return { main: "Time off", more: now.until === today ? "Today" : `Until ${dayLabel(now.until, today)}` };
    case "off": return { main: "Off today", more: now.next && `Next: ${dayLabel(now.next.day, today)} at ${time(now.next.start)}` };
  }
};

const changeText = (change: StaffChange, today: string) => {
  const day = (value: string) => dayLabel(value.slice(0, 10), today);
  if (!change.timeOff) return day(change.from);
  const last = changeLastDay(change);
  if (wholeDays(change)) return change.from.slice(0, 10) === last ? day(change.from) : `${day(change.from)} to ${day(last)}`;
  if (change.from.slice(0, 10) === change.to.slice(0, 10)) return `${day(change.from)}, ${formatSalonTime(change.from)}–${formatSalonTime(change.to)}`;
  return `${day(change.from)} at ${formatSalonTime(change.from)} to ${day(change.to)} at ${formatSalonTime(change.to)}`;
};

/** Only shown when something is out of the ordinary. */
const StaffBadge = ({ person }: { person: Staff }) => person.status === "PENDING" ? <AdminBadge tone="warning">Invitation sent</AdminBadge> : person.active ? null : <AdminBadge>Inactive</AdminBadge>;

const request = async <T,>(path:string, options:RequestInit={}) => {
  const token=getAuthToken(); const response=await fetch(`${API_BASE_URL}${path}`, {...options, headers:{"Content-Type":"application/json",...(token?{Authorization:`Bearer ${token}`}:{ }),...options.headers}});
  const body=await response.json().catch(()=>null); if(!response.ok) throw new Error(body?.error||body?.message||"Something went wrong. Try again."); return body as T;
};

/** One employee, in a panel beside the list. On phones it opens from the bottom. */
function StaffDetails({ person, today, phone, onChanged, onClose }: { person: Staff; today: string; phone: boolean; onChanged: () => Promise<void>; onClose: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [allChanges, setAllChanges] = useState(false);
  const [newPhone, setNewPhone] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState("");
  const name = `${person.firstName} ${person.lastName}`;
  const now = todayText(person, today);
  const changes = comingChanges(person, today);
  const email = <a href={`mailto:${person.email}`} className="inline-block hover:underline max-sm:-mb-3 max-sm:pb-3 max-sm:pt-1.5">{person.email}</a>;

  const toggle = async () => {
    if (person.active && !(await confirmAction({ title: `Deactivate ${name}?`, description: "They will no longer be able to sign in to the employee page. You can activate them again at any time.", confirmLabel: "Deactivate", danger: true }))) return;
    setSaving(true); setError("");
    try {
      await request(`/api/admin/staff/${person.id}`, { method: "PUT", body: JSON.stringify({ active: !person.active }) });
      await onChanged();
    } catch (e) { setError(message(e, "The employee could not be updated.")); } finally { setSaving(false); }
  };

  const savePhone = async (event: FormEvent) => {
    event.preventDefault();
    if (!validPhone(newPhone ?? "")) { setPhoneError("Enter a 10-digit phone number."); return; }
    setSaving(true); setPhoneError("");
    try {
      await request(`/api/admin/staff/${person.id}`, { method: "PUT", body: JSON.stringify({ phone: newPhone?.trim() }) });
      await onChanged();
      setNewPhone(null);
    } catch (e) { setPhoneError(message(e, "The phone number could not be saved.")); } finally { setSaving(false); }
  };
  const editPhone = () => { setPhoneError(""); setNewPhone(person.phone ?? ""); };

  return <AdminDialog drawer={!phone} size="md" title={name} busy={saving} onClose={onClose}>
    {person.status === "PENDING" || !person.active ? <p className="mb-1"><StaffBadge person={person} /></p> : null}
    <AdminLine icon={<Clock className="text-soft" aria-hidden="true" />}>
      <p className={now.working ? "font-medium" : "text-soft"}>{now.main}</p>
      {now.more && <p className="text-soft">{now.more}</p>}
    </AdminLine>
    <AdminLine icon={person.phone ? <Phone className="text-soft" aria-hidden="true" /> : <Mail className="text-soft" aria-hidden="true" />}>
      {person.phone ? <>
        <p className="font-medium">
          <a href={`tel:${person.phone}`} className="inline-block hover:underline max-sm:-my-3 max-sm:py-3">{person.phone}</a>
          <a href={smsLink(person.phone)} aria-label={`Text ${name}`} className="admin-text-action -my-1.5 ml-2.5 text-sm font-normal max-sm:-my-3">Text</a>
          {newPhone === null && <button type="button" onClick={editPhone} aria-label={`Change ${name}’s phone number`} className="admin-text-action -my-1.5 ml-2.5 text-sm font-normal max-sm:-my-3">Change</button>}
        </p>
        <p className="text-soft">{email}</p>
      </> : <>
        <p className="font-medium">{email}</p>
        {newPhone === null && <p className="text-soft">No phone number, so they only get emails. <button type="button" onClick={editPhone} className="admin-text-action -my-1.5 text-sm font-normal max-sm:-my-3">Add one</button></p>}
      </>}
      {newPhone !== null && <form onSubmit={savePhone} className="mt-2 space-y-2">
        <AdminField label="Phone" hint={TEXTS_HINT} error={phoneError || undefined}><input type="tel" autoComplete="off" autoFocus value={newPhone} onChange={event => setNewPhone(event.target.value)} className="admin-input" /></AdminField>
        <div className="flex gap-2"><AdminButton type="button" disabled={saving} onClick={() => setNewPhone(null)}>Cancel</AdminButton><AdminButton type="submit" variant="primary" loading={saving}>Save</AdminButton></div>
      </form>}
    </AdminLine>

    <section className="mt-2 border-t border-line pt-4">
      <h3 className="admin-subtitle">Usual week</h3>
      <p className="text-soft">Employees set their own hours.</p>
      <dl className="mt-1.5">{DAYS.map((day, index) => {
        const hours = usualHours(person, index + 1);
        return <div key={day} className="flex justify-between gap-4 py-1.5"><dt>{day}</dt><dd className={cn("text-right", !hours.length && "text-soft")}>{hours.length ? hoursText(hours) : "Off"}</dd></div>;
      })}</dl>
    </section>

    <section className="mt-3 border-t border-line pt-4">
      <h3 className="admin-subtitle">Coming changes</h3>
      {changes.length ? <ul className="mt-1">{(allChanges ? changes : changes.slice(0, FEW_CHANGES)).map(change => <li key={change.key} className="py-1.5">
        <div className="flex justify-between gap-4"><span>{changeText(change, today)}</span><span className={cn("text-right", !change.hours.length && "text-soft")}>{change.hours.length ? hoursText(change.hours) : "Off"}</span></div>
        {change.note && <p className="text-soft [overflow-wrap:anywhere]">{change.note}</p>}
      </li>)}</ul> : <p className="mt-1 text-soft">No changes or time off planned.</p>}
      {!allChanges && changes.length > FEW_CHANGES && <button type="button" className="admin-text-action" onClick={() => setAllChanges(true)}>Show all {changes.length}</button>}
    </section>

    <div className="mt-3 border-t border-line pt-3">
      {error && <AdminAlert tone="error" className="mb-2">{error}</AdminAlert>}
      <button type="button" disabled={saving} onClick={() => void toggle()} className={cn("admin-text-action disabled:opacity-60", person.active && "!text-error")}>{saving ? "Saving…" : person.active ? "Deactivate employee" : "Activate employee"}</button>
    </div>
  </AdminDialog>;
}

export default function StaffManagement() {
  const phone = usePhone();
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [viewingId, setViewingId] = useState<number | null>(null);
  const [inviting, setInviting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const [form, setForm] = useState(NEW_EMPLOYEE);
  const today = salonToday();
  const viewing = staff.find(person => person.id === viewingId);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setStaff(await request<Staff[]>("/api/admin/staff")); } catch (e) { setError(message(e, "Employees could not be loaded.")); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true); setInviteError("");
    try {
      await request("/api/admin/staff", { method: "POST", body: JSON.stringify(form) });
      setInviting(false); setForm(NEW_EMPLOYEE); await load();
    } catch (e) { setInviteError(message(e, "The invitation could not be sent.")); } finally { setSaving(false); }
  };
  const text = (field: keyof typeof form) => ({ value: form[field], onChange: (event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [field]: event.target.value }), autoComplete: "off", className: "admin-input" });
  const invite = <AdminButton variant="primary" onClick={() => { setInviteError(""); setInviting(true); }}><Plus />Invite employee</AdminButton>;

  const row = (person: Staff) => {
    const now = todayText(person, today);
    return <li key={person.id} className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_auto] items-center gap-5 px-5 py-[0.8125rem]">
      <div className="min-w-0">
        <h2 className="flex flex-wrap items-center gap-x-2 text-base font-semibold leading-[1.375rem] [overflow-wrap:anywhere]">{person.firstName} {person.lastName}<StaffBadge person={person} /></h2>
        <a href={person.phone ? `tel:${person.phone}` : `mailto:${person.email}`} className="block w-fit max-w-full truncate text-soft hover:underline">{person.phone || person.email}</a>
      </div>
      <div className="min-w-0"><p className={now.working ? "font-medium" : "text-soft"}>{now.main}</p>{now.more && <p className="text-soft">{now.more}</p>}</div>
      <AdminButton aria-label={`Details for ${person.firstName} ${person.lastName}`} onClick={() => setViewingId(person.id)}>Details</AdminButton>
    </li>;
  };
  const card = (person: Staff) => {
    const now = todayText(person, today);
    return <article key={person.id} className="admin-card admin-tap-card">
      <button type="button" onClick={() => setViewingId(person.id)} className="admin-tap-card-open">
        <span className="flex items-center justify-between gap-3 text-base font-semibold"><span className="flex min-w-0 items-center gap-2"><span className="truncate">{person.firstName} {person.lastName}</span><StaffBadge person={person} /></span><ChevronRight className="size-[1.125rem] shrink-0 text-faint" aria-hidden="true" /></span>
        <span className={cn("block", now.working ? "font-medium" : "text-soft")}>{now.main}</span>
        {now.more && <span className="block text-soft">{now.more}</span>}
      </button>
    </article>;
  };

  return <AdminPage className={cn(phone && "admin-page-phone")}>
    {phone ? <div className="flex justify-end"><h1 className="sr-only">Employees</h1>{invite}</div> : <AdminPageHeader title="Employees" actions={invite} />}
    {error && (staff.length ? <AdminAlert tone="error">{error}</AdminAlert> : <AdminLoadError onRetry={() => void load()}>{error}</AdminLoadError>)}
    {staff.length ? <div aria-busy={loading}>{phone ? <div className="space-y-2">{staff.map(card)}</div> : <AdminCard><ul className="divide-y divide-line">{staff.map(row)}</ul></AdminCard>}</div>
      : !error && <AdminCard>{loading ? <AdminLoading label="Loading employees…" /> : <AdminEmptyState icon={<UserRound />} title="No employees yet" description="Invite an employee so they can set their own hours." />}</AdminCard>}

    {viewing && <StaffDetails key={viewing.id} person={viewing} today={today} phone={phone} onChanged={load} onClose={() => setViewingId(null)} />}

    {inviting && <AdminDialog title="Invite employee" description="They will get an email with a link to create their password." busy={saving} onClose={() => setInviting(false)} onSubmit={submit} bodyClassName="grid gap-4 sm:grid-cols-2" footer={<>
      <AdminButton type="button" disabled={saving} onClick={() => setInviting(false)}>Cancel</AdminButton>
      <AdminButton type="submit" variant="primary" loading={saving}>Send invitation</AdminButton>
    </>}>
      {inviteError && <AdminAlert tone="error" className="sm:col-span-2">{inviteError}</AdminAlert>}
      <AdminField label="First name" required><input required {...text("firstName")} /></AdminField>
      <AdminField label="Last name" required><input required {...text("lastName")} /></AdminField>
      <AdminField label="Email" required className="sm:col-span-2"><input required type="email" {...text("email")} /></AdminField>
      <AdminField label="Phone" optional hint={TEXTS_HINT} className="sm:col-span-2"><input type="tel" {...text("phone")} /></AdminField>
      <RequiredNote />
    </AdminDialog>}
  </AdminPage>;
}
