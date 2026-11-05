import {ec2Execute,ec2Config} from "./ec2-bridge";
import { getDb } from "@/db";import { folders,tasks } from "@/db/schema";import { eq } from "drizzle-orm";import { z } from "zod";
import {kstDay,completionChange,summarizeActivity} from "../deploy/ec2/activity.mjs";
const title=z.string().trim().min(1).max(200);
const fields=z.object({title,questType:z.enum(["general","weeding","raid","work","alcohol"]).optional(),notes:z.string().max(4000).optional(),folderId:z.string().max(100).optional(),due:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s=>!isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s).nullable().optional(),scheduledFor:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s=>!isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s).nullable().optional(),starred:z.boolean().optional(),done:z.boolean().optional(),reaction:z.string().regex(/^(chi|hachi|momonga|usa)-(0[1-9]|10)$/).nullable().optional()});
export async function execute(action:string,args:unknown={}){
 if(ec2Config().origin)return ec2Execute(action,args);
 const db=getDb();const a=(args||{}) as Record<string,unknown>;
 if(action==="list"){const rows=await db.select().from(tasks).orderBy(tasks.createdAt);return {folders:await db.select().from(folders).orderBy(folders.createdAt),tasks:rows,activity:summarizeActivity(rows)}}
 if(action==="create_folder"){const p=z.object({agentId:z.enum(["usa","shisa","kuri","rakko","hachi"]).nullable().optional(),name:title,color:z.enum(["pink","blue","yellow","green","purple"]).default("pink")}).parse(a);const row={...p,id:crypto.randomUUID(),createdAt:new Date().toISOString()};await db.insert(folders).values(row);return row;}
 if(action==="update_folder"){const id=z.string().parse(a.id);const p=z.object({agentId:z.enum(["usa","shisa","kuri","rakko","hachi"]).nullable().optional(),name:title,color:z.enum(["pink","blue","yellow","green","purple"])}).parse(a);const rows=await db.update(folders).set(p).where(eq(folders.id,id)).returning();if(!rows.length)throw new Error("폴더를 찾을 수 없어요.");return rows[0];}
 if(action==="delete_folder"){const id=z.string().parse(a.id);await db.batch([db.update(tasks).set({folderId:"inbox"}).where(eq(tasks.folderId,id)),db.delete(folders).where(eq(folders.id,id))]);return {ok:true};}
 if(action==="create_task"||action==="update_task"){
 const p=(action==="create_task"?fields:fields.partial()).parse(a);
 if(p.folderId&&p.folderId!=="inbox"){if(!(await db.select().from(folders).where(eq(folders.id,p.folderId))).length)throw new Error("폴더를 찾을 수 없어요.");}
 if(action==="create_task"){if(p.reaction&&!p.done)throw new Error("완료한 할 일에만 감정을 남길 수 있어요.");const row={questType:"general",completedAt:null,scheduledFor:kstDay(),reaction:null,notes:"",folderId:"inbox",due:null,starred:false,done:false,...p,title:p.title!,id:crypto.randomUUID(),createdAt:new Date().toISOString()};Object.assign(row,completionChange(null,row));await db.insert(tasks).values(row);return row;}
 const id=z.string().parse(a.id);const existing=(await db.select().from(tasks).where(eq(tasks.id,id)))[0];if(!existing)throw new Error("할 일을 찾을 수 없어요.");const completion=completionChange(existing,p);if(p.reaction&&!(p.done??existing.done))throw new Error("완료한 할 일에만 감정을 남길 수 있어요.");const rows=await db.update(tasks).set({...p,...completion}).where(eq(tasks.id,id)).returning();if(!rows.length)throw new Error("할 일을 찾을 수 없어요.");return rows[0];}
 if(action==="delete_task"){const id=z.string().parse(a.id);await db.delete(tasks).where(eq(tasks.id,id));return {ok:true};}
 throw new Error("알 수 없는 작업이에요.");
}


