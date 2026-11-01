"use client";
import{useEffect,useRef,useState}from"react";import{Check,X}from"lucide-react";import{STICKERS}from"./stickers";
export function stickerId(src:string){return src.slice(src.lastIndexOf("/")+1,-4)}
export function reactionSticker(id?:string|null){return STICKERS.find(s=>stickerId(s.src)===id)}
type Props={task:{id:string;title:string;reaction?:string|null};saving:boolean;error:string;onClose:()=>void;onSelect:(id:string|null)=>Promise<void>};
export default function ReactionPicker({task,saving,error,onClose,onSelect}:Props){
 const dialog=useRef<HTMLDialogElement>(null);const [filter,setFilter]=useState("all");
 useEffect(()=>{const previous=document.activeElement as HTMLElement|null;const previousOverflow=document.body.style.overflow;document.body.style.overflow="hidden";dialog.current?.showModal();return()=>{document.body.style.overflow=previousOverflow;previous?.focus()}},[]);
 const stickers=STICKERS.filter(s=>filter==="all"||s.character===filter);
 return <dialog ref={dialog} className="reaction-dialog" aria-labelledby="reaction-title" onCancel={e=>{e.preventDefault();if(!saving)onClose()}} onClick={e=>{if(e.target===e.currentTarget&&!saving){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)onClose()}}}>
 <div className="reaction-heading"><span className="reaction-check"><Check size={20}/></span><button className="icon" aria-label="나중에 고르기" disabled={saving} onClick={onClose}><X size={20}/></button></div>
 <h2 id="reaction-title">끝낸 기분은 어때요?</h2><p className="reaction-task-title">{task.title}</p>
 <div className="reaction-tabs" aria-label="스티커 캐릭터">{[["all","전체"],["chi","치이카와"],["hachi","하치와레"],["momonga","모몽가"],["usa","우사기"]].map(([v,label])=><button key={v} disabled={saving} className={filter===v?"active":""} aria-pressed={filter===v} onClick={()=>setFilter(v)}>{label}</button>)}</div>
 <div className="reaction-grid" aria-busy={saving}>{stickers.map((s,i)=>{const id=stickerId(s.src);return <button key={id} disabled={saving} className={task.reaction===id?"selected":""} aria-label={s.name+" 감정 스티커 "+id.split("-")[1]+" 선택"} aria-pressed={task.reaction===id} onClick={()=>onSelect(id)} autoFocus={i===0}><img src={s.src} alt="" width="106" height="98" loading="lazy"/>{task.reaction===id&&<Check size={15}/>}</button>})}</div>
 {error&&<p className="form-error" role="alert">{error.length>150?"저장하지 못했어요. 다시 골라주세요.":error}</p>}
 <div className="reaction-actions">{task.reaction&&<button className="reaction-remove" disabled={saving} onClick={()=>onSelect(null)}>감정 지우기</button>}<span>{saving?"기분을 저장하고 있어요…":"완료한 할 일에 함께 남겨요."}</span><button className="cancel" disabled={saving} onClick={onClose}>{task.reaction?"닫기":"나중에"}</button></div>
 </dialog>
}

