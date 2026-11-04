import {questLicenseProgress} from "./quest-catalog.mjs";
export function kstDay(value=new Date()){return new Date(value).toLocaleDateString("sv-SE",{timeZone:"Asia/Seoul"})}
export function completionChange(current,fields,now=new Date().toISOString()){
 if(fields.done===false||fields.done===0)return {completedAt:null,reaction:null};
 if((fields.done===true||fields.done===1)&&!current?.done)return {completedAt:now};
 return {};
}
export function summarizeActivity(tasks,today=kstDay()){
 const groups=new Map();
 for(const task of tasks){if(!task.scheduledFor)continue;if(!groups.has(task.scheduledFor))groups.set(task.scheduledFor,[]);groups.get(task.scheduledFor).push(task)}
 const days=[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([date,items])=>{
 const completed=items.filter(t=>t.done&&t.completedAt&&kstDay(t.completedAt)<=date).length;
 const status=date>today?"pending":completed===items.length?"raid":completed>0?"weed":"pending";
 return {date,total:items.length,completed,status};
 });
 const weed=days.filter(d=>d.date<=today&&(d.status==="weed"||d.status==="raid")),raid=days.filter(d=>d.date<=today&&d.status==="raid");
 const certificates=["weed","raid"].flatMap(kind=>[3,10,30].map((threshold,index)=>{const successful=kind==="weed"?weed:raid;return {id:kind+"-"+threshold,kind,grade:3-index,threshold,count:successful.length,earnedOn:successful[threshold-1]?.date||null}}));
 return {today,days,weedDays:weed.length,raidDays:raid.length,certificates,...questLicenseProgress(tasks,today)};
}
