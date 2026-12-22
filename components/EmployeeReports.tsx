"use client";
import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabase";

type Person={user_id:string;email:string;role:string;display_name?:string;designation?:string};
type Totals={total:number;statuses:Record<string,number>};
const name=(m:Person)=>m.display_name?.trim()||m.email||"Member "+m.user_id.slice(0,8);
const format=(n:number)=>n.toLocaleString("en-IN");
const columns=["FOLLOW UP","REMINING","POTENTIAL","CONVERTED"];

export default function EmployeeReports({members,refreshKey,onSelect}:{
 members:Person[];refreshKey:number;onSelect:(m:Person,activity:boolean)=>void
}){
 const [rows,setRows]=useState<Map<string,Totals>|null>(null);
 const [error,setError]=useState("");
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
  let cancelled=false;
  async function load(){
   setError("");
   const totals=new Map<string,Totals>();
   let expected=0;
   for(let offset=0;;offset+=1000){
    const result=await supabase.from("leads").select("owner_id,status",{count:"exact"})
     .is("archived_at",null).order("id").range(offset,offset+999);
    if(cancelled)return;
    if(result.error)throw result.error;
    if(offset===0)expected=result.count??0;
    if(result.count!==expected||result.data.length!==Math.min(1000,expected-offset))
     throw new Error("Lead totals changed. Refresh the report.");
    for(const lead of result.data){
     const id=lead.owner_id||"";
     const row:Totals=totals.get(id)??{total:0,statuses:{}};
     row.total++;
     row.statuses[lead.status]=(row.statuses[lead.status]||0)+1;
     totals.set(id,row);
    }
    if(offset+result.data.length>=expected)break;
   }
   setRows(totals);
  }
  load().catch(e=>{if(!cancelled){setRows(null);setError(e.message||"Could not load employee reports.")}});
  return ()=>{cancelled=true};
 },[refreshKey,retry]);
 const people=[...members].sort((a,b)=>name(a).localeCompare(name(b)));
 const other=Array.from(rows||[]).reduce((n,[id,r])=>n+(members.some(m=>m.user_id===id)?0:r.total),0);
 return <section className="tableCard" aria-label="Employee reports" style={{marginBottom:24}}>
  <div className="tableHeading"><div><h2>Leads by employee</h2><p>Pipeline shows current ownership. Activity shows who performed each action.</p></div>
  <button className="secondary" onClick={()=>setRetry(v=>v+1)}>Refresh</button></div>
  {error?<p className="alert" role="alert">{error}</p>:!rows?<p style={{padding:20}} role="status">Loading employee reports…</p>:
  <div className="peopleReports">
   <style>{`
    .peopleReports{container-type:inline-size;padding:0 22px 16px}
    .personLine{display:grid;grid-template-columns:minmax(155px,1.6fr) 4fr auto;align-items:center;gap:16px;padding:18px 0;border-top:1px solid #8696b338;font-size:14px}
    .personLine strong{overflow-wrap:anywhere}
    .personNumbers{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;font-variant-numeric:tabular-nums}
    .personNumbers b{font-size:18px;display:block;margin-top:4px}
    .personLine small{display:block;font-size:12px;opacity:.78;line-height:1.6}
    .personLinks{display:flex;gap:8px;flex-wrap:wrap}
    @container(max-width:920px){.personLine{grid-template-columns:1fr auto}.personNumbers{grid-column:1/-1;grid-row:2}}
    @container(max-width:540px){.personLine{display:flex;flex-direction:column;align-items:stretch}.personNumbers{grid-template-columns:repeat(3,1fr)}.personLinks button{flex:1}}
   `}</style>
   {people.map(m=>{
    const row=rows.get(m.user_id);
    const total=row?.total||0;
    const converted=row?.statuses.CONVERTED||0;
    return <article className="personLine" key={m.user_id} aria-label={name(m)}>
     <div><strong>{name(m)}</strong><small>{total?(100*converted/total).toFixed(2)+"% converted":"No assigned leads"}</small></div>
     <div className="personNumbers">{["Assigned","Follow-up","Remining","Potential","Converted"].map((label,i)=>
      <div key={label}><small>{label}</small><b>{format(i?row?.statuses[columns[i-1]]||0:total)}</b></div>)}</div>
     <div className="personLinks"><button className="secondary" aria-label={name(m)+" pipeline"} onClick={()=>onSelect(m,false)}>Pipeline</button>
     <button className="secondary" aria-label={name(m)+" activity"} onClick={()=>onSelect(m,true)}>Activity</button></div>
    </article>
   })}
   {other>0&&<p>{format(other)} leads outside the current directory. See All leads for details.</p>}
  </div>}
 </section>
}
