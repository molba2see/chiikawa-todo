"use client";
import{Sprout,Ghost,BriefcaseBusiness,BookOpen,Inbox}from"lucide-react";
import{QUEST_TYPES,questType}from"../deploy/ec2/quest-catalog.mjs";
export function QuestIcon({kind,size=14}:{kind?:string;size?:number}){const Icon=kind==="weeding"?Sprout:kind==="raid"?Ghost:kind==="work"?BriefcaseBusiness:kind==="alcohol"?BookOpen:Inbox;return <Icon size={size}/>}
export default function QuestBadge({kind}:{kind?:string}){const q=questType(kind);return <span className={"quest-badge quest-"+q.id}><QuestIcon kind={q.id}/>{q.name}</span>}
export function QuestSelect({value,onChange,label="퀘스트 종류",disabled=false,compact=false}:{value?:string;onChange:(id:string)=>void;label?:string;disabled?:boolean;compact?:boolean}){return <span className={"quest-select quest-"+questType(value).id+(compact?" compact":"")}><QuestIcon kind={value}/><select aria-label={label} value={value||"general"} disabled={disabled} onChange={e=>onChange(e.target.value)}>{QUEST_TYPES.map(q=><option key={q.id} value={q.id}>{q.name}</option>)}</select></span>}
