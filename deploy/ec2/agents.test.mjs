import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {organizeTasks,validateTask} from "./agent-planner.mjs";
import {createFactChat} from "./factchat.mjs";
import {createAgentStore} from "./agent-store.mjs";
const task=(agentId="usa",id="a")=>({id,agentId,title:"책상 정리",notes:"",scheduledFor:null,due:null,starred:false});
test("coordinator delegates to independent specialists, bounded concurrency and forced owner",async()=>{
 const calls=[];let active=0,max=0;
 const plan=await organizeTasks({text:"내일 청소하고 발표 준비하고 알바 근무표 보기",today:"2026-11-05",generate:async p=>{calls.push(p);if(p.name==="agent_router")return {assignments:[{agentId:"usa",request:"청소"},{agentId:"rakko",request:"발표"},{agentId:"shisa",request:"근무표"}]};active++;max=Math.max(max,active);await new Promise(r=>setTimeout(r,5));active--;return {message:"정리했어요",tasks:[{...task("hachi"),title:p.name,scheduledFor:"2026-11-06"}]}}});
 assert.equal(JSON.parse(calls[1].input).assigned[0],"청소");assert.ok(!calls[1].input.includes("발표"));assert.equal(calls.length,4);assert.equal(plan.calls,4);assert.equal(max,2);assert.deepEqual(plan.tasks.map(t=>t.agentId),["usa","rakko","shisa"]);assert.equal(new Set(plan.tasks.map(t=>t.id)).size,3);assert.match(calls[1].system,/2026-11-05/);
 await assert.rejects(organizeTasks({text:"x",today:"2026-11-05",generate:async()=>({assignments:[{agentId:"unknown",request:"x"}]})}),/담당/);
 assert.throws(()=>validateTask({...task(),due:"2026-02-31"}),/날짜/);
 await assert.rejects(organizeTasks({text:"",generate:async()=>{throw Error("must not call")}}),/1~12000/);
});
test("custom agent instructions and schema are used, unspecified dates default to today",async()=>{
 const custom={id:"agent-custom",name:"카니",role:"독서",tone:"반드시 두 단계로 나누기",instructions:"반드시 두 단계로 나누기",folderName:"독서",questType:"general",color:"pink"};let calls=0;
 const p=await organizeTasks({text:"책 읽기",today:"2026-12-01",agents:[custom],generate:async args=>{calls++;if(args.name==="agent_router"){assert.deepEqual(args.schema.properties.assignments.items.properties.agentId.enum,["agent-custom"]);return {assignments:[{agentId:"agent-custom",request:"책 읽기"}]}}assert.match(args.system,/반드시 두 단계/);return {message:"정리",tasks:[{title:"책 읽기",notes:"",scheduledFor:null,due:null,starred:false}]}}});
 assert.equal(calls,2);assert.equal(p.tasks[0].agentId,"agent-custom");assert.equal(p.tasks[0].scheduledFor,"2026-12-01");assert.equal(p.tasks[0].due,null);
});
test("FactChat restricts destination, redacts keys, validates models and sends strict schemas",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"chi-factchat-")),configPath=join(dir,"ai.json"),key="test-secret-private-key";const calls=[];let status=200,finish="stop";
 const client=createFactChat({configPath,fetchImpl:async(url,opts)=>{calls.push({url,opts});return {ok:status===200,status,json:async()=>url.includes("/models/")?{data:[{id:"valid",type:"llm"},{id:"image",type:"image"}]}:{choices:[{finish_reason:finish,message:{content:'{"ok":true}'}}]}}}});
 try{assert.equal(client.publicConfig().ready,false);assert.deepEqual(await client.models(key),[{id:"valid",owner:""}]);await assert.rejects(client.save({apiKey:key,model:"bad"}),/사용할 수 없는/);await client.save({apiKey:key,model:"valid"});assert.equal(JSON.stringify(client.publicConfig()).includes(key),false);assert.equal(JSON.parse(readFileSync(configPath)).apiKey,key);
 assert.deepEqual(await client.generate({name:"tasks",schema:{type:"object"},system:"rules",input:"text"}),{ok:true});const sent=JSON.parse(calls.at(-1).opts.body);assert.equal(sent.response_format.json_schema.strict,true);assert.equal(calls.at(-1).opts.headers.Authorization,"Bearer "+key);assert.ok(calls.every(c=>c.url.startsWith("https://factchat-cloud.mindlogic.ai/v1/gateway/")));assert.ok(calls.every(c=>c.opts.redirect==="error"));
 finish="length";await assert.rejects(client.generate({}),/입력을 나눠/);status=401;await assert.rejects(client.models(key),e=>!e.message.includes(key));client.disconnect();assert.equal(client.publicConfig().ready,false);
 }finally{rmSync(dir,{recursive:true,force:true})}
});
test("apply is atomic, uses owned folders, rejects tampering and is idempotent",()=>{
 const db=new DatabaseSync(":memory:");db.exec("CREATE TABLE folders(id TEXT,name TEXT,color TEXT,agentId TEXT UNIQUE,questType TEXT); CREATE TABLE tasks(id TEXT,title TEXT,folderId TEXT,done INTEGER,scheduledFor TEXT,questType TEXT,deletedAt TEXT); CREATE TABLE agent_plans(id TEXT PRIMARY KEY,preview TEXT,createdAt TEXT,appliedAt TEXT,result TEXT)");let n=0,fail=false;
 const store=createAgentStore({db,execute:(action,a)=>{if(action==="create_folder"){const f={id:"f"+(++n),...a};db.prepare("INSERT INTO folders VALUES(?,?,?,?,?)").run(f.id,f.name,f.color,f.agentId,f.questType);return f}if(fail)throw Error("write failed");const t={id:"t"+(++n),...a};db.prepare("INSERT INTO tasks(id,title,folderId,done,scheduledFor,questType) VALUES(?,?,?,?,?,?)").run(t.id,t.title,t.folderId,0,t.scheduledFor,t.questType||"general");return t}});
 try{const plan={id:"p",tasks:[task()],createdAt:new Date().toISOString()};store.remember(plan);assert.throws(()=>store.apply({planId:"p",tasks:[task("usa","intruder")]}),/항목/);fail=true;assert.throws(()=>store.apply({planId:"p",tasks:plan.tasks}),/write failed/);assert.equal(db.prepare("SELECT count(*) n FROM folders").get().n,0);fail=false;
 const first=store.apply({planId:"p",tasks:plan.tasks});assert.equal(first.created.length,1);assert.equal(db.prepare("SELECT questType FROM folders").get().questType,"weeding");assert.equal(store.apply({planId:"p",tasks:plan.tasks}).alreadyApplied,true);assert.equal(db.prepare("SELECT count(*) n FROM tasks").get().n,1);
 store.remember({...plan,id:"p2"});assert.equal(store.apply({planId:"p2",tasks:plan.tasks}).skipped.length,1);assert.equal(db.prepare("SELECT count(*) n FROM folders").get().n,1);
 }finally{db.close()}
});
