"use client";
import{useEffect,useState}from"react";import{Moon,Sun,Monitor}from"lucide-react";
type Preference="system"|"light"|"dark";
export default function ThemeSwitch(){
const [mode,setMode]=useState<Preference>("system");const [dark,setDark]=useState(false);
useEffect(()=>{const sync=()=>{setMode((document.documentElement.dataset.themePreference||"system") as Preference);setDark(document.documentElement.dataset.theme==="dark")};sync();window.addEventListener("theme-applied",sync);return()=>window.removeEventListener("theme-applied",sync)},[]);
return <label className="theme-switch" title="화면 테마">{mode==="system"?<Monitor size={16}/>:dark?<Moon size={16}/>:<Sun size={16}/>}<select aria-label="화면 테마" value={mode} onChange={e=>window.dispatchEvent(new CustomEvent("theme-preference",{detail:e.target.value}))}><option value="system">기기 설정</option><option value="light">라이트</option><option value="dark">다크</option></select></label>
}
