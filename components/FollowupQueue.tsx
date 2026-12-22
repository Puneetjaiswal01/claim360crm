"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {supabase} from "@/lib/supabase";
import {ListSkeleton,InlineSpinner} from "./LoadingStates";
import {PhoneCall,CheckCircle2,Clock3,CalendarDays,RefreshCw} from "lucide-react";
type Task={id:string;shareholder_name:string;company:string|null;mobile_number:string|null;followup_date:string|null;followup_time:string|null;status:string;ref_id:string|null;followup_completed_at:string|null};
const localDay=()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
const tabs={due:"Due & overdue",today:"Today",late:"Overdue",upcoming:"Upcoming"};
const size=50;
export default function FollowupQueue({onOpen,onChanged,refreshKey,ownerId}:{onOpen:(lead:any,ids?:string[])=>void;onChanged:()=>Promise<void>;refreshKey:number;ownerId?:string}){
 const [tab,setTab]=useState<keyof typeof tabs>("due");
 const [today,setToday]=useState(localDay);
 useEffect(()=>{
  const update=()=>setToday(localDay());
  const timer=setInterval(update,30000);
  window.addEventListener("focus",update);
  return ()=>{clearInterval(timer);window.removeEventListener("focus",update)};
 },[]);
 return <Queue key={JSON.stringify([tab,today,ownerId])} {...{tab,setTab,today,onOpen,onChanged,refreshKey,ownerId}}/>;
}
function Queue({tab,setTab,today,onOpen,onChanged,refreshKey,ownerId}:Parameters<typeof FollowupQueue>[0]&{
 tab:keyof typeof tabs;setTab:(tab:keyof typeof tabs)=>void;today:string
}){
 const [tasks,setTasks]=useState<Task[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[busy,setBusy]=useState("");
 const [page,setPage]=useState(0),[count,setCount]=useState(0);
 const sequence=useRef(0);
 const load=useCallback(async()=>{
  const token=++sequence.current;
  setLoading(true);
  setError("");
  let q=supabase.from("leads")
   .select("id,shareholder_name,company,mobile_number,followup_date,followup_time,status,ref_id,followup_completed_at",{count:"exact"})
   .is("archived_at",null).is("followup_completed_at",null).not("followup_priority_date","is",null)
   .order("followup_priority_date").order("followup_time",{ascending:true,nullsFirst:true}).order("id");
  if(ownerId)q=q.eq("owner_id",ownerId);
  const op=({due:"lte",late:"lt",today:"eq",upcoming:"gt"} as const)[tab];
  const result=await q.filter("followup_priority_date",op,today).range(page*size,(page+1)*size-1);
  if(token!==sequence.current)return;
  if(page>0&&(result.status===416||(!result.error&&!result.data?.length))){
   setPage(0);return;
  }
  setError(result.error?.message||"");
  setTasks((result.data||[]) as Task[]);
  setCount(result.count||0);
  setLoading(false);
 },[tab,today,ownerId,page]);
 useEffect(()=>{void load();return ()=>{sequence.current++}},[load,refreshKey]);
 const complete=async(task:Task)=>{
  if(busy)return;
  setBusy(task.id);
  const {error:e,data}=await supabase.from("leads").update({followup_completed_at:new Date().toISOString()})
   .eq("id",task.id).is("archived_at",null).is("followup_completed_at",null)
   .eq("followup_priority_date",task.followup_date!)
   .filter("followup_time",task.followup_time==null?"is":"eq",task.followup_time??"null").select("id");
  setBusy("");
  if(e){setError(e.message);return}
  if(!data?.length){setError("This call changed. Refresh before marking it done.");return}
  setTasks(rows=>rows.filter(row=>row.id!==task.id));
  await onChanged();
 };
 const openFull=async(id:string)=>{const {data,error:e}=await supabase.from("leads").select("*").is("archived_at",null).eq("id",id).single();if(e)setError(e.message);else if(data)onOpen(data,tasks.map(t=>t.id))};
 const dial=(phone:string|null)=>{if(phone)window.location.href="tel:"+phone.replace(/[^\d+]/g,"")};
 return <section className="tableCard followupCard" aria-busy={loading}><div className="tableHeading"><div><div className="eyebrow">PRIORITY CALL QUEUE</div><h2>Who needs a call?</h2><p>All call times are in IST. Complete a call or open a record to reschedule.</p></div><button className="secondary" onClick={load} disabled={loading}>{loading?<InlineSpinner/>:<RefreshCw size={15}/>} Refresh</button></div>
 <div className="queueTabs" style={{flexWrap:"wrap"}}>
 {(Object.keys(tabs) as (keyof typeof tabs)[]).map(k=><button key={k} aria-pressed={k===tab} className={tab===k?"queueTab active":"queueTab"} onClick={()=>setTab(k)}>{k==="due"?<PhoneCall size={15}/>:k==="upcoming"?<CalendarDays size={15}/>:null}{tabs[k]}</button>)}
 </div>
 {error&&<div className="alert">{error}</div>}
 {loading&&!tasks.length?<ListSkeleton label="Loading scheduled calls"/>:tasks.length===0?error?null:<div className="queueEmpty"><CheckCircle2 size={30}/><b>{"No calls · "+tabs[tab]}</b><span>Schedule a follow-up date on any lead to add it here automatically.</span></div>:<div className={loading?"queueList isRefreshing":"queueList"} inert={loading}>{tasks.map(t=><div className="queueItem" key={t.id}><div className={"queueDot "+(t.followup_date===today?"today":"")}/><div className="queueInfo"><b>{t.shareholder_name}</b><span>{t.company||t.ref_id||"Shareholder"}</span><div className="queueMeta"><Clock3 size={13}/><strong>{t.followup_date===today?"TODAY":t.followup_date&&t.followup_date<today?"OVERDUE · "+t.followup_date:t.followup_date}</strong>{t.followup_time&&<span>at {t.followup_time}</span>}</div></div><div className="queueActions">{t.mobile_number&&<button className="secondary" onClick={()=>dial(t.mobile_number)}><PhoneCall size={14}/> Call</button>}<button className="secondary" onClick={()=>openFull(t.id)}>Open</button><button className="primary" disabled={!!busy} onClick={()=>complete(t)}><CheckCircle2 size={15}/> Done</button></div></div>)}</div>}
 {count>0&&<div className="tableFooter">
 <span aria-live="polite">{page*size+1}–{Math.min(count,(page+1)*size)} of {count} calls</span>
 {count>size&&<div><button aria-label="Previous calls" disabled={loading||!page} onClick={()=>setPage(page-1)}>←</button>
 <button aria-label="Next calls" disabled={loading||(page+1)*size>=count} onClick={()=>setPage(page+1)}>→</button></div>}
 </div>}
 </section>
}
