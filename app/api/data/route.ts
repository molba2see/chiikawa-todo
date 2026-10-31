import { execute } from "@/app/data";import { getChatGPTUser } from "@/app/chatgpt-auth";
export const dynamic="force-dynamic";
const response=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
export async function GET(){if(!await getChatGPTUser())return response({error:"로그인이 필요해요."},401);try{return response(await execute("list"))}catch{return response({error:"목록을 불러오지 못했어요."},500)}}
export async function POST(req:Request){if(!await getChatGPTUser())return response({error:"로그인이 필요해요."},401);if(req.headers.get("origin")!==new URL(req.url).origin)return response({error:"허용되지 않은 요청이에요."},403);try{const b=await req.json() as {action:string;args?:unknown};return response(await execute(b.action,b.args))}catch(e){return response({error:e instanceof Error?e.message:"저장하지 못했어요."},400)}}

