"use client";
import {useId} from "react";
import {agentById,type Agent} from "../deploy/ec2/agent-catalog.mjs";
export default function AgentPortrait({id,size=64,agent}:{id:string;size?:number;agent?:Agent}){
 const clip=useId(),a=agent||agentById(id);if(!a)return null;const p=a.portrait;
 return <svg className="friend" width={size} height={size} viewBox={`${p.x} 0 ${p.w} ${p.h}`} role="img" aria-label={a.name} overflow="hidden"><defs><clipPath id={clip}><rect x={p.x} width={p.w} height={p.h}/></clipPath></defs><image clipPath={`url(#${clip})`} href="/characters/friends.png" width="3766" height="463"/></svg>;
}
