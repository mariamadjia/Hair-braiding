"use client";
import {useEffect,useMemo,useRef,useState} from "react";import {ChevronLeft,ChevronRight,Trash2} from "lucide-react";import {AdminAlert,AdminBadge,AdminButton,AdminCard,AdminDialog,AdminField,AdminIconButton,AdminSwitch,confirmDiscard} from "@/components/admin/AdminUI";import {cn} from "@/lib/utils";import {plural} from "@/lib/admin-format";import {API_BASE_URL} from "@/lib/config/api";import {getAuthToken} from "@/lib/utils/auth";
type Override={id:number;date:string;available:boolean;startTime?:string;endTime?:string;note?:string};type Profile={dateOverrides:Override[];availability:{dayOfWeek:number;startTime:string;endTime:string}[]};type Range={startTime:string;endTime:string};type Appointment={appointmentDateTime:string};type ApplyMode="date"|"weekday";
const key=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const compactTime=(value?:string)=>value?new Date(`2000-01-01T${value.slice(0,5)}:00`).toLocaleTimeString("en-US",{hour:"numeric"}):"";
export default function StaffMonthlyCalendar({profile,appointments,onChange}:{profile:Profile;appointments:Appointment[];onChange:(p:any)=>void}){
 const initialized=useRef(false);
 const[month,setMonth]=useState(()=>new Date(new Date().getFullYear(),new Date().getMonth(),1)),[selected,setSelected]=useState(()=>key(new Date())),[available,setAvailable]=useState(true),[ranges,setRanges]=useState<Range[]>([{startTime:"09:00",endTime:"17:00"}]),[note,setNote]=useState(""),[applyMode,setApplyMode]=useState<ApplyMode>("date"),[saving,setSaving]=useState(false),[dirty,setDirty]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[mobileEditorOpen,setMobileEditorOpen]=useState(false);
 const cells=useMemo(()=>{const offset=month.getDay(),start=new Date(month);start.setDate(1-offset);return Array.from({length:42},(_,i)=>{const d=new Date(start);d.setDate(start.getDate()+i);return d})},[month]);
 const choose=async(d:Date,openEditor=true)=>{if(dirty&&!(await confirmDiscard("your changes to this date")))return;const k=key(d),found=profile.dateOverrides.filter(x=>x.date===k),working=found.filter(x=>x.available),day=d.getDay()===0?7:d.getDay(),weekly=profile.availability.filter(x=>x.dayOfWeek===day);setSelected(k);setAvailable(found.length?working.length>0:weekly.length>0);setRanges(working.length?working.map(x=>({startTime:x.startTime?.slice(0,5)||"09:00",endTime:x.endTime?.slice(0,5)||"17:00"})):weekly.length?weekly.map(x=>({startTime:x.startTime.slice(0,5),endTime:x.endTime.slice(0,5)})):[{startTime:"09:00",endTime:"17:00"}]);setNote(found[0]?.note||"");setApplyMode("date");setDirty(false);setError("");setNotice("");if(openEditor&&!window.matchMedia("(min-width: 80rem)").matches)setMobileEditorOpen(true)};
 useEffect(()=>{if(!initialized.current){initialized.current=true;void choose(new Date(),false)}},[]);
 const changeMonth=async(offset:number)=>{if(dirty&&!(await confirmDiscard("your changes to this date")))return;setDirty(false);setMonth(new Date(month.getFullYear(),month.getMonth()+offset,1))};
 const request=async(method:string,path:string,body?:unknown)=>{const token=getAuthToken(),res=await fetch(`${API_BASE_URL}${path}`,{method,headers:{"Content-Type":"application/json",...(token?{Authorization:`Bearer ${token}`}:{})},body:body?JSON.stringify(body):undefined}),data=await res.json().catch(()=>null);if(!res.ok)throw Error(data?.error||data?.message||"Your hours could not be saved. Try again.");return data};
 const targets=()=>{if(applyMode==="date")return[selected];const picked=new Date(`${selected}T12:00:00`),result:string[]=[];for(let d=1;d<=new Date(picked.getFullYear(),picked.getMonth()+1,0).getDate();d++){const candidate=new Date(picked.getFullYear(),picked.getMonth(),d);if(candidate.getDay()===picked.getDay())result.push(key(candidate))}return result};
 const save=async()=>{setSaving(true);setError("");setNotice("");try{let latest:any=profile;for(const target of targets())latest=await request("PUT","/api/staff/me/date-overrides",{date:target,available,windows:available?ranges:[],note});onChange(latest);setDirty(false);setNotice(applyMode==="date"?"Date saved.":"All matching weekdays saved.")}catch(e){setError(e instanceof Error?e.message:"Your hours could not be saved. Try again.")}finally{setSaving(false)}};
 const restore=async()=>{setSaving(true);setError("");try{const updated=await request("DELETE",`/api/staff/me/date-overrides/${selected}`);onChange(updated);const day=selectedDate.getDay()===0?7:selectedDate.getDay(),weekly=profile.availability.filter(x=>x.dayOfWeek===day);setAvailable(weekly.length>0);setRanges(weekly.length?weekly.map(x=>({startTime:x.startTime.slice(0,5),endTime:x.endTime.slice(0,5)})):[{startTime:"09:00",endTime:"17:00"}]);setNote("");setDirty(false);setNotice("Regular weekly hours restored.")}catch(e){setError(e instanceof Error?e.message:"Your weekly hours could not be restored. Try again.")}finally{setSaving(false)}};
 const selectedDate=new Date(`${selected}T12:00:00`);const appointmentCount=(k:string)=>appointments.filter(a=>a.appointmentDateTime.slice(0,10)===k).length;
 const dateLabel=selectedDate.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"}),booked=appointmentCount(selected);
 const change=(next:boolean)=>{setAvailable(next);setDirty(true)};
 const editorBody=<div className="space-y-4">
  {booked>0&&<AdminAlert tone="warning">You have {plural(booked,"appointment")} on this date. Your hours must still cover {booked===1?"it":"them"}.</AdminAlert>}
  <div className="flex items-center justify-between gap-3"><span className="font-medium">Available to work</span><AdminSwitch checked={available} onChange={change} label="Available to work"/></div>
  {available&&<div className="space-y-3">{ranges.map((r,i)=><div key={i} className="flex items-end gap-2">
   <AdminField label="Start" className="flex-1"><input type="time" value={r.startTime} onChange={e=>setRanges(x=>x.map((v,n)=>n===i?{...v,startTime:e.target.value}:v))} className="admin-input"/></AdminField>
   <AdminField label="End" className="flex-1"><input type="time" value={r.endTime} onChange={e=>setRanges(x=>x.map((v,n)=>n===i?{...v,endTime:e.target.value}:v))} className="admin-input"/></AdminField>
   {ranges.length>1&&<AdminIconButton label="Remove these hours" ghost onClick={()=>{setRanges(x=>x.filter((_,n)=>n!==i));setDirty(true)}}><Trash2/></AdminIconButton>}
  </div>)}</div>}
  <AdminField label="Note" optional><input value={note} onChange={e=>setNote(e.target.value)} className="admin-input"/></AdminField>
  <fieldset><legend className="admin-label">Use these hours for</legend>
   <label className="flex min-h-9 cursor-pointer items-center gap-3"><input type="radio" name="apply" checked={applyMode==="date"} onChange={()=>setApplyMode("date")}/>This date only</label>
   <label className="flex min-h-9 cursor-pointer items-center gap-3"><input type="radio" name="apply" checked={applyMode==="weekday"} onChange={()=>setApplyMode("weekday")}/>Every {selectedDate.toLocaleDateString("en-US",{weekday:"long"})} in {selectedDate.toLocaleDateString("en-US",{month:"long"})}</label>
  </fieldset>
  {(error||notice)&&<AdminAlert tone={error?"error":"success"}>{error||notice}</AdminAlert>}
 </div>;
 const editorActions=<>
  {profile.dateOverrides.some(x=>x.date===selected)&&<AdminButton onClick={()=>void restore()} disabled={saving}>Use weekly hours</AdminButton>}
  <AdminButton variant="primary" onClick={()=>void save()} disabled={!dirty} loading={saving}>{saving?"Saving…":"Save changes"}</AdminButton>
 </>;
 return <div onInput={()=>setDirty(true)} className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
  <AdminCard>
   <div className="flex items-center justify-between gap-3 border-b border-line px-3 py-2 sm:px-4"><AdminIconButton label="Previous month" ghost onClick={()=>void changeMonth(-1)}><ChevronLeft/></AdminIconButton><h2 className="admin-section-title">{month.toLocaleDateString("en-US",{month:"long",year:"numeric"})}</h2><AdminIconButton label="Next month" ghost onClick={()=>void changeMonth(1)}><ChevronRight/></AdminIconButton></div>
   <div className="grid grid-cols-7 bg-line gap-px">
    {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d=><span key={d} className="bg-subtle py-2 text-center text-xs font-medium text-soft">{d}</span>)}
    {cells.map(d=>{const k=key(d),rules=profile.dateOverrides.filter(x=>x.date===k),other=d.getMonth()!==month.getMonth(),changed=rules.length>0,weekly=profile.availability.filter(x=>x.dayOfWeek===(d.getDay()===0?7:d.getDay())),hours=changed?rules.filter(x=>x.available):weekly,off=hours.length===0,today=k===key(new Date()),count=appointmentCount(k),closed=other||k<key(new Date()),label=off?"Not available":hours.map(x=>`${compactTime(x.startTime)}–${compactTime(x.endTime)}`).join(", ");
     return <button key={k} disabled={closed} aria-pressed={k===selected} aria-label={`${d.toLocaleDateString("en-US",{month:"long",day:"numeric"})}${closed?"":`, ${label}`}${count?`, ${plural(count,"appointment")}`:""}`} onClick={()=>void choose(d)} className={cn("flex min-h-14 flex-col items-center gap-1 p-1.5 sm:min-h-24 sm:items-start sm:p-2 sm:text-left",closed?"bg-subtle text-faint":"bg-surface hover:bg-subtle",k===selected&&"bg-selected outline-2 -outline-offset-2 outline-brand")}>
      <span className={cn("flex size-6 items-center justify-center rounded-full text-sm tabular-nums",today&&"bg-brand font-medium text-on-brand")}>{d.getDate()}</span>
      {!closed&&<><span className={cn("size-1.5 rounded-full sm:hidden",off?"bg-line-strong":changed?"bg-info":"bg-success")}/><span className={cn("hidden text-xs sm:block",off?"text-faint":changed?"text-info":"text-success")}>{label}</span></>}
      {count>0&&<span className="hidden text-xs text-soft sm:block">{plural(count,"appointment")}</span>}
     </button>})}
   </div>
   <ul className="admin-meta flex flex-wrap gap-x-4 gap-y-1 border-t border-line px-4 py-3">{[["bg-success","Weekly hours"],["bg-info","Changed for this day"],["bg-line-strong","Not available"]].map(([dot,text])=><li key={text} className="flex items-center gap-1.5"><span className={cn("size-1.5 rounded-full",dot)}/>{text}</li>)}</ul>
   <button onClick={()=>setMobileEditorOpen(true)} className="flex w-full items-center justify-between gap-3 border-t border-line px-4 py-3 text-left xl:hidden"><span className="font-medium">{dateLabel}</span><span className="text-soft underline underline-offset-2">Edit</span></button>
  </AdminCard>
  <AdminCard className="hidden xl:sticky xl:top-5 xl:block">
   <div className="admin-card-header"><h2 className="admin-section-title">{dateLabel}</h2><AdminBadge tone={available?"success":"neutral"}>{available?"Available":"Not available"}</AdminBadge></div>
   <div className="admin-card-body">{editorBody}<div className="mt-4 flex flex-wrap gap-2">{editorActions}</div></div>
  </AdminCard>
  {mobileEditorOpen&&<AdminDialog size="sm" title={dateLabel} busy={saving} onClose={()=>setMobileEditorOpen(false)} footer={editorActions}>{editorBody}</AdminDialog>}
 </div>;
}
