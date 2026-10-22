"use client";
import {useState} from "react";
import {RefreshCw,Shuffle,UserRound,CheckCheck} from "lucide-react";

export type RotationMode="selected"|"random"|"selective";
type Member={user_id:string;email:string;display_name?:string;role:string};
type Props={members:Member[];selectedCount:number;pageRnrCount:number;busy:boolean;loading:boolean;message:string;onSelectRnr:()=>void;onRotate:(mode:RotationMode,recipient:string)=>Promise<void>};
const modes=[
 {id:"selected" as const,label:"Selected rotation",description:"Distribute selected RNR leads across employees, balancing assignments.",Icon:CheckCheck},
 {id:"random" as const,label:"Random rotation",description:"Assign each selected RNR lead to a randomly chosen employee.",Icon:Shuffle},
 {id:"selective" as const,label:"Selective rotation",description:"Choose the sales employee who should receive the selected RNR leads.",Icon:UserRound},
];
export default function LeadRotation(p:Props){
 const [mode,setMode]=useState<RotationMode>("selected"),[recipient,setRecipient]=useState("");
 const employees=p.members.filter(member=>member.role==="agent");
 const chosen=employees.find(member=>member.user_id===recipient);
 return <section className="salesRotation" aria-labelledby="sales-rotation-title">
  <header><div><span className="eyebrow">SALES OPERATIONS</span><h2 id="sales-rotation-title"><RefreshCw size={19}/> Lead rotation</h2><p>Give RNR leads a fresh sales owner. Only ringing, no response leads are eligible.</p></div><button type="button" className="secondary" disabled={p.busy||p.loading||!p.pageRnrCount} onClick={p.onSelectRnr}>Select RNR on this page ({p.pageRnrCount})</button></header>
  <fieldset disabled={p.busy}><legend>Rotation method</legend><div className="rotationMethods">{modes.map(({id,label,description,Icon})=><label key={id} className={mode===id?"rotationMethod selected":"rotationMethod"}><input type="radio" name="sales-rotation-mode" value={id} checked={mode===id} onChange={()=>setMode(id)}/><Icon size={19}/><span><strong>{label}</strong><small>{description}</small></span></label>)}</div>
   {mode==="selective"&&<label className="rotationRecipient">Receive leads as<select value={recipient} onChange={event=>setRecipient(event.target.value)}><option value="">Choose a sales employee…</option>{employees.map(member=><option key={member.user_id} value={member.user_id}>{member.display_name||member.email}</option>)}</select></label>}
  </fieldset>
  <footer><div><strong>{p.selectedCount} lead{p.selectedCount===1?"":"s"} selected</strong><p>{mode==="selective"&&chosen?`Assign eligible leads to ${chosen.display_name||chosen.email}. `:""}Current owners, other statuses, archived and changed leads are skipped. Up to 500 per batch.</p><small>Notes, status, follow-ups and ownership history stay with each lead.</small></div><button type="button" className="primary" disabled={p.busy||p.loading||!p.selectedCount||p.selectedCount>500||!employees.length||(mode==="selective"&&!chosen)} onClick={()=>void p.onRotate(mode,recipient)}><RefreshCw size={16}/>{p.busy?"Rotating…":mode==="random"?"Rotate randomly":mode==="selective"?"Rotate to employee":"Rotate selected RNR"}</button></footer>
  {!employees.length&&<p className="metricHint">Add a sales employee in Team before rotating leads.</p>}
  {p.selectedCount>500&&<p role="alert">Select at most 500 leads per rotation.</p>}
  {p.message&&<p className="rotationResult" role="status">{p.message}</p>}
 </section>;
}
