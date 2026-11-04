import type{LicenseProgress,QuestType}from"./quest-catalog.mjs";
export type ActivityDay={date:string;total:number;completed:number;status:"pending"|"weed"|"raid"};
export type Certificate={id:string;kind:"weed"|"raid";grade:number;threshold:number;count:number;earnedOn:string|null};
export type Activity={today:string;days:ActivityDay[];weedDays:number;raidDays:number;certificates:Certificate[];licenses:LicenseProgress[];questProgress:(QuestType&{days:number})[]};
export function kstDay(value?:Date|string):string;
export function completionChange(current:{done?:boolean|number}|null,fields:{done?:boolean|number},now?:string):{completedAt?:string|null;reaction?:null};
export function summarizeActivity(tasks:readonly {scheduledFor?:string|null;done:boolean|number;completedAt?:string|null;questType?:string|null}[],today?:string):Activity;
