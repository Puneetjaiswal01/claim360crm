import {buildLeadActions,type ReportData} from "./leadReporting";

// Keep raw snapshots and the CPU-intensive audit comparison off the UI thread.
const rows:ReportData={leads:[],activity:[],visits:[],audit:[],assignments:[],merges:[],activeDays:[]};
self.onmessage=({data})=>{
 try{
  if(data.key){
   rows[data.key as keyof ReportData].push(...data.page);
   return;
  }
  const actions=buildLeadActions(rows);
  const leads=rows.leads.map(({owner_id,status,holding_value,followup_date,followup_completed_at,archived_at})=>
   ({owner_id,status,holding_value,followup_date,followup_completed_at,archived_at}));
  self.postMessage({actions,leads,activeDays:rows.activeDays});
 }catch(e){self.postMessage({error:e instanceof Error?e.message:"Could not process report"})}
};
