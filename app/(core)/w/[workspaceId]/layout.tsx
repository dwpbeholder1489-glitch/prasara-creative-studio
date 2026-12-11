import Link from "next/link";
import { ChevronLeft, Boxes } from "lucide-react";
import { requireWorkspace } from "@/lib/core";
import { WorkspaceNav } from "./nav";
const labels={owner:"Pemilik",editor:"Editor",viewer:"Peninjau"};
export default async function WorkspaceLayout({children,params}:{children:React.ReactNode,params:Promise<{workspaceId:string}>}){
 const {workspaceId}=await params,{workspace,role}=await requireWorkspace(workspaceId);
 return <div className="core-shell">
  <aside className="core-side">
    <Link href="/dashboard" className="core-back"><ChevronLeft size={16}/> Semua workspace</Link>
    <div className="core-side-summary"><span><Boxes size={21}/></span><div><strong>{workspace.name}</strong><small>{workspace.kind==="personal"?"Pribadi":"Tim"} · {labels[role]}</small></div></div>
    <WorkspaceNav root={"/w/"+workspaceId}/>
  </aside>
  <main className="core-main">{children}</main>
 </div>;
}
