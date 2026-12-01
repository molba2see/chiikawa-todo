import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";import {join,resolve} from "node:path";
import {createHmac,randomUUID} from "node:crypto";
const secret="test-only-bridge-secret-".repeat(4),origin="http://127.0.0.1:3088",dir=mkdtempSync(join(tmpdir(),"chiikawa-ec2-test-"));
let dbPath=join(dir,"test.sqlite");
const sign=o=>{const p=Buffer.from(JSON.stringify(o)).toString("base64url");return p+"."+createHmac("sha256",secret).update(p).digest("base64url")};
let child;
async function start(){child=spawn(process.execPath,[resolve("outputs/ec2-build/server.mjs")],{env:{...process.env,PORT:"3088",PUBLIC_ORIGIN:origin,BRIDGE_SECRET:secret,DB_PATH:dbPath},stdio:["ignore","pipe","pipe"]});await new Promise((ok,fail)=>{const t=setTimeout(()=>fail(Error("Server timeout")),10000);child.stdout.on("data",d=>{if(d.toString().includes("listening")){clearTimeout(t);ok()}});child.on("exit",c=>{if(c)fail(Error("Server exited "+c))})})}
async function stop(){if(child?.exitCode===null){await new Promise(ok=>{child.once("exit",ok);child.kill()})}}
const request=(p,options={})=>fetch(origin+p,{redirect:"manual",...options});
async function bridge(action,args={}){const r=await request("/api/bridge",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+secret},body:JSON.stringify({action,args})});return {status:r.status,data:await r.json()}}
test("EC2 authentication, validation, transactions, static assets and persistence",async()=>{
try{
 await start();
 assert.equal((await request("/api/data")).status,401);
 assert.equal((await request("/api/agents/config")).status,401);
 assert.equal((await request("/api/agents/models",{method:"POST",body:"{}"})).status,401);
 assert.equal((await request("/api/bridge",{method:"POST",body:"{}"})).status,401);
 const failedImport=await request("/api/import",{method:"POST",headers:{Authorization:"Bearer "+secret},body:JSON.stringify({folders:[{id:"f",name:"test",color:"blue",createdAt:"2026-11-01"}],tasks:[{id:"t",title:"invalid",folderId:"missing"}]})});
 assert.equal(failedImport.status,400);assert.equal((await bridge("list")).data.folders.length,0);
 const f=await bridge("create_folder",{name:"시험",color:"blue"});assert.equal(f.status,200);
 const t=await bridge("create_task",{title:"실제 저장 테스트",folderId:f.data.id,due:"2026-11-01",scheduledFor:"2026-11-01"});assert.equal(t.status,200);
 assert.equal((await bridge("create_task",{title:"오류",due:"2026-02-31"})).status,400);
 assert.equal((await bridge("create_task",{title:"오류",folderId:"missing"})).status,400);
 assert.equal((await bridge("create_task",{title:"  "})).status,400);
 assert.equal((await bridge("create_task",{title:"bad quest",questType:"fake"})).status,400);
 assert.equal((await bridge("update_task",{id:t.data.id,questType:"fake"})).status,400);
 assert.equal(t.data.questType,"general");
 assert.equal((await bridge("update_task",{id:t.data.id,questType:"work"})).data.questType,"general");await bridge("update_folder",{id:f.data.id,name:"시험",color:"blue",questType:"work"});assert.equal((await bridge("list")).data.tasks.find(row=>row.id===t.data.id).questType,"work");

 assert.equal((await bridge("create_task",{title:"bad day",scheduledFor:"2026-02-31"})).status,400);
 const planned=await bridge("create_task",{title:"달력 판정",scheduledFor:new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Seoul"})});assert.equal(planned.status,200);assert.equal(planned.data.completedAt,null);
 const firstComplete=await bridge("update_task",{id:planned.data.id,done:true});assert.ok(firstComplete.data.completedAt);
 const repeated=await bridge("update_task",{id:planned.data.id,done:true});assert.equal(repeated.data.completedAt,firstComplete.data.completedAt);
 assert.ok((await bridge("list")).data.activity.days.some(d=>d.date===planned.data.scheduledFor&&d.status==="raid"));
 await bridge("update_task",{id:planned.data.id,done:false});assert.equal((await bridge("list")).data.tasks.find(t=>t.id===planned.data.id).completedAt,null);
 await bridge("update_task",{id:planned.data.id,scheduledFor:"2026-01-01",done:true});assert.equal((await bridge("list")).data.activity.days.find(d=>d.date==="2026-01-01").status,"pending");
 await bridge("update_task",{id:planned.data.id,scheduledFor:null});assert.ok(!(await bridge("list")).data.activity.days.some(d=>d.date==="2026-01-01"));
 await bridge("delete_task",{id:planned.data.id});

 assert.equal((await bridge("update_task",{id:t.data.id,reaction:"chi-01"})).status,400);
 const finished=await bridge("update_task",{id:t.data.id,done:true,starred:true,reaction:"chi-01"});assert.equal(finished.data.done,true);assert.equal(finished.data.reaction,"chi-01");
 assert.equal((await bridge("update_task",{id:t.data.id,reaction:"../../private"})).status,400);
 assert.equal((await bridge("update_task",{id:t.data.id,reaction:"usa-11"})).status,400);
 assert.equal((await bridge("update_task",{id:t.data.id,reaction:null})).data.reaction,null);
 await bridge("update_task",{id:t.data.id,reaction:"usa-07"});
 const undone=await bridge("update_task",{id:t.data.id,done:false});assert.equal(undone.data.reaction,null);
 assert.equal((await bridge("update_task",{id:t.data.id,reaction:"usa-07"})).status,400);
 await bridge("update_task",{id:t.data.id,done:true,reaction:"usa-07"});
 await bridge("delete_folder",{id:f.data.id});assert.equal((await bridge("list")).data.tasks[0].folderId,"inbox");
 const login=await request("/signin-with-chatgpt");assert.equal(login.status,303);
 const state=new URL(login.headers.get("location")).searchParams.get("state"),stateCookie=login.headers.getSetCookie()[0].split(";")[0];
 const ticket=sign({purpose:"login",sub:"owner",state,jti:randomUUID(),exp:Math.floor(Date.now()/1000)+60});
 const callback="/auth/callback?state="+state+"&ticket="+ticket;
 assert.equal((await request(callback)).status,401);
 const auth=await request(callback,{headers:{Cookie:stateCookie}});assert.equal(auth.status,303);
 const session=auth.headers.getSetCookie()[0].split(";")[0];
 const aiConfig=await request("/api/agents/config",{headers:{Cookie:session}});assert.equal(aiConfig.status,200);assert.deepEqual(await aiConfig.json(),{provider:"factchat",ready:false,model:"",baseUrl:"https://factchat-cloud.mindlogic.ai/v1/gateway"});
 assert.equal((await request("/api/agents/config",{method:"POST",headers:{Cookie:session,Origin:"https://evil.invalid"},body:"{}"})).status,403);
 const owned=await bridge("create_folder",{name:"우사기",agentId:"usa"});assert.equal(owned.data.agentId,"usa");assert.equal((await bridge("create_folder",{name:"중복",agentId:"usa"})).status,400);assert.equal((await bridge("update_folder",{id:owned.data.id,name:"생활",color:"green"})).data.agentId,"usa");await bridge("delete_folder",{id:owned.data.id});

 assert.equal((await request(callback,{headers:{Cookie:stateCookie}})).status,401);
 assert.equal((await request("/api/data",{headers:{Cookie:session}})).status,200);
 assert.equal((await request("/api/data",{method:"POST",headers:{Cookie:session,Origin:"https://evil.invalid"},body:JSON.stringify({action:"delete_task",args:{id:t.data.id}})})).status,403);
 const changed=await request("/api/data",{method:"POST",headers:{Cookie:session,Origin:origin,"Content-Type":"application/json"},body:JSON.stringify({action:"update_task",args:{id:t.data.id,title:"브라우저 저장"}})});assert.equal(changed.status,200);
 assert.equal((await request("/api/data",{headers:{Cookie:session+"tamper"}})).status,401);
 const expired=sign({purpose:"session",sub:"owner",exp:Math.floor(Date.now()/1000)-1});assert.equal((await request("/api/data",{headers:{Cookie:"chi_session="+expired}})).status,401);
 const home=await request("/");assert.equal(home.status,200);assert.ok((await home.text()).includes("/favicon.svg?v=usagi-02"));
 const favicon=await request("/favicon.svg");assert.equal(favicon.status,200);assert.equal(favicon.headers.get("content-type"),"image/svg+xml");assert.ok((await favicon.text()).includes("data:image/png;base64,"));
 const image=await request("/characters/chiikawa.png");assert.equal(image.status,200);assert.equal(image.headers.get("content-type"),"image/png");
 await stop();await start();
 const persisted=(await bridge("list")).data.tasks[0];assert.equal(persisted.title,"브라우저 저장");assert.equal(persisted.done,true);assert.equal(persisted.reaction,"usa-07");assert.equal(persisted.questType,"general");assert.equal((await bridge("list")).data.activity.licenses.find(l=>l.id==="work").count,0);
 await bridge("delete_task",{id:t.data.id});assert.equal((await bridge("list")).data.tasks.length,0);

 const questFolder=await bridge("create_folder",{name:"폴더 종류",questType:"raid"});const inherited=await bridge("create_task",{title:"폴더 귀속",folderId:questFolder.data.id,questType:"alcohol"});assert.equal(inherited.data.questType,"raid");
 await bridge("delete_task",{id:inherited.data.id});await bridge("update_folder",{id:questFolder.data.id,name:"폴더 종류",color:"green",questType:"weeding"});assert.equal((await bridge("restore_task",{id:inherited.data.id})).data.questType,"weeding");
 const originalDates=(await bridge("list")).data.tasks.find(t=>t.id===inherited.data.id);const movedQuest=await bridge("update_task",{id:inherited.data.id,folderId:"inbox"});assert.equal(movedQuest.data.questType,"general");assert.equal(movedQuest.data.scheduledFor,originalDates.scheduledFor);await bridge("delete_task",{id:inherited.data.id});await bridge("delete_folder",{id:questFolder.data.id});
 const nowDay=new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Seoul"});
 const noDate=await bridge("create_task",{title:"날짜 없음"});assert.equal(noDate.data.scheduledFor,nowDay);
 const nullDate=await bridge("create_task",{title:"빈 날짜",scheduledFor:null});assert.equal(nullDate.data.scheduledFor,nowDay);
 const late=await bridge("create_task",{title:"지난 미완료",scheduledFor:"2026-01-01"});
 const doneLate=await bridge("create_task",{title:"지난 완료",scheduledFor:"2026-01-01",done:true});
 const future=await bridge("create_task",{title:"미래",scheduledFor:"2099-01-01"});
 const trashed=await bridge("create_task",{title:"삭제된 일정",scheduledFor:"2026-01-01"});await bridge("delete_task",{id:trashed.data.id});
 const deletedAt=(await bridge("list")).data.deletedTasks.find(t=>t.id===trashed.data.id).deletedAt;await bridge("delete_task",{id:trashed.data.id});assert.equal((await bridge("list")).data.deletedTasks.find(t=>t.id===trashed.data.id).deletedAt,deletedAt);
 assert.equal((await bridge("update_task",{id:trashed.data.id,done:true})).status,400);
 const moved=await bridge("postpone_tasks");assert.equal(moved.data.moved,1);const afterMove=(await bridge("list")).data;
 assert.equal(afterMove.tasks.find(t=>t.id===late.data.id).scheduledFor,nowDay);assert.equal(afterMove.tasks.find(t=>t.id===doneLate.data.id).scheduledFor,"2026-01-01");assert.equal(afterMove.tasks.find(t=>t.id===future.data.id).scheduledFor,"2099-01-01");assert.equal(afterMove.deletedTasks.find(t=>t.id===trashed.data.id).scheduledFor,"2026-01-01");assert.equal((await bridge("postpone_tasks")).data.moved,0);
 await stop();await start();assert.ok((await bridge("list")).data.deletedTasks.some(t=>t.id===trashed.data.id));assert.equal((await bridge("restore_task",{id:trashed.data.id})).data.scheduledFor,"2026-01-01");
 const profiles=(await bridge("list")).data.agents;assert.equal(profiles.length,5);
 const profileRequest=async args=>{const r=await request("/api/agents/profiles",{method:"POST",headers:{Cookie:session,Origin:origin,"Content-Type":"application/json"},body:JSON.stringify(args)});return {status:r.status,data:await r.json()}};
 const custom=await profileRequest({name:"카니",role:"독서",instructions:"두 단계씩 나눠줘",folderName:"독서 노트",questType:"general",color:"pink",portraitId:"kani"});assert.equal(custom.status,200);assert.match(custom.data.id,/^agent-/);
 const ownedCustom=await bridge("create_folder",{name:"독서",agentId:custom.data.id});const customTask=await bridge("create_task",{title:"책 읽기",folderId:ownedCustom.data.id});
 assert.equal((await profileRequest({...custom.data,instructions:"한 단계로 정리"})).data.instructions,"한 단계로 정리");
 await profileRequest({action:"delete",id:custom.data.id});const removed=(await bridge("list")).data;assert.ok(!removed.agents.some(a=>a.id===custom.data.id));assert.equal(removed.folders.find(f=>f.id===ownedCustom.data.id).agentId,null);assert.ok(removed.tasks.some(t=>t.id===customTask.data.id));
 await stop();await start();assert.ok(!(await bridge("list")).data.agents.some(a=>a.id===custom.data.id));

 const sorted=rows=>rows.toSorted((a,b)=>a.sortOrder-b.sortOrder).map(t=>t.id);
 const orderBefore=(await bridge("list")).data.tasks;const chosen=[noDate.data.id,future.data.id],hiddenBefore=sorted(orderBefore).filter(id=>!chosen.includes(id));
 assert.equal((await bridge("reorder_tasks",{ids:[future.data.id,noDate.data.id]})).status,200);const orderAfter=(await bridge("list")).data.tasks;assert.deepEqual(sorted(orderAfter).filter(id=>chosen.includes(id)),[future.data.id,noDate.data.id]);assert.deepEqual(sorted(orderAfter).filter(id=>!chosen.includes(id)),hiddenBefore);
 assert.equal((await bridge("reorder_tasks",{ids:[noDate.data.id,noDate.data.id]})).status,400);assert.equal((await bridge("reorder_tasks",{ids:["missing"]})).status,400);
 await bridge("delete_task",{id:future.data.id});assert.equal((await bridge("reorder_tasks",{ids:[future.data.id]})).status,400);await bridge("restore_task",{id:future.data.id});assert.equal(sorted((await bridge("list")).data.tasks).at(-1),future.data.id);
 const persistedOrder=sorted((await bridge("list")).data.tasks);await stop();await start();assert.deepEqual(sorted((await bridge("list")).data.tasks),persistedOrder);
 await profileRequest({action:"delete",id:"usa"});await stop();await start();assert.ok(!(await bridge("list")).data.agents.some(a=>a.id==="usa"));
 await stop();dbPath=join(dir,"legacy.sqlite");const legacy=new DatabaseSync(dbPath);legacy.exec("CREATE TABLE tasks(id TEXT PRIMARY KEY,title TEXT NOT NULL,notes TEXT NOT NULL DEFAULT '',folderId TEXT NOT NULL DEFAULT 'inbox',due TEXT,starred INTEGER NOT NULL DEFAULT 0,done INTEGER NOT NULL DEFAULT 0,createdAt TEXT NOT NULL)");legacy.prepare("INSERT INTO tasks(id,title,notes,folderId,due,starred,done,createdAt) VALUES(?,?,?,?,?,?,?,?)").run("old-task","기존 할 일 유지","메모","inbox",null,0,0,"2026-11-01");legacy.close();
 await start();const migrated=(await bridge("list")).data.tasks[0];assert.equal(migrated.title,"기존 할 일 유지");assert.equal(migrated.notes,"메모");assert.equal(migrated.reaction,null);
 await bridge("update_task",{id:"old-task",done:true,reaction:"hachi-02"});await stop();await start();assert.equal((await bridge("list")).data.tasks[0].reaction,"hachi-02");
}finally{await stop();rmSync(dir,{recursive:true,force:true})}
});
