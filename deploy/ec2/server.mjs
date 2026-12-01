import {createGoogleAuth} from "./google-auth.mjs";
import http from "node:http";
import {kstDay,completionChange,summarizeActivity} from "./activity.mjs";
import {QUEST_IDS} from "./quest-catalog.mjs";
import {createAgentProfiles} from "./agent-profiles.mjs";
import {organizeTasks} from "./agent-planner.mjs";
import {createFactChat} from "./factchat.mjs";
import {createAgentStore} from "./agent-store.mjs";
import {DatabaseSync} from "node:sqlite";
import {createHmac,timingSafeEqual,randomBytes,randomUUID} from "node:crypto";
import {mkdirSync,readFileSync,statSync} from "node:fs";
import {resolve,extname,dirname} from "node:path";
import {fileURLToPath} from "node:url";
process.umask(0o077);
const SECRET=process.env.BRIDGE_SECRET;
if(!SECRET||SECRET.length<48)throw Error("BRIDGE_SECRET must contain at least 48 characters");
const ORIGIN=process.env.PUBLIC_ORIGIN||"http://127.0.0.1:3080";
const BRIDGE=process.env.LOGIN_ORIGIN||"https://chiikawa-little-todo-nov26.primekite4.chatgpt.site";
const secure=ORIGIN.startsWith("https:");
const allowedGoogleEmails=(process.env.ALLOWED_GOOGLE_EMAILS||"").split(",").map(v=>v.trim().toLowerCase()).filter(Boolean);
const googleAuth=process.env.GOOGLE_CLIENT_ID&&process.env.GOOGLE_CLIENT_SECRET&&allowedGoogleEmails.length?createGoogleAuth({clientId:process.env.GOOGLE_CLIENT_ID,clientSecret:process.env.GOOGLE_CLIENT_SECRET,allowedEmails:allowedGoogleEmails,origin:ORIGIN}):null;
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),"web");
const DB_PATH=process.env.DB_PATH||resolve("data/todo.sqlite");
mkdirSync(dirname(DB_PATH),{recursive:true,mode:0o700});
const db=new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;");
db.exec("CREATE TABLE IF NOT EXISTS folders(id TEXT PRIMARY KEY,name TEXT NOT NULL,color TEXT NOT NULL,createdAt TEXT NOT NULL); CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY,title TEXT NOT NULL,notes TEXT NOT NULL DEFAULT '',folderId TEXT NOT NULL DEFAULT 'inbox',due TEXT,starred INTEGER NOT NULL DEFAULT 0,done INTEGER NOT NULL DEFAULT 0,createdAt TEXT NOT NULL); CREATE INDEX IF NOT EXISTS tasks_folder ON tasks(folderId);");
if(!db.prepare("PRAGMA table_info(tasks)").all().some(column=>column.name==="reaction"))db.exec(readFileSync(new URL("./migrations/001_task_reaction.sql",import.meta.url),"utf8"));
if(!db.prepare("PRAGMA table_info(tasks)").all().some(column=>column.name==="scheduledFor")){db.exec("BEGIN IMMEDIATE");try{db.exec(readFileSync(new URL("./migrations/002_task_activity.sql",import.meta.url),"utf8"));db.exec("COMMIT")}catch(e){db.exec("ROLLBACK");throw e}}
if(!db.prepare("PRAGMA table_info(tasks)").all().some(column=>column.name==="questType"))db.exec(readFileSync(new URL("./migrations/003_task_quest_type.sql",import.meta.url),"utf8"));
if(!db.prepare("PRAGMA table_info(folders)").all().some(c=>c.name==="agentId")){db.exec("BEGIN IMMEDIATE");try{db.exec(readFileSync(new URL("./migrations/004_folder_agents.sql",import.meta.url),"utf8"));db.exec("COMMIT")}catch(e){db.exec("ROLLBACK");throw e}}
if(!db.prepare("PRAGMA table_info(tasks)").all().some(c=>c.name==="deletedAt"))db.exec(readFileSync(new URL("./migrations/005_task_trash.sql",import.meta.url),"utf8"));
if(!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='agent_profiles'").get())db.exec(readFileSync(new URL("./migrations/006_agent_profiles.sql",import.meta.url),"utf8"));
if(!db.prepare("PRAGMA table_info(tasks)").all().some(c=>c.name==="sortOrder")){db.exec("BEGIN IMMEDIATE");try{db.exec(readFileSync(new URL("./migrations/007_task_order.sql",import.meta.url),"utf8"));db.exec("COMMIT")}catch(e){db.exec("ROLLBACK");throw e}}
const profiles=createAgentProfiles(db);
if(!db.prepare("PRAGMA table_info(folders)").all().some(c=>c.name==="questType")){db.exec("BEGIN IMMEDIATE");try{db.exec(readFileSync(new URL("./migrations/008_folder_quest.sql",import.meta.url),"utf8"));db.exec("COMMIT")}catch(e){db.exec("ROLLBACK");throw e}}
const factchat=createFactChat({configPath:process.env.AI_CONFIG_PATH||resolve(dirname(DB_PATH),"ai-config.json")});
const agentStore=createAgentStore({db,execute,getAgents:profiles.list});let planning=false;const planTimes=[];
const equal=(a,b)=>typeof a==="string"&&typeof b==="string"&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const sign=payload=>{const p=Buffer.from(JSON.stringify(payload)).toString("base64url");return p+"."+createHmac("sha256",SECRET).update(p).digest("base64url")};
function verify(token,purpose){try{const [p,s,...extra]=(token||"").split(".");if(extra.length||!equal(s,createHmac("sha256",SECRET).update(p).digest("base64url")))return null;const d=JSON.parse(Buffer.from(p,"base64url").toString());if(d.purpose!==purpose||!Number.isFinite(d.exp)||d.exp<Date.now()/1000||d.exp>Date.now()/1000+(purpose==="login"?120:31*86400)||!d.sub)return null;return d}catch{return null}}
db.exec("CREATE TABLE IF NOT EXISTS google_owners(email TEXT PRIMARY KEY,subject TEXT NOT NULL)");
const usedTickets=new Map();
const cookies=req=>Object.fromEntries((req.headers.cookie||"").split(";").map(v=>v.trim().split(/=(.*)/s).slice(0,2)));
const sessionCookie=secure?"__Host-chi_session":"chi_session";
const stateCookie=secure?"__Host-chi_state":"chi_state";
const cookie=(name,value,seconds)=>name+"="+value+"; Path=/; HttpOnly; SameSite=Lax; Max-Age="+seconds+(secure?"; Secure":"");
const authorized=req=>{const session=verify(cookies(req)[sessionCookie],"session");return !!session&&(!googleAuth||(session.provider==="google"&&allowedGoogleEmails.includes(session.email)))};
const bridgeAuth=req=>equal(req.headers.authorization,"Bearer "+SECRET);
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"same-origin","Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"};
function json(res,status,data){res.writeHead(status,{...headers,"Content-Type":"application/json; charset=utf-8"});res.end(JSON.stringify(data))}
function redirect(res,url,extra={}){res.writeHead(303,{...headers,Location:url,...extra});res.end()}
async function body(req){let data="";for await(const chunk of req){data+=chunk;if(Buffer.byteLength(data)>128*1024){const e=Error("요청이 너무 커요.");e.status=413;throw e}}try{return JSON.parse(data)}catch{throw Error("잘못된 요청이에요.")}}
const text=(v,name,max=200)=>{if(typeof v!=="string"||!v.trim()||v.trim().length>max)throw Error(name+"을 확인해 주세요.");return v.trim()};
const id=v=>text(v,"ID",100);
const colors=["pink","blue","yellow","green","purple"];
function folderQuest(folderId){return db.prepare("SELECT questType FROM folders WHERE id=?").get(folderId)?.questType||"general"}
function folderArgs(a){if(a.questType!==undefined&&!QUEST_IDS.includes(a.questType))throw Error("폴더 퀘스트 종류를 확인해 주세요.");if(a.agentId!==undefined&&a.agentId!==null&&!profiles.list().some(p=>p.id===a.agentId))throw Error("담당 친구를 확인해 주세요.");if(a.agentId&&db.prepare("SELECT id FROM folders WHERE agentId=? AND id!=?").get(a.agentId,a.id||""))throw Error("이 친구는 이미 담당 폴더가 있어요.");return {questType:a.questType??profiles.list().find(p=>p.id===a.agentId)?.questType??"general",agentId:a.agentId??null,name:text(a.name,"폴더 이름"),color:colors.includes(a.color)?a.color:(a.color===undefined?"pink":(()=>{throw Error("폴더 색을 확인해 주세요.")})())}}
const taskRow=r=>({...r,questType:folderQuest(r.folderId),done:!!r.done,starred:!!r.starred});
function list(){const rows=db.prepare("SELECT * FROM tasks ORDER BY createdAt").all().map(taskRow),tasks=rows.filter(t=>!t.deletedAt),deletedTasks=rows.filter(t=>t.deletedAt).sort((a,b)=>b.deletedAt.localeCompare(a.deletedAt));return {folders:db.prepare("SELECT * FROM folders ORDER BY createdAt").all(),tasks,deletedTasks,agents:profiles.list(),activity:summarizeActivity(tasks)}}
function fields(a,partial=false){
 const out={};
 if(!partial||a.title!==undefined)out.title=text(a.title,"제목");
 if(a.notes!==undefined){if(typeof a.notes!=="string"||a.notes.length>4000)throw Error("메모는 4000자까지 입력할 수 있어요.");out.notes=a.notes}
 if(a.folderId!==undefined){out.folderId=id(a.folderId);if(out.folderId!=="inbox"&&!db.prepare("SELECT id FROM folders WHERE id=?").get(out.folderId))throw Error("폴더를 찾을 수 없어요.")}
 if(a.due!==undefined){if(a.due!==null&&(typeof a.due!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(a.due)||!Number.isFinite(Date.parse(a.due))||new Date(a.due).toISOString().slice(0,10)!==a.due))throw Error("마감일을 확인해 주세요.");out.due=a.due}
 if(a.scheduledFor!==undefined){if(a.scheduledFor!==null&&(typeof a.scheduledFor!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(a.scheduledFor)||!Number.isFinite(Date.parse(a.scheduledFor))||new Date(a.scheduledFor).toISOString().slice(0,10)!==a.scheduledFor))throw Error("할 날짜를 확인해 주세요.");out.scheduledFor=a.scheduledFor}
 if(a.questType!==undefined){if(!QUEST_IDS.includes(a.questType))throw Error("퀘스트 종류를 확인해 주세요.");/* Quest types are owned by folders. */}
 if(a.reaction!==undefined){if(a.reaction!==null&&(typeof a.reaction!=="string"||!/^(chi|hachi|momonga|usa)-(0[1-9]|10)$/.test(a.reaction)))throw Error("감정 스티커를 확인해 주세요.");out.reaction=a.reaction}
 for(const k of ["starred","done"])if(a[k]!==undefined){if(typeof a[k]!=="boolean")throw Error("상태를 확인해 주세요.");out[k]=Number(a[k])}
 return out;
}
function execute(action,a={}){
 if(!a||Array.isArray(a)||typeof a!=="object")throw Error("잘못된 요청이에요.");
 if(action==="list")return list();
 if(action==="create_folder"){const r={id:randomUUID(),...folderArgs(a),createdAt:new Date().toISOString()};db.prepare("INSERT INTO folders(id,name,color,createdAt,agentId,questType) VALUES(?,?,?,?,?,?)").run(r.id,r.name,r.color,r.createdAt,r.agentId,r.questType);return r}
 if(action==="update_folder"){const key=id(a.id),current=db.prepare("SELECT * FROM folders WHERE id=?").get(key);if(!current)throw Error("폴더를 찾을 수 없어요.");const f=folderArgs({...a,questType:a.questType??current.questType,agentId:a.agentId===undefined?current.agentId:a.agentId});db.exec("BEGIN IMMEDIATE");try{db.prepare("UPDATE folders SET name=?,color=?,agentId=?,questType=? WHERE id=?").run(f.name,f.color,f.agentId,f.questType,key);db.prepare("UPDATE tasks SET questType=? WHERE folderId=?").run(f.questType,key);db.exec("COMMIT")}catch(e){db.exec("ROLLBACK");throw e}return db.prepare("SELECT * FROM folders WHERE id=?").get(key)}
 if(action==="delete_folder"){const key=id(a.id);db.exec("BEGIN IMMEDIATE");try{db.prepare("UPDATE tasks SET folderId='inbox',questType='general' WHERE folderId=?").run(key);db.prepare("DELETE FROM folders WHERE id=?").run(key);db.exec("COMMIT")}catch(e){db.exec("ROLLBACK");throw e}return{ok:true}}
 if(action==="create_task"){const r={id:randomUUID(),notes:"",folderId:"inbox",due:null,starred:0,done:0,reaction:null,questType:"general",scheduledFor:kstDay(),completedAt:null,sortOrder:db.prepare("SELECT COALESCE(MAX(sortOrder),-1)+1 n FROM tasks WHERE deletedAt IS NULL").get().n,createdAt:new Date().toISOString(),...fields(a)};r.questType=folderQuest(r.folderId);if(!r.scheduledFor)r.scheduledFor=kstDay();Object.assign(r,completionChange(null,r));if(r.reaction&&!r.done)throw Error("완료한 할 일에만 감정을 남길 수 있어요.");db.prepare("INSERT INTO tasks(id,title,notes,folderId,due,starred,done,createdAt,reaction,scheduledFor,completedAt,questType,sortOrder) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run(r.id,r.title,r.notes,r.folderId,r.due,r.starred,r.done,r.createdAt,r.reaction,r.scheduledFor,r.completedAt,r.questType,r.sortOrder);return taskRow(r)}
 if(action==="update_task"){const key=id(a.id),f=fields(a,true),current=db.prepare("SELECT * FROM tasks WHERE id=?").get(key);if(!current||current.deletedAt)throw Error("할 일을 찾을 수 없어요. 삭제한 일은 먼저 복원해 주세요.");f.questType=folderQuest(f.folderId??current.folderId);Object.assign(f,completionChange(current,f));if(f.reaction&&!(f.done??current.done))throw Error("완료한 할 일에만 감정을 남길 수 있어요.");const keys=Object.keys(f);if(!keys.length)throw Error("수정할 항목이 없어요.");if(!db.prepare("UPDATE tasks SET "+keys.map(k=>k+"=?").join(",")+" WHERE id=?").run(...keys.map(k=>f[k]),key).changes)throw Error("할 일을 찾을 수 없어요.");return taskRow(db.prepare("SELECT * FROM tasks WHERE id=?").get(key))}
 if(action==="delete_task"){db.prepare("UPDATE tasks SET deletedAt=? WHERE id=? AND deletedAt IS NULL").run(new Date().toISOString(),id(a.id));return{ok:true}}
 if(action==="reorder_tasks"){
 if(!Array.isArray(a.ids)||a.ids.length<1||a.ids.length>5000||a.ids.some(v=>typeof v!=="string")||new Set(a.ids).size!==a.ids.length)throw Error("정렬할 할 일을 확인해 주세요.");
 db.exec("BEGIN IMMEDIATE");try{const current=db.prepare("SELECT id,sortOrder FROM tasks WHERE deletedAt IS NULL ORDER BY sortOrder,createdAt,id").all();const ids=new Set(a.ids);if(a.ids.some(id=>!current.some(t=>t.id===id)))throw Error("목록이 바뀌었어요. 다시 불러온 뒤 정렬해 주세요.");let i=0;const ordered=current.map(t=>ids.has(t.id)?a.ids[i++]:t.id),write=db.prepare("UPDATE tasks SET sortOrder=? WHERE id=?");for(let n=0;n<ordered.length;n++)write.run(n,ordered[n]);db.exec("COMMIT");return{ok:true}}catch(e){db.exec("ROLLBACK");throw e}
 }
 if(action==="postpone_tasks"){const today=kstDay();const result=db.prepare("UPDATE tasks SET scheduledFor=? WHERE deletedAt IS NULL AND done=0 AND scheduledFor < ?").run(today,today);return{moved:result.changes,today}}
 if(action==="restore_task"){const key=id(a.id);if(!db.prepare("UPDATE tasks SET deletedAt=NULL,sortOrder=(SELECT COALESCE(MAX(sortOrder),-1)+1 FROM tasks WHERE deletedAt IS NULL) WHERE id=?").run(key).changes)throw Error("할 일을 찾을 수 없어요.");return taskRow(db.prepare("SELECT * FROM tasks WHERE id=?").get(key))}
 throw Error("지원하지 않는 작업이에요.");
}
function importSnapshot(a){
 if(!Array.isArray(a.folders)||!Array.isArray(a.tasks))throw Error("Invalid snapshot");
 if(db.prepare("SELECT count(*) n FROM tasks").get().n||db.prepare("SELECT count(*) n FROM folders").get().n)throw Error("Import only allowed into empty database");
 db.exec("BEGIN IMMEDIATE");
 try{
 for(const f of a.folders){const p=folderArgs(f);db.prepare("INSERT INTO folders(id,name,color,createdAt,agentId) VALUES(?,?,?,?,?)").run(id(f.id),p.name,p.color,text(f.createdAt,"생성일",100),p.agentId,p.questType)}
 for(const t of a.tasks){const p={notes:"",folderId:"inbox",due:null,starred:0,done:0,reaction:null,questType:"general",scheduledFor:t.scheduledFor??t.due??null,completedAt:null,...fields(t)};if(p.reaction&&!p.done)throw Error("Invalid reaction on incomplete task");db.prepare("INSERT INTO tasks(id,title,notes,folderId,due,starred,done,createdAt,reaction,scheduledFor,completedAt,questType,sortOrder) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run(id(t.id),p.title,p.notes,p.folderId,p.due,p.starred,p.done,text(t.createdAt,"생성일",100),p.reaction,p.scheduledFor,p.completedAt,folderQuest(p.folderId),db.prepare("SELECT COALESCE(MAX(sortOrder),-1)+1 n FROM tasks").get().n)}
 db.exec("COMMIT");
 }catch(e){db.exec("ROLLBACK");throw e}
 return{folders:a.folders.length,tasks:a.tasks.length};
}
const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".png":"image/png",".svg":"image/svg+xml",".ico":"image/x-icon",".woff2":"font/woff2"};
const server=http.createServer(async(req,res)=>{
 try{
 const url=new URL(req.url,ORIGIN);
 if(url.pathname==="/healthz")return json(res,200,{ok:true});

 if(url.pathname==="/api/auth/config")return json(res,200,{provider:googleAuth?"google":"chatgpt",signInPath:googleAuth?"/auth/google":"/signin-with-chatgpt?return_to=%2F"});
 if(url.pathname==="/auth/google"){
 if(!googleAuth)return json(res,503,{error:"Google 로그인 설정이 아직 완료되지 않았어요."});
 const start=googleAuth.start();
 return redirect(res,start.url,{"Set-Cookie":cookie(stateCookie,sign(start.transaction),300)});
 }
 if(url.pathname==="/auth/google/callback"){
 if(!googleAuth)return json(res,503,{error:"Google 로그인 설정이 아직 완료되지 않았어요."});
 const transaction=verify(cookies(req)[stateCookie],"google-state");
 if(!transaction||usedTickets.has(transaction.state))return redirect(res,"/?auth_error=expired",{"Set-Cookie":cookie(stateCookie,"",0)});
 for(const [key,exp] of usedTickets)if(exp<Date.now()/1000)usedTickets.delete(key);
 usedTickets.set(transaction.state,transaction.exp);
 try{
 const user=await googleAuth.complete(url.searchParams,transaction);
 const owner=db.prepare("SELECT subject FROM google_owners WHERE email=?").get(user.email);
 if(owner&&owner.subject!==user.sub)throw Error("Google account subject mismatch");
 if(!owner)db.prepare("INSERT INTO google_owners(email,subject) VALUES(?,?)").run(user.email,user.sub);
 const token=sign({purpose:"session",provider:"google",email:user.email,sub:"google:"+user.sub,exp:Math.floor(Date.now()/1000)+30*86400,jti:randomUUID()});
 return redirect(res,"/",{"Set-Cookie":[cookie(sessionCookie,token,30*86400),cookie(stateCookie,"",0)]});
 }catch(e){const code=e.code==="account_not_allowed"?"account_not_allowed":e.code==="cancelled"?"cancelled":"failed";return redirect(res,"/?auth_error="+code,{"Set-Cookie":cookie(stateCookie,"",0)})}
 }
 if(url.pathname==="/auth/logout")return redirect(res,"/",{"Set-Cookie":cookie(sessionCookie,"",0)});

 if(url.pathname==="/signin-with-chatgpt"){
 if(googleAuth)return redirect(res,"/auth/google");
 const state=randomBytes(24).toString("hex");
 const dest=new URL("/auth/ec2",BRIDGE);dest.searchParams.set("state",state);
 return redirect(res,dest.href,{"Set-Cookie":cookie(stateCookie,state,300)});
 }
 if(url.pathname==="/auth/callback"){
 if(googleAuth)return redirect(res,"/auth/google");
 const state=url.searchParams.get("state"),ticket=verify(url.searchParams.get("ticket"),"login");
 if(!ticket||!ticket.jti||usedTickets.has(ticket.jti)||!state||!equal(state,cookies(req)[stateCookie])||ticket.state!==state)return json(res,401,{error:"로그인이 만료됐어요. 다시 로그인해 주세요."});
 for(const [key,exp] of usedTickets)if(exp<Date.now()/1000)usedTickets.delete(key);
 usedTickets.set(ticket.jti,ticket.exp);
 const token=sign({purpose:"session",sub:ticket.sub,exp:Math.floor(Date.now()/1000)+30*86400,jti:randomUUID()});
 return redirect(res,"/",{"Set-Cookie":[cookie(sessionCookie,token,30*86400),cookie(stateCookie,"",0)]});
 }
 if(url.pathname==="/signout-with-chatgpt")return redirect(res,"/",{"Set-Cookie":cookie(sessionCookie,"",0)});
 if(url.pathname==="/api/bridge"){
 if(req.method!=="POST")return json(res,405,{error:"Method not allowed"});
 if(!bridgeAuth(req))return json(res,401,{error:"Unauthorized"});
 const b=await body(req);return json(res,200,execute(b.action,b.args));
 }
 if(url.pathname==="/api/import"){
 if(req.method!=="POST"||!bridgeAuth(req))return json(res,401,{error:"Unauthorized"});
 return json(res,200,importSnapshot(await body(req)));
 }
 if(url.pathname==="/api/data"){
 if(!authorized(req))return json(res,401,{error:"로그인이 필요해요."});
 if(req.method==="GET")return json(res,200,list());
 if(req.method!=="POST")return json(res,405,{error:"Method not allowed"});
 if(req.headers.origin!==ORIGIN)return json(res,403,{error:"허용되지 않은 요청이에요."});
 const b=await body(req);return json(res,200,execute(b.action,b.args));
 }
 if(url.pathname.startsWith("/api/agents/")){
 if(!authorized(req))return json(res,401,{error:"로그인이 필요해요."});
 if(req.method==="GET"&&url.pathname==="/api/agents/config")return json(res,200,factchat.publicConfig());
 if(req.method!=="POST")return json(res,405,{error:"Method not allowed"});
 if(req.headers.origin!==ORIGIN)return json(res,403,{error:"허용되지 않은 요청이에요."});
 const b=await body(req);if(!b||typeof b!=="object"||Array.isArray(b))throw Error("잘못된 요청이에요.");
 if(url.pathname==="/api/agents/profiles"){if(planning)throw Error("정리가 끝난 뒤 친구 지침을 바꿔주세요.");return json(res,200,b.action==="delete"?profiles.remove(b.id):profiles.save(b))}
 if(url.pathname==="/api/agents/models")return json(res,200,{models:await factchat.models(b.apiKey)});
 if(url.pathname==="/api/agents/config"){if(planning)return json(res,409,{error:"정리가 끝난 뒤 연결 설정을 바꿔주세요."});return json(res,200,b.disconnect===true?factchat.disconnect():await factchat.save(b))}
 if(url.pathname==="/api/agents/apply")return json(res,200,agentStore.apply(b));
 if(url.pathname==="/api/agents/plan"){
 if(!factchat.publicConfig().ready)throw Error("FactChat 키와 모델을 먼저 연결해 주세요.");
 if(planning)return json(res,409,{error:"친구들이 정리 중이에요. 잠시 기다려주세요."});
 while(planTimes.length&&planTimes[0]<Date.now()-3600000)planTimes.shift();
 if(planTimes.length>=30)return json(res,429,{error:"한 시간에 30번까지 부탁할 수 있어요. 잠시 쉬었다 다시 해주세요."});
 planning=true;planTimes.push(Date.now());try{return json(res,200,agentStore.remember(await organizeTasks({text:b.text,today:kstDay(),generate:factchat.generate,agents:profiles.list()})))}finally{planning=false}
 }
 return json(res,404,{error:"Not found"});
 }
 if(url.pathname.startsWith("/api/"))return json(res,404,{error:"Not found"});
 if(!["GET","HEAD"].includes(req.method))return json(res,405,{error:"Method not allowed"});
 let path=resolve(ROOT,"."+decodeURIComponent(url.pathname));
 if(!path.startsWith(ROOT+"/")&&!path.startsWith(ROOT+"\\"))path=resolve(ROOT,"index.html");
 try{if(!statSync(path).isFile())path=resolve(ROOT,"index.html")}catch{if(extname(path))return json(res,404,{error:"Not found"});path=resolve(ROOT,"index.html")}
 const content=readFileSync(path);res.writeHead(200,{...headers,"Content-Type":types[extname(path)]||"application/octet-stream","Content-Length":content.length,"Cache-Control":path.includes("/assets/")||path.includes("\\assets\\")?"public, max-age=31536000, immutable":"no-cache"});res.end(req.method==="HEAD"?undefined:content);
 }catch(e){json(res,e.status||400,{error:e.message||"요청을 처리하지 못했어요."})}
});
server.requestTimeout=15000;server.headersTimeout=10000;
server.listen(Number(process.env.PORT||3080),process.env.HOST||"127.0.0.1",()=>console.log("Chiikawa listening on "+(process.env.PORT||3080)));
for(const signal of ["SIGTERM","SIGINT"])process.on(signal,()=>server.close(()=>{db.close();process.exit(0)}));


