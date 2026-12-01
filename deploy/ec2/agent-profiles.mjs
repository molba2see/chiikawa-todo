import {randomUUID} from "node:crypto";
import {AGENTS,PORTRAITS} from "./agent-catalog.mjs";
import {QUEST_IDS} from "./quest-catalog.mjs";
const colors=["pink","blue","green","yellow","purple"];
const text=(v,label,max)=>{if(typeof v!=="string"||!v.trim()||v.trim().length>max)throw Error(label+"을 확인해 주세요.");return v.trim()};
export function createAgentProfiles(db){
 const now=new Date().toISOString();
 for(const a of AGENTS)db.prepare("INSERT OR IGNORE INTO agent_profiles(id,name,role,instructions,folderName,questType,color,portraitId,createdAt,updatedAt) VALUES(?,?,?,?,?,?,?,?,?,?)").run(a.id,a.name,a.role,a.tone,a.folderName,a.questType,a.color,a.id,now,now);
 const list=()=>db.prepare("SELECT * FROM agent_profiles WHERE deletedAt IS NULL ORDER BY createdAt,rowid").all().map(a=>({...a,tone:a.instructions,portrait:PORTRAITS[a.portraitId]}));
 function save(args){
  const current=args.id?db.prepare("SELECT * FROM agent_profiles WHERE id=? AND deletedAt IS NULL").get(args.id):null;
  if(args.id&&!current)throw Error("친구를 찾을 수 없어요.");
  if(!current&&list().length>=20)throw Error("친구는 20명까지 함께할 수 있어요.");
  const a={id:current?.id||"agent-"+randomUUID(),name:text(args.name,"이름",40),role:text(args.role,"담당 분야",300),folderName:text(args.folderName,"폴더 이름",200),instructions:typeof args.instructions==="string"&&args.instructions.length<=4000?args.instructions:(()=>{throw Error("지침은 4000자까지 적어주세요.")})(),questType:args.questType,color:args.color,portraitId:args.portraitId};
  if(!QUEST_IDS.includes(a.questType)||!colors.includes(a.color)||!PORTRAITS[a.portraitId])throw Error("퀘스트·색·캐릭터를 확인해 주세요.");
  const updatedAt=new Date().toISOString();
  if(current)db.prepare("UPDATE agent_profiles SET name=?,role=?,instructions=?,folderName=?,questType=?,color=?,portraitId=?,updatedAt=? WHERE id=?").run(a.name,a.role,a.instructions,a.folderName,a.questType,a.color,a.portraitId,updatedAt,a.id);
  else db.prepare("INSERT INTO agent_profiles(id,name,role,instructions,folderName,questType,color,portraitId,createdAt,updatedAt) VALUES(?,?,?,?,?,?,?,?,?,?)").run(a.id,a.name,a.role,a.instructions,a.folderName,a.questType,a.color,a.portraitId,updatedAt,updatedAt);
  return list().find(p=>p.id===a.id);
 }
 function remove(id){
  if(typeof id!=="string"||!db.prepare("SELECT id FROM agent_profiles WHERE id=? AND deletedAt IS NULL").get(id))throw Error("친구를 찾을 수 없어요.");
  if(list().length<=1)throw Error("정리를 맡을 친구 한 명은 남겨주세요.");
  db.exec("BEGIN IMMEDIATE");try{db.prepare("UPDATE folders SET agentId=NULL WHERE agentId=?").run(id);db.prepare("UPDATE agent_profiles SET deletedAt=?,updatedAt=? WHERE id=?").run(new Date().toISOString(),new Date().toISOString(),id);db.exec("COMMIT")}catch(e){db.exec("ROLLBACK");throw e}
  return {ok:true};
 }
 return {list,save,remove};
}
