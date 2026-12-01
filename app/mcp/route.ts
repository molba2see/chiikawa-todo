import {execute} from "@/app/data";
export const dynamic="force-dynamic";
const text={type:"string"};const colors={type:"string",enum:["pink","blue","yellow","green","purple"]};
const agentId={type:["string","null"],description:"폴더 담당 친구. 각 친구는 폴더 하나를 담당합니다. null은 일반 폴더."};
const folderQuest={type:"string",enum:["general","weeding","raid","work","alcohol"],description:"폴더 안의 모든 할 일에 적용할 퀘스트 종류"};
const props={title:{type:"string",description:"할 일 제목"},notes:text,folderId:text,due:{type:["string","null"],description:"YYYY-MM-DD, 날짜 제거 시 null"},scheduledFor:{type:["string","null"],description:"달력에 배정할 날짜 YYYY-MM-DD. null은 날짜 미정. 새 할 일 기본값은 오늘."},starred:{type:"boolean"},done:{type:"boolean"},reaction:{type:["string","null"],description:"완료 후 감정 스티커 ID. chi-01~10, hachi-01~10, momonga-01~10, usa-01~10. null은 지우기."}};
const tool=(name:string,description:string,properties:object,required:string[]=[])=>({name,description,inputSchema:{type:"object",properties,required,additionalProperties:false}});
const tools=[tool("reorder_tasks","지정한 할 일의 순서를 저장합니다. 생략한 할 일의 상대 위치는 유지합니다.",{ids:{type:"array",items:text}},["ids"]),tool("postpone_tasks","지난 날짜의 미완료 할 일을 모두 오늘로 미룹니다. 완료·삭제·미래 일정은 제외합니다.",{}),tool("list","모든 폴더와 할 일을 조회합니다.",{}),tool("create_task","할 일을 추가합니다.",props,["title"]),tool("update_task","ID로 할 일의 제목, 메모, 폴더, 기한, 중요 또는 완료 상태를 변경합니다.",{id:text,...props},["id"]),tool("delete_task","할 일을 삭제한 할 일로 옮깁니다. 복원할 수 있습니다.",{id:text},["id"]),tool("restore_task","삭제한 할 일을 기존 폴더에 복원합니다.",{id:text},["id"]),tool("create_folder","할 일 폴더를 만듭니다.",{name:text,color:colors,agentId,questType:folderQuest},["name"]),tool("update_folder","폴더 이름과 색을 변경합니다.",{id:text,name:text,color:colors,agentId,questType:folderQuest},["id","name","color"]),tool("delete_folder","폴더를 삭제하고 안의 할 일은 기본 보관함으로 옮깁니다.",{id:text},["id"])];
export async function POST(req:Request){

 let b:{id?:string|number;method?:string;params?:{name?:string;arguments?:unknown}};try{b=await req.json() as typeof b}catch{return Response.json({jsonrpc:"2.0",id:null,error:{code:-32700,message:"Parse error"}},{status:400})}
 const reply=(result:unknown)=>Response.json({jsonrpc:"2.0",id:b.id??null,result});
 if(b.method==="server/discover")return reply({supportedVersions:["2026-07-28"],capabilities:{tools:{}}});
 if(b.method==="initialize")return reply({protocolVersion:"2025-03-26",capabilities:{tools:{}},serverInfo:{name:"chiikawa-todo",version:"1.0.0"}});
 if(b.method==="notifications/initialized")return new Response(null,{status:202});
 if(b.method==="tools/list")return reply({tools});
 if(b.method==="tools/call"){if(!req.headers.get("oai-authenticated-user-id"))return new Response("Unauthorized",{status:401});try{const t=tools.find(t=>t.name===b.params?.name);if(!t)throw new Error("Unknown tool");return reply({content:[{type:"text",text:JSON.stringify(await execute(t.name,b.params?.arguments))}]})}catch(e){return reply({isError:true,content:[{type:"text",text:e instanceof Error?e.message:"작업 실패"}]})}}
 return Response.json({jsonrpc:"2.0",id:b.id??null,error:{code:-32601,message:"Method not found"}});}



