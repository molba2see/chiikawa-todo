"use client";
import {useEffect,useState,useRef} from "react";
import {STICKERS} from "./stickers";
import ThemeSwitch from "./theme-switch";
import ActivityCalendar from "./activity-calendar";
import {summarizeActivity,type Activity} from "../deploy/ec2/activity.mjs";
import ReactionPicker,{reactionSticker} from "./reaction-picker";
import {Folder,Plus,Search,Sun,Star,Check,ChevronRight,Inbox,MoreHorizontal,X,Cloud,ArrowUpRight,Trash2,RefreshCw,Menu,SmilePlus,CalendarDays,Award} from "lucide-react";
type F={id:string;name:string;color:string};type T={id:string;title:string;notes:string;folderId:string;due:string|null;done:boolean;starred:boolean;createdAt:string;reaction?:string|null;scheduledFor?:string|null;completedAt?:string|null};
const empty={title:"",notes:"",folderId:"inbox",due:"",scheduledFor:"",starred:false};
const today=()=>new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Seoul"});
export const FRIENDS=[
 {id:"chi",name:"치이카와",x:0,w:335,h:362},
 {id:"hachi",name:"하치와레",x:343,w:335,h:374},
 {id:"usa",name:"우사기",x:690,w:335,h:463},
 {id:"shisa",name:"시사",x:2636,w:400,h:355},
 {id:"kurimanju",name:"쿠리만쥬",x:1457,w:308,h:365},
 {id:"momonga",name:"모몽가",x:1035,w:419,h:391},
 {id:"kani",name:"카니",x:3456,w:310,h:424},
 {id:"rakko",name:"랏코",x:2289,w:340,h:362},
 {id:"pajamas",name:"파자마 파티즈",x:3037,w:415,h:333},
];
export function Friend({kind="chi",size=110}:{kind?:string;size?:number}){
 const f=FRIENDS.find(f=>f.id===kind)||FRIENDS[0];
 return <svg className={"friend friend-"+f.id} width={size} height={size} viewBox={f.x+" 0 "+f.w+" "+f.h} role="img" aria-label={f.name} overflow="hidden"><image href="/characters/friends.png" width="3766" height="463"/></svg>;
}
function Sticker({index=0}:{index?:number}){const s=STICKERS[index%STICKERS.length];return <img className="character-sticker" src={s.src} alt="" aria-hidden="true" draggable={false} width="110" height="100"/>;}
export default function Todo(){
const [reactionTask,setReactionTask]=useState<T|null>(null);
const [authPrompt,setAuthPrompt]=useState(false);
const [login,setLogin]=useState({provider:"chatgpt",signInPath:"/signin-with-chatgpt?return_to=%2F"});
useEffect(()=>{const issue=new URLSearchParams(window.location.search).get("auth_error");if(issue){setError(issue==="account_not_allowed"?"허용된 Google 계정으로 로그인해 주세요.":issue==="cancelled"?"Google 로그인이 취소됐어요.":"로그인이 만료됐어요. 다시 로그인해 주세요.");window.history.replaceState(null,"",window.location.pathname)}fetch("/api/auth/config").then(r=>r.ok?r.json():null).then(c=>{const config=c as {provider:string;signInPath:string}|null;if(config?.signInPath)setLogin(config)}).catch(()=>{});},[]);


const [data,setData]=useState<{folders:F[];tasks:T[];activity?:Activity}>({folders:[],tasks:[]});const [view,setView]=useState("all");const [search,setSearch]=useState("");const [loading,setLoading]=useState(true);const [error,setError]=useState("");const [auth,setAuth]=useState(false);const [saving,setSaving]=useState(false);const [online,setOnline]=useState(true);const [modal,setModal]=useState<"task"|"folder"|null>(null);const [editing,setEditing]=useState<string|null>(null);const [draft,setDraft]=useState(empty);const [fd,setFd]=useState({name:"",color:"pink"});const [toast,setToast]=useState("");const [mobile,setMobile]=useState(false);const [filter,setFilter]=useState("active");const [sort,setSort]=useState("created");const [confirm,setConfirm]=useState<{action:string;id:string}|null>(null);const refreshId=useRef(0);
async function refresh(){const n=++refreshId.current;try{const r=await fetch("/api/data",{cache:"no-store"});if(r.status===401){setAuth(true);return}if(!r.ok)throw Error("목록을 불러오지 못했어요. 다시 시도해 주세요.");const d=await r.json() as {folders:F[];tasks:T[];activity?:Activity};if(n===refreshId.current){setData(d);setAuth(false);setError("");setOnline(true)}}catch(e){setError((e as Error).message);setOnline(false)}finally{setLoading(false)}}
useEffect(()=>{refresh();const interval=setInterval(refresh,30000);const focus=()=>refresh();window.addEventListener("focus",focus);return()=>{clearInterval(interval);window.removeEventListener("focus",focus)}},[]);
useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(""),2800);return()=>clearTimeout(t)},[toast]);
useEffect(()=>{if(!modal&&!confirm)return;const fn=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!saving){setModal(null);setConfirm(null)}};window.addEventListener("keydown",fn);return()=>window.removeEventListener("keydown",fn)},[modal,confirm,saving]);
async function act(action:string,args:object){setSaving(true);setError("");try{const r=await fetch("/api/data",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,args})});const result=await r.json() as {error?:string};if(r.status===401){setAuth(true);setAuthPrompt(true);throw Error("로그인이 만료됐어요. 다시 로그인한 뒤 저장해 주세요.")}if(!r.ok)throw Error(result.error||"저장에 실패했어요.");await refresh();return true}catch(e){setError((e as Error).message);return false}finally{setSaving(false)}}
const folders=[{id:"inbox",name:"보관함",color:"pink"},...data.folders];
const currentFolder=folders.find(f=>f.id===view);const titles:Record<string,string>={all:"모든 할 일",today:"오늘 할 일",starred:"중요한 할 일",done:"완료한 할 일",calendar:"토벌 · 제초 달력",certificates:"나의 자격증첩"};
const title=titles[view]||currentFolder?.name||"모든 할 일";
const incomplete=data.tasks.filter(t=>!t.done),completed=data.tasks.filter(t=>t.done),dated=today();
const activity=data.activity||summarizeActivity(data.tasks,dated);
const base=data.tasks.filter(t=>(view==="all"||view==="today"&&t.scheduledFor===dated||view==="starred"&&t.starred||view==="done"&&t.done||t.folderId===view)&&(!search||(t.title+" "+t.notes).toLowerCase().includes(search.toLowerCase())));
const visible=base.filter(t=>view==="done"||filter==="all"||filter==="done"?view==="done"||filter==="all"||t.done:!t.done).sort((a,b)=>sort==="due"?(a.due||"9999").localeCompare(b.due||"9999"):sort==="star"?Number(b.starred)-Number(a.starred):b.createdAt.localeCompare(a.createdAt));
const percent=data.tasks.length?Math.round(completed.length/data.tasks.length*100):0;
function go(v:string){setView(v);setFilter("active");setMobile(false);window.scrollTo({top:0})}
function openReaction(t:T){setError("");setReactionTask(t)}
async function chooseReaction(reaction:string|null){if(!reactionTask)return;if(await act("update_task",{id:reactionTask.id,reaction})){setReactionTask(null);setToast(reaction?"기분도 함께 남겼어요":"감정을 지웠어요")}}
async function toggleComplete(t:T){if(await act("update_task",{id:t.id,done:!t.done})){if(t.done)setToast("완료를 취소했어요");else openReaction({...t,done:true})}}
function openTask(t?:T,date?:string){if(auth){setAuthPrompt(true);return}setError("");setEditing(t?.id||null);setDraft(t?{title:t.title,notes:t.notes,folderId:t.folderId,due:t.due||"",scheduledFor:t.scheduledFor||"",starred:t.starred}:{...empty,folderId:currentFolder?.id||"inbox",scheduledFor:date||dated,due:""});setModal("task")}
function openFolder(f?:F){if(auth){setAuthPrompt(true);return}setError("");setEditing(f?.id||null);setFd(f?{name:f.name,color:f.color}:{name:"",color:"pink"});setModal("folder")}
async function save(e:React.FormEvent){e.preventDefault();const ok=modal==="task"?await act(editing?"update_task":"create_task",{...draft,due:draft.due||null,scheduledFor:draft.scheduledFor||null,...(editing?{id:editing}:{})}):await act(editing?"update_folder":"create_folder",{...fd,...(editing?{id:editing}:{})});if(ok){setModal(null);setToast("저장했어요")}}
const nav=(id:string,label:string,icon:React.ReactNode,count:number)=><button className={"nav "+(view===id?"selected":"")} onClick={()=>go(id)}>{icon}<span>{label}</span><small>{count}</small></button>;
return <div className="app">
{mobile&&<button className="scrim" aria-label="메뉴 닫기" onClick={()=>setMobile(false)}/>}
<aside className={mobile?"sidebar open":"sidebar"}>
<a className="brand" href="/"><span className="brand-face"><Friend size={51}/></span><span>할 일 노트<small>먼작귀와 함께</small></span></a>
<div className="notebook-label">할 일</div>
<nav aria-label="할 일 보기">
{nav("all","모든 할 일",<Inbox size={19}/>,incomplete.length)}
{nav("today","오늘 할 일",<Sun size={19}/>,incomplete.filter(t=>t.scheduledFor===dated).length)}
{nav("starred","중요한 할 일",<Star size={19}/>,incomplete.filter(t=>t.starred).length)}
{nav("done","완료한 할 일",<Check size={19}/>,completed.length)}
{nav("calendar","토벌 · 제초 달력",<CalendarDays size={19}/>,activity.raidDays)}
{nav("certificates","나의 자격증첩",<Award size={19}/>,activity.certificates.filter(c=>c.earnedOn).length)}
</nav>
<div className="folder-heading"><span>나의 폴더</span><button className="icon" onClick={()=>openFolder()} aria-label="폴더 추가"><Plus size={18}/></button></div>
<nav aria-label="폴더">{folders.map(f=><div className="folder-line" key={f.id}><button className={"nav "+(view===f.id?"selected":"")} onClick={()=>go(f.id)}><Folder size={19} className={f.color}/><span>{f.name}</span><small>{incomplete.filter(t=>t.folderId===f.id).length}</small></button>{f.id!=="inbox"&&<button className="folder-edit icon" onClick={()=>openFolder(f)} aria-label={f.name+" 폴더 수정"}><MoreHorizontal size={15}/></button>}</div>)}</nav>
<button className="new-folder" onClick={()=>openFolder()}><Plus size={16}/> 새 폴더 만들기</button>
<div className="sidebar-bottom"><div className="sidebar-friends">{FRIENDS.map(f=><Friend key={f.id} kind={f.id} size={48}/>)}</div><div className="private"><span className="dot"/><span>비공개</span></div></div>
</aside>
<main className="character-overload">
<header><div className="breadcrumb"><button className="icon mobile-menu" aria-label="폴더 메뉴 열기" onClick={()=>setMobile(true)}><Menu size={21}/></button><span>할 일 노트</span><ChevronRight size={14}/><strong>{title}</strong></div><div className="header-actions"><ThemeSwitch/><span className="cloud"><Cloud size={16}/>{loading?"불러오는 중":online?"저장됨":"연결 확인 필요"}</span></div></header>
<div className="content">
{view!=="calendar"&&view!=="certificates"&&<><div className="page-top"><div className="heading-stickers" aria-hidden="true"><Sticker index={0}/><Sticker index={20}/></div><div><div className="eyebrow">{new Date().toLocaleDateString("ko-KR",{month:"long",day:"numeric",weekday:"long",timeZone:"Asia/Seoul"})}</div><h1>{title}</h1><p>{view==="today"?"오늘 하기로 배정한 할 일을 모았어요.":view==="starred"?"별표로 표시한 할 일이에요.":view==="done"?"완료한 일을 확인할 수 있어요.":currentFolder?"이 폴더에 담긴 할 일을 확인하세요.":"폴더별로 정리하고 하나씩 체크하세요."}</p></div><button className="primary top-add" onClick={()=>openTask()} disabled={loading}><Plus size={18}/> 할 일 추가</button></div>
<section className="hero"><div className="hero-copy"><span className="hero-label">오늘의 체크리스트</span><h2>{incomplete.filter(t=>t.scheduledFor===dated).length}개</h2><p>오늘 하기로 한 할 일{incomplete.some(t=>t.due&&t.due<dated)&&<> · 기한 지남 {incomplete.filter(t=>t.due&&t.due<dated).length}개</>}</p><button className="hero-link" onClick={()=>go("today")}>오늘 할 일 보기 <ChevronRight size={15}/></button></div><div className="cast-parade" aria-label="치이카와, 하치와레, 우사기">{FRIENDS.slice(0,3).map(f=><div className={"cast-member cast-"+f.id} key={f.id}><Friend kind={f.id} size={130}/></div>)}</div></section>
<div className="summary"><div className="summary-text"><span><strong>전체 진행률</strong><small>{data.tasks.length?<>전체 {data.tasks.length}개 중 <b>{completed.length}개</b> 완료</>:"등록한 할 일이 없어요"}</small></span></div><div className="progress-area"><div className="progress-label"><span>완료</span><strong>{percent}%</strong></div><div className="progress-track"><div style={{width:percent+"%"}}/></div></div></div>
</>}
{auth&&<div className="notice">나만의 노트를 열려면 로그인해 주세요. <a href={login.signInPath} target="_top">{login.provider==="google"?"Google로 로그인":"ChatGPT로 로그인"} <ArrowUpRight size={15}/></a></div>}
{error&&<div className="notice error" role="alert"><span>{error.length>150?"내용을 확인하고 다시 시도해 주세요.":error}</span><button onClick={()=>refresh()}><RefreshCw size={15}/> 다시 불러오기</button></div>}
{view==="calendar"||view==="certificates"?<ActivityCalendar tasks={data.tasks} activity={activity} certificates={view==="certificates"} saving={saving} onAdd={date=>openTask(undefined,date)} onEdit={t=>openTask(t)} onComplete={toggleComplete} onMove={async(t,date)=>{if(await act("update_task",{id:t.id,scheduledFor:date}))setToast("할 날짜를 옮겼어요")}}/>:<section className="tasks-section"><div className="list-sitters" aria-hidden="true"><Sticker index={8}/><Sticker index={22}/><Sticker index={32}/></div><div className="list-heading"><h2>할 일 목록 <span>{base.filter(t=>!t.done).length}</span></h2><label className="search"><Search size={17}/><input aria-label="할 일 검색" placeholder="할 일 찾기" value={search} onChange={e=>setSearch(e.target.value)}/>{search&&<button className="icon" aria-label="검색 지우기" onClick={()=>setSearch("")}><X size={14}/></button>}</label></div>
<div className="list-toolbar"><div className="tabs">{view!=="done"&&[["active","할 일"],["done","완료"],["all","전체"]].map(([v,label])=><button className={filter===v?"active":""} key={v} onClick={()=>setFilter(v)}>{label}</button>)}{view==="done"&&<span>완료한 할 일</span>}</div><select aria-label="할 일 정렬" value={sort} onChange={e=>setSort(e.target.value)}><option value="created">최근 추가순</option><option value="due">마감일순</option><option value="star">중요한 순</option></select></div>
<div className="task-list" aria-busy={loading}>{loading?<div className="empty"><span className="spinner"/>불러오는 중…</div>:visible.length?visible.map(t=>{const f=folders.find(f=>f.id===t.folderId),feeling=reactionSticker(t.reaction);return <article className={"task "+(t.done?"is-done":"")} key={t.id}><button className="checkbox" disabled={saving} aria-label={t.title+(t.done?" 완료 취소":" 완료")} aria-pressed={t.done} onClick={()=>toggleComplete(t)}>{t.done&&<Check size={15}/>}</button><button className="task-body" onClick={()=>openTask(t)}><strong>{t.title}</strong>{t.notes&&<p>{t.notes}</p>}<div className="task-meta">{t.scheduledFor&&<span>할 날짜 {t.scheduledFor===dated?"오늘":t.scheduledFor}</span>}<span className={"tag "+(f?.color||"pink")}><Folder size={11}/>{f?.name||"보관함"}</span>{t.due&&<span className={t.due<dated&&!t.done?"overdue":t.scheduledFor===dated?"today-date":""}>{t.scheduledFor===dated?"오늘":t.due.slice(5).replace("-","월 ")+"일"}{t.due<dated&&!t.done?" · 기한 지남":""}</span>}</div></button>{t.done&&<button className={"task-reaction "+(feeling?"has-reaction":"")} disabled={saving} onClick={()=>openReaction(t)} aria-label={t.title+(feeling?" 감정 바꾸기":" 끝낸 기분 남기기")}>{feeling?<img src={feeling.src} alt="선택한 감정 스티커" width="54" height="48"/>:<><SmilePlus size={18}/><span>기분</span></>}</button>}<button disabled={saving} className={"star icon "+(t.starred?"on":"")} aria-label={t.title+" 중요 표시"+(t.starred?" 해제":"")} aria-pressed={t.starred} onClick={()=>act("update_task",{id:t.id,starred:!t.starred})}><Star size={19}/></button><button className="edit-task icon" aria-label={t.title+" 수정"} onClick={()=>openTask(t)}><MoreHorizontal size={19}/></button></article>}):<div className="empty"><div className="empty-crowd"><Sticker index={3}/><Friend kind="kani" size={95}/><Sticker index={16}/></div><h3>{search?"찾는 할 일이 없어요":filter==="done"||view==="done"?"완료한 할 일이 없어요":"등록한 할 일이 없어요"}</h3><p>{search?"다른 검색어로 찾아보세요.":"할 일을 추가하면 여기에 표시돼요."}</p>{!search&&view!=="done"&&filter!=="done"&&<button className="empty-add" onClick={()=>openTask()} disabled={loading}><Plus size={16}/> 할 일 추가</button>}</div>}</div>
<button className="add-row" onClick={()=>openTask()} disabled={loading}><Plus size={19}/><span>할 일 추가</span></button></section>
}
<footer><span>먼작귀 테마 · 개인용 할 일 노트 · ©nagano</span><a href="https://store.line.me/stickershop/product/25264193/ja" target="_blank" rel="noreferrer">스티커 · 나가노 / LINE STORE</a><a href="https://www.anime-chiikawa.jp/" target="_blank" rel="noreferrer">캐릭터 출처 · ©nagano / chiikawa committee</a></footer>
</div></main>
{authPrompt&&<div className="overlay confirm-layer" onClick={e=>{if(e.target===e.currentTarget)setAuthPrompt(false)}}><dialog open aria-labelledby="login-title"><button className="dialog-close icon" aria-label="닫기" onClick={()=>setAuthPrompt(false)}><X size={21}/></button><h2 id="login-title">로그인이 필요해요</h2><p>할 일을 저장하려면 먼저 로그인해 주세요. 작성 중인 내용은 로그인 전까지 이 화면에 남아 있어요.</p><div className="dialog-actions"><button className="cancel" onClick={()=>setAuthPrompt(false)}>닫기</button><a className="primary" href={login.signInPath} target="_top">{login.provider==="google"?"Google로 로그인":"로그인하기"} <ArrowUpRight size={15}/></a></div></dialog></div>}
{reactionTask&&<ReactionPicker task={reactionTask} saving={saving} error={error} onClose={()=>{setReactionTask(null);setError("")}} onSelect={chooseReaction}/>}
{toast&&<div className="toast" role="status"><Check size={17}/>{toast}</div>}
{modal&&<div className="overlay" onClick={e=>{if(e.target===e.currentTarget&&!saving)setModal(null)}}><dialog open aria-labelledby="dialog-title"><button className="dialog-close icon" aria-label="닫기" disabled={saving} onClick={()=>setModal(null)}><X size={21}/></button><h2 id="dialog-title">{modal==="task"?(editing?"할 일 수정":"할 일 추가"):(editing?"폴더 수정":"새 폴더")}</h2><form onSubmit={save}>{modal==="task"?<><label>제목<input autoFocus required maxLength={200} placeholder="예: 좋아하는 책 10쪽 읽기" value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label><label>메모<textarea maxLength={4000} placeholder="기억하고 싶은 내용을 적어주세요." value={draft.notes} onChange={e=>setDraft({...draft,notes:e.target.value})}/></label><div className="form-row"><label>폴더<select value={draft.folderId} onChange={e=>setDraft({...draft,folderId:e.target.value})}>{folders.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label><label>마감일<input type="date" value={draft.due} onChange={e=>setDraft({...draft,due:e.target.value})}/></label></div><label>할 날짜<input type="date" value={draft.scheduledFor} onChange={e=>setDraft({...draft,scheduledFor:e.target.value})}/><small>날짜를 비우면 달력에 배정하지 않아요.</small></label><label className="check-label"><input type="checkbox" checked={draft.starred} onChange={e=>setDraft({...draft,starred:e.target.checked})}/><Star size={16}/> 중요 표시</label></>:<><label>폴더 이름<input autoFocus required maxLength={200} placeholder="예: 공부, 일상, 하고 싶은 것" value={fd.name} onChange={e=>setFd({...fd,name:e.target.value})}/></label><fieldset><legend>폴더 색</legend><div className="colors">{["pink","blue","yellow","green","purple"].map(c=><button key={c} type="button" className={"color "+c} aria-label={c} aria-pressed={fd.color===c} onClick={()=>setFd({...fd,color:c})}>{fd.color===c&&<Check size={19}/>}</button>)}</div></fieldset></>}
{error&&<p className="form-error" role="alert">{error.length>150?"입력 내용을 확인해 주세요.":error}</p>}
<div className="dialog-actions">{editing&&<button type="button" className="delete" disabled={saving} onClick={()=>setConfirm({action:modal==="task"?"delete_task":"delete_folder",id:editing})}><Trash2 size={16}/> 삭제</button>}<button type="button" className="cancel" disabled={saving} onClick={()=>setModal(null)}>취소</button><button className="primary" disabled={saving}>{saving?"저장 중…":editing?"수정하기":"추가하기"}</button></div></form></dialog></div>}
{confirm&&<div className="overlay confirm-layer"><dialog open aria-labelledby="confirm-title"><h2 id="confirm-title">정말 삭제할까요?</h2><p>{confirm.action==="delete_folder"?"폴더 안의 할 일은 보관함으로 옮겨져요.":"삭제한 할 일은 되돌릴 수 없어요."}</p><div className="dialog-actions"><button className="cancel" disabled={saving} onClick={()=>setConfirm(null)}>취소</button><button className="primary" disabled={saving} onClick={async()=>{if(await act(confirm.action,{id:confirm.id})){if(confirm.action==="delete_folder"&&view===confirm.id)go("inbox");setConfirm(null);setModal(null);setToast("정리했어요")}}}>삭제하기</button></div></dialog></div>}
</div>}


