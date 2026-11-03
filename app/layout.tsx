import type { Metadata } from "next";import "./globals.css";
export const metadata:Metadata={title:"먼작귀 할 일 노트",description:"폴더별 할 일, 마감일과 완료 상태를 한곳에서 관리하세요.",icons:{icon:[{url:"/favicon.svg?v=usagi-02",type:"image/svg+xml"},{url:"/favicon.png?v=usagi-02",type:"image/png"}]}};
export default function Layout({children}:Readonly<{children:React.ReactNode}>){return <html lang="ko" suppressHydrationWarning><head><script src="/theme.js"></script></head><body>{children}</body></html>}

