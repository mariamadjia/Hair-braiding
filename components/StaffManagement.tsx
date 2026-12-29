"use client";

import { FormEvent, useEffect, useState } from "react";
import { API_BASE_URL } from "@/lib/config/api";
import { getAuthToken } from "@/lib/utils/auth";
import { CalendarDays, Plus, UserRound } from "lucide-react";
import { AdminAlert, AdminBadge, AdminButton, AdminCard, AdminDialog, AdminEmptyState, AdminField, AdminLoadError, AdminLoading, AdminPage, AdminPageHeader, RequiredNote, confirmAction } from "@/components/admin/AdminUI";
import { formatSalonDateTime } from "@/lib/admin-format";

type Staff = { id:number; firstName:string; lastName:string; email:string; phone?:string; status:string; active:boolean; serviceIds:number[]; serviceNames:string[]; availability:{dayOfWeek:number;startTime:string;endTime:string}[]; timeOff:{id:number;startsAt:string;endsAt:string;note?:string}[]; dateOverrides:{id:number;date:string;available:boolean;startTime?:string;endTime?:string;note?:string}[] };
const DAYS=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const displayTime=(value?:string)=>value?new Date(`2000-01-01T${value.slice(0,5)}:00`).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"}):"";
const displayDate=(value:string)=>new Date(`${value}T12:00:00`).toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"});

const request = async <T,>(path:string, options:RequestInit={}) => {
  const token=getAuthToken(); const response=await fetch(`${API_BASE_URL}${path}`, {...options, headers:{"Content-Type":"application/json",...(token?{Authorization:`Bearer ${token}`}:{ }),...options.headers}});
  const body=await response.json().catch(()=>null); if(!response.ok) throw new Error(body?.error||body?.message||"Something went wrong. Try again."); return body as T;
};

