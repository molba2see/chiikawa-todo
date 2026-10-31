import type { Metadata } from "next";import "./globals.css";
export const metadata:Metadata={title:"치이카와의 작은 할 일",description:"작은 일도 하나씩, 치이카와 친구들과 함께하는 나의 할 일 노트."};
export default function Layout({children}:Readonly<{children:React.ReactNode}>){return <html lang="ko"><body>{children}</body></html>}
