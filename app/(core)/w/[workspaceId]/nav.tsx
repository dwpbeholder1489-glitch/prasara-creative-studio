"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, FolderKanban, Images, Settings2 } from "lucide-react";
export function WorkspaceNav({root}:{root:string}){
 const pathname=usePathname();
 const items=[["","Ringkasan",LayoutDashboard],["/projects","Proyek",FolderKanban],["/assets","Aset",Images],["/settings","Pengaturan",Settings2]] as const;
 return <nav className="core-side-nav" aria-label="Modul workspace">{items.map(([suffix,label,Icon])=>{
   const path=root+suffix, active=pathname===path||Boolean(suffix&&pathname.startsWith(path+"/"))||(suffix==="/projects"&&pathname.startsWith(root+"/editor/"));
   return <Link key={label} className={active?"core-nav-active":""} href={path} aria-current={active?"page":undefined}><Icon size={18}/>{label}</Link>;
 })}</nav>;
}