export default function StaffManagement(){
  const [staff,setStaff]=useState<Staff[]>([]); const [loading,setLoading]=useState(true); const [open,setOpen]=useState(false); const [viewing,setViewing]=useState<Staff|null>(null); const [saving,setSaving]=useState(false); const [error,setError]=useState("");
  const [form,setForm]=useState({firstName:"",lastName:"",email:"",phone:""});
  const load=async()=>{ setLoading(true); setError(""); try { setStaff(await request<Staff[]>("/api/admin/staff")); } catch(e){setError(e instanceof Error?e.message:"Employees could not be loaded.");} finally{setLoading(false);} };
  useEffect(()=>{void load();},[]);
  const submit=async(e:FormEvent)=>{e.preventDefault();setSaving(true);setError("");try{await request("/api/admin/staff",{method:"POST",body:JSON.stringify(form)});setOpen(false);setForm({firstName:"",lastName:"",email:"",phone:""});await load();}catch(e){setError(e instanceof Error?e.message:"The invitation could not be sent.");}finally{setSaving(false);}};
  const toggle=async(person:Staff)=>{if(person.active&&!(await confirmAction({title:`Deactivate ${person.firstName} ${person.lastName}?`,description:"They will no longer be able to sign in to the employee page. You can activate them again at any time.",confirmLabel:"Deactivate",danger:true})))return;try{await request(`/api/admin/staff/${person.id}`,{method:"PUT",body:JSON.stringify({active:!person.active})});await load();}catch(e){setError(e instanceof Error?e.message:"The employee could not be updated.");}};
  const invite=()=>{setError("");setOpen(true);};
  const text=(field:keyof typeof form)=>({value:form[field],onChange:(e:React.ChangeEvent<HTMLInputElement>)=>setForm({...form,[field]:e.target.value}),autoComplete:"off",className:"admin-input"});

  return <AdminPage>
    <AdminPageHeader title="Employees" description="Invite employees and see when they are available." actions={<AdminButton variant="primary" onClick={invite}><Plus />Invite employee</AdminButton>} />
    {error && !open && (staff.length ? <AdminAlert tone="error">{error}</AdminAlert> : <AdminLoadError onRetry={() => { setError(""); void load(); }}>{error}</AdminLoadError>)}
    {(staff.length > 0 || loading || !error || open) && <AdminCard>
      {loading && staff.length === 0 ? <AdminLoading label="Loading employees…" />
        : staff.length === 0 ? <AdminEmptyState icon={<UserRound />} title="No employees yet" description="Invite an employee so they can set their own hours." />
        : <ul className="divide-y divide-line">{staff.map(person => (
          <li key={person.id} className="grid gap-3 px-4 py-3.5 sm:grid-cols-[1fr_auto] sm:items-center sm:px-5">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 font-medium">{person.firstName} {person.lastName}<AdminBadge tone={person.status === "PENDING" ? "warning" : person.active ? "success" : "neutral"}>{person.status === "PENDING" ? "Invitation sent" : person.active ? "Active" : "Inactive"}</AdminBadge></p>
              <p className="truncate text-soft">{person.email}</p>
            </div>
            <div className="flex flex-wrap gap-2 sm:justify-end">
              <AdminButton size="sm" onClick={() => setViewing(person)}><CalendarDays />View availability</AdminButton>
              <AdminButton size="sm" variant={person.active ? "danger" : "secondary"} onClick={() => void toggle(person)}>{person.active ? "Deactivate" : "Activate"}</AdminButton>
            </div>
          </li>
        ))}</ul>}
    </AdminCard>}

    {viewing && <AdminDialog size="lg" title={`${viewing.firstName} ${viewing.lastName}’s availability`} description="Set by the employee. You can view it here but not change it." onClose={() => setViewing(null)} bodyClassName="grid gap-6 md:grid-cols-2">
      <section>
        <h3 className="admin-subtitle">Weekly hours</h3>
        <dl className="mt-1 divide-y divide-line">{DAYS.map((day, index) => {
          const windows = viewing.availability.filter(item => item.dayOfWeek === index + 1);
          return <div key={day} className="flex justify-between gap-4 py-2.5"><dt>{day}</dt><dd className={windows.length ? "text-right" : "text-faint"}>{windows.length ? windows.map(item => `${displayTime(item.startTime)}–${displayTime(item.endTime)}`).join(", ") : "Not available"}</dd></div>;
        })}</dl>
      </section>
      <div className="space-y-6">
        <section>
          <h3 className="admin-subtitle">Changes on single days</h3>
          {viewing.dateOverrides.length ? <ul className="mt-1 divide-y divide-line">{viewing.dateOverrides.slice(0, 12).map(item => <li key={item.id} className="py-2.5"><div className="flex justify-between gap-3"><span>{displayDate(item.date)}</span><span className={item.available ? "" : "text-faint"}>{item.available ? `${displayTime(item.startTime)}–${displayTime(item.endTime)}` : "Not available"}</span></div>{item.note && <p className="admin-meta mt-0.5">{item.note}</p>}</li>)}</ul> : <p className="mt-1 text-soft">None.</p>}
        </section>
        <section>
          <h3 className="admin-subtitle">Time off</h3>
          {viewing.timeOff.length ? <ul className="mt-1 divide-y divide-line">{viewing.timeOff.map(item => <li key={item.id} className="py-2.5"><p>{item.note || "Not available"}</p><p className="admin-meta mt-0.5">{formatSalonDateTime(item.startsAt)} to {formatSalonDateTime(item.endsAt)}</p></li>)}</ul> : <p className="mt-1 text-soft">None planned.</p>}
        </section>
      </div>
    </AdminDialog>}

    {open && <AdminDialog title="Invite employee" description="They will get an email with a link to create their password." busy={saving} onClose={() => setOpen(false)} onSubmit={submit} bodyClassName="grid gap-4 sm:grid-cols-2" footer={<>
      <AdminButton type="button" disabled={saving} onClick={() => setOpen(false)}>Cancel</AdminButton>
      <AdminButton type="submit" variant="primary" loading={saving}>Send invitation</AdminButton>
    </>}>
      {error && <AdminAlert tone="error" className="sm:col-span-2">{error}</AdminAlert>}
      <AdminField label="First name" required><input required {...text("firstName")} /></AdminField>
      <AdminField label="Last name" required><input required {...text("lastName")} /></AdminField>
      <AdminField label="Email" required className="sm:col-span-2"><input required type="email" {...text("email")} /></AdminField>
      <AdminField label="Phone" optional className="sm:col-span-2"><input type="tel" {...text("phone")} /></AdminField>
      <RequiredNote />
    </AdminDialog>}
  </AdminPage>;
}
