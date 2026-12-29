"use client";
import {FormEvent,useEffect,useMemo,useState} from "react";
import {authApi} from "@/lib/api/auth";import {API_BASE_URL} from "@/lib/config/api";import {getAuthToken} from "@/lib/utils/auth";
import StaffMonthlyCalendar from "@/components/StaffMonthlyCalendar";
import {CalendarDays,LogOut,Plus,Repeat2,Trash2} from "lucide-react";
import {AuthLayout} from "@/app/admin/components/AuthLayout";
import {AdminAlert,AdminButton,AdminCard,AdminCardHeader,AdminDialog,AdminEmptyState,AdminField,AdminIconButton,AdminLoading,AdminPage,AdminPageHeader,AdminPasswordInput,AdminStat,AdminTabs,RequiredNote,StatusBadge,confirmAction} from "@/components/admin/AdminUI";
import {formatSalonDate,formatSalonDateTime,formatSalonTime} from "@/lib/admin-format";
type Window={dayOfWeek:number;startTime:string;endTime:string};type Off={id:number;startsAt:string;endsAt:string;note?:string};type Override={id:number;date:string;available:boolean;startTime?:string;endTime?:string;note?:string};type Profile={firstName:string;lastName:string;email:string;availability:Window[];timeOff:Off[];dateOverrides:Override[]};type Appt={id:number;appointmentDateTime:string;customer:{firstName:string;lastName:string};service?:{name:string};selectedService?:string;status:string};
const DAYS=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const call=async<T,>(path:string,options:RequestInit={})=>{const token=getAuthToken(),res=await fetch(`${API_BASE_URL}${path}`,{...options,headers:{"Content-Type":"application/json",...(token?{Authorization:`Bearer ${token}`}:{ }),...options.headers}}),body=await res.json().catch(()=>null);if(!res.ok)throw new Error(body?.error||body?.message||"Something went wrong. Try again.");return body as T};
const date=(v:string)=>new Date(v.endsWith("Z")?v:`${v}Z`);
export default function StaffPage(){
 const[checking,setChecking]=useState(true),[signedIn,setSignedIn]=useState(false),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[error,setError]=useState(""),[notice,setNotice]=useState(""),[saving,setSaving]=useState(false),[offOpen,setOffOpen]=useState(false),[view,setView]=useState<"weekly"|"monthly">("weekly");const[profile,setProfile]=useState<Profile|null>(null),[appointments,setAppointments]=useState<Appt[]>([]),[windows,setWindows]=useState<Window[]>([]),[absence,setAbsence]=useState({startsAt:"",endsAt:"",note:""});
 const load=async()=>{const[p,a]=await Promise.all([call<Profile>("/api/staff/me"),call<Appt[]>("/api/staff/me/appointments")]);setProfile(p);setWindows(p.availability);setAppointments(a)};
 useEffect(()=>{authApi.session().then(s=>{if(s.admin.role!=="ROLE_EMPLOYEE")throw Error();setSignedIn(true);return load()}).catch(()=>setSignedIn(false)).finally(()=>setChecking(false))},[]);
 const login=async(e:FormEvent)=>{e.preventDefault();setError("");try{const r=await authApi.login({email,password,rememberDevice:true});if(r.admin.role!=="ROLE_EMPLOYEE"){await authApi.logout();throw Error("This page is for employee accounts.")}setSignedIn(true);await load()}catch(e){setError(e instanceof Error?e.message:"You could not be signed in. Try again.")}};
 const ranges=(d:number)=>windows.filter(w=>w.dayOfWeek===d);const toggle=(d:number,on:boolean)=>setWindows(w=>on?[...w,{dayOfWeek:d,startTime:"09:00",endTime:"17:00"}]:w.filter(x=>x.dayOfWeek!==d));
 const update=(d:number,pos:number,key:"startTime"|"endTime",value:string)=>{let n=-1;setWindows(w=>w.map(x=>{if(x.dayOfWeek!==d)return x;n++;return n===pos?{...x,[key]:value}:x}))};
 const remove=(d:number,pos:number)=>{let n=-1;setWindows(w=>w.filter(x=>{if(x.dayOfWeek!==d)return true;n++;return n!==pos}))};
 const save=async()=>{setSaving(true);setError("");setNotice("");try{const p=await call<Profile>("/api/staff/me/availability",{method:"PUT",body:JSON.stringify({windows})});setProfile(p);setWindows(p.availability);setNotice("Availability saved.")}catch(e){setError(e instanceof Error?e.message:"Your changes could not be saved. Try again.") }finally{setSaving(false)}};
 const addOff=async(e:FormEvent)=>{e.preventDefault();setSaving(true);try{setProfile(await call<Profile>("/api/staff/me/time-off",{method:"POST",body:JSON.stringify(absence)}));setAbsence({startsAt:"",endsAt:"",note:""});setOffOpen(false);setNotice("Time off added.")}catch(e){setError(e instanceof Error?e.message:"Your changes could not be saved. Try again.") }finally{setSaving(false)}};
 const deleteOff=async(id:number)=>{if(!(await confirmAction({title:"Remove this time off?",description:"You will be available again on these dates.",confirmLabel:"Remove",danger:true})))return;setError("");setNotice("");try{setProfile(await call<Profile>(`/api/staff/me/time-off/${id}`,{method:"DELETE"}));setNotice("Time off removed.")}catch(e){setError(e instanceof Error?e.message:"Time off could not be removed.")}};
 const summary=useMemo(()=>{const now=new Date(),end=new Date(now);end.setDate(now.getDate()+7);const list=appointments.filter(a=>date(a.appointmentDateTime)>=now);return{today:list.filter(a=>date(a.appointmentDateTime).toDateString()===now.toDateString()).length,week:list.filter(a=>date(a.appointmentDateTime)<=end).length,next:list[0],list:list.slice(0,4)}},[appointments]);
 if(checking)return <AdminLoading className="min-h-dvh"/>;
 if(!signedIn)return <AuthLayout title="Employee sign in" description="See your appointments and set your hours.">
  {error&&<AdminAlert tone="error">{error}</AdminAlert>}
  <form onSubmit={login} className="space-y-4">
   <AdminField label="Email"><input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} className="admin-input"/></AdminField>
   <AdminField label="Password"><AdminPasswordInput required autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></AdminField>
   <AdminButton type="submit" variant="primary" className="w-full">Sign in</AdminButton>
  </form>
 </AuthLayout>;
 return <div className="min-h-dvh bg-canvas text-ink">
  <div className="border-b border-line bg-surface"><div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8"><span className="font-semibold">AH Braiding</span><AdminButton variant="ghost" onClick={async()=>{await authApi.logout();setSignedIn(false)}}><LogOut/>Sign out</AdminButton></div></div>
  <AdminPage>
   <AdminPageHeader title={`Hello, ${profile?.firstName??""}`} description="Set your hours and see your appointments."/>
   <section aria-label="Your appointments" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:gap-4">
    <AdminStat label="Appointments today" value={summary.today}/>
    <AdminStat label="Next 7 days" value={summary.week}/>
    <div className="max-sm:col-span-2 *:h-full"><AdminStat label="Next appointment" value={summary.next?formatSalonTime(summary.next.appointmentDateTime):"None"} note={summary.next&&formatSalonDate(summary.next.appointmentDateTime)}/></div>
   </section>
   {(error||notice)&&<AdminAlert tone={error?"error":"success"}>{error||notice}</AdminAlert>}
   <AdminTabs label="Availability" value={view} onChange={setView} tabs={[{value:"weekly",label:"Weekly hours",icon:<Repeat2/>},{value:"monthly",label:"Monthly calendar",icon:<CalendarDays/>}]}/>
   {view==="monthly"&&profile&&<StaffMonthlyCalendar profile={profile} appointments={appointments} onChange={setProfile}/>}
   {view==="weekly"&&<div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
    <AdminCard>
     <AdminCardHeader title="Weekly hours" description="The hours you normally work." actions={<AdminButton variant="primary" onClick={()=>void save()} loading={saving}>{saving?"Saving…":"Save changes"}</AdminButton>}/>
     <ul className="divide-y divide-line">{DAYS.map((day,i)=>{const d=i+1,r=ranges(d),on=r.length>0;return <li key={day} className="grid grid-cols-1 gap-x-3 px-4 py-2.5 sm:grid-cols-[8.5rem_1fr_auto] sm:items-start sm:px-5">
      <label className="flex min-h-10 cursor-pointer items-center gap-3 font-medium"><input type="checkbox" checked={on} onChange={e=>toggle(d,e.target.checked)}/>{day}</label>
      {on?<div className="space-y-2">{r.map((x,p)=><div key={p} className="flex items-center gap-2"><input aria-label={`${day} start`} type="time" value={x.startTime} onChange={e=>update(d,p,"startTime",e.target.value)} className="admin-input min-w-0 flex-1"/><span className="text-faint">to</span><input aria-label={`${day} end`} type="time" value={x.endTime} onChange={e=>update(d,p,"endTime",e.target.value)} className="admin-input min-w-0 flex-1"/>{r.length>1&&<AdminIconButton label={`Remove these ${day} hours`} ghost onClick={()=>remove(d,p)}><Trash2/></AdminIconButton>}</div>)}</div>:<p className="text-faint sm:py-2.5">Not available</p>}
      {on&&<AdminButton variant="ghost" onClick={()=>setWindows(w=>[...w,{dayOfWeek:d,startTime:"09:00",endTime:"17:00"}])} className="justify-self-start max-sm:mt-1"><Plus/>Add hours</AdminButton>}
     </li>})}</ul>
    </AdminCard>
    <div className="space-y-5">
     <AdminCard>
      <AdminCardHeader title="Upcoming appointments"/>
      {summary.list.length?<ul className="divide-y divide-line">{summary.list.map(a=><li key={a.id} className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5"><div className="min-w-0"><p className="truncate font-medium">{a.service?.name||a.selectedService||"Appointment"}</p><p className="text-soft">{a.customer.firstName} {a.customer.lastName}</p><p className="admin-meta mt-0.5">{formatSalonDateTime(a.appointmentDateTime)}</p></div><StatusBadge status={a.status}/></li>)}</ul>:<AdminEmptyState title="No upcoming appointments" description="Appointments assigned to you will appear here."/>}
     </AdminCard>
     <AdminCard>
      <AdminCardHeader title="Time off" description="Dates when you cannot work." actions={<AdminButton onClick={()=>{setError("");setOffOpen(true)}}><Plus/>Add time off</AdminButton>}/>
      {profile?.timeOff.length?<ul className="divide-y divide-line">{profile.timeOff.map(o=><li key={o.id} className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5"><div><p className="font-medium">{o.note||"Not available"}</p><p className="admin-meta mt-0.5">{formatSalonDateTime(o.startsAt)} to {formatSalonDateTime(o.endsAt)}</p></div><AdminIconButton label="Remove time off" ghost size="sm" onClick={()=>void deleteOff(o.id)}><Trash2/></AdminIconButton></li>)}</ul>:<p className="admin-card-body text-soft">No time off planned.</p>}
     </AdminCard>
    </div>
   </div>}
  </AdminPage>
  {offOpen&&<AdminDialog title="Add time off" busy={saving} onClose={()=>setOffOpen(false)} onSubmit={addOff} bodyClassName="grid grid-cols-1 gap-4 sm:grid-cols-2" footer={<><AdminButton type="button" disabled={saving} onClick={()=>setOffOpen(false)}>Cancel</AdminButton><AdminButton type="submit" variant="primary" loading={saving}>Add time off</AdminButton></>}>
   {error&&<AdminAlert tone="error" className="sm:col-span-2">{error}</AdminAlert>}
   <AdminField label="Starts" required><input required type="datetime-local" value={absence.startsAt} onChange={e=>setAbsence({...absence,startsAt:e.target.value})} className="admin-input"/></AdminField>
   <AdminField label="Ends" required><input required type="datetime-local" value={absence.endsAt} onChange={e=>setAbsence({...absence,endsAt:e.target.value})} className="admin-input"/></AdminField>
   <AdminField label="Reason" optional className="sm:col-span-2"><input value={absence.note} onChange={e=>setAbsence({...absence,note:e.target.value})} className="admin-input"/></AdminField>
   <RequiredNote/>
  </AdminDialog>}
 </div>;
}
