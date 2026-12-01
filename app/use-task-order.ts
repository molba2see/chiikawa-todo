"use client";
import {useEffect,useRef,useState} from "react";
type Point={id:string;x:number;y:number;target:string|null;after:boolean};
export default function useTaskOrder(items:{id:string;title:string}[],save:(ids:string[])=>Promise<void>){
 const [drag,setDrag]=useState<Point|null>(null),ref=useRef<Point|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 function cancel(){if(timer.current)clearTimeout(timer.current);timer.current=null;ref.current=null;setDrag(null)}
 function start(e:React.PointerEvent<HTMLButtonElement>,id:string){if(e.button!==0)return;e.currentTarget.setPointerCapture(e.pointerId);const point={id,x:e.clientX,y:e.clientY,target:null,after:false};timer.current=setTimeout(()=>{ref.current=point;setDrag(point)},220)}
 function targetAt(p:Point){const node=document.elementFromPoint(p.x,p.y)?.closest<HTMLElement>("[data-task-id]"),rect=node?.getBoundingClientRect();return {...p,target:node?.dataset.taskId||null,after:!!rect&&p.y>rect.y+rect.height/2}}
 function move(e:React.PointerEvent<HTMLButtonElement>){if(!ref.current)return;const point=targetAt({...ref.current,x:e.clientX,y:e.clientY});ref.current=point;setDrag(point)}
 function end(){const p=ref.current&&targetAt(ref.current);cancel();if(!p?.target||p.target===p.id)return;const ids=items.filter(t=>t.id!==p.id).map(t=>t.id),at=ids.indexOf(p.target);if(at<0)return;ids.splice(at+(p.after?1:0),0,p.id);if(ids.join()!==items.map(t=>t.id).join())void save(ids)}
 async function step(id:string,delta:number){const ids=items.map(t=>t.id),at=ids.indexOf(id),to=at+delta;if(at<0||to<0||to>=ids.length)return;[ids[at],ids[to]]=[ids[to],ids[at]];await save(ids)}
 const active=!!drag;
 useEffect(()=>{if(!active)return;let frame:number;const scroll=()=>{const p=ref.current;if(p){if(p.y<80)window.scrollBy(0,-10);else if(p.y>window.innerHeight-80)window.scrollBy(0,10)}frame=requestAnimationFrame(scroll)};frame=requestAnimationFrame(scroll);return()=>cancelAnimationFrame(frame)},[active]);
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current)},[]);
 return {drag,start,move,end,cancel,step};
}
