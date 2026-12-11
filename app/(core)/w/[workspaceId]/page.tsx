import Link from "next/link";
import { ArrowUpRight, FolderKanban, Images, Clapperboard } from "lucide-react";
import { requireWorkspace } from "@/lib/core";
const states:Record<string,string>={draft:"Draf",in_progress:"Dikerjakan",completed:"Selesai",archived:"Diarsipkan"};
export default async function Overview({params}:{params:Promise<{workspaceId:string}>}){
 const {workspaceId}=await params,{supabase,workspace}=await requireWorkspace(workspaceId), root="/w/"+workspaceId;
 const [project,asset,active,recent]=await Promise.all([
  supabase.from("projects").select("*",{head:true,count:"exact"}).eq("workspace_id",workspaceId).neq("status","archived"),
  supabase.from("assets").select("*",{head:true,count:"exact"}).eq("workspace_id",workspaceId),
  supabase.from("projects").select("*",{head:true,count:"exact"}).eq("workspace_id",workspaceId).eq("status","in_progress"),
  supabase.from("projects").select("id,name,status,updated_at").eq("workspace_id",workspaceId).neq("status","archived").order("updated_at",{ascending:false}).limit(5)
 ]);
 if([project,asset,active,recent].some(q=>q.error))throw new Error("Data workspace tidak dapat dimuat.");
 const stats=[["Proyek aktif",project.count,FolderKanban],["Sedang dikerjakan",active.count,Clapperboard],["Aset",asset.count,Images]] as const;
 return <div className="core-stack"><div className="core-hero"><p className="core-kicker">Ringkasan workspace</p><h1>{workspace.name}</h1><p>Pantau produksi, akses proyek terbaru, dan kelola materi kreatif di sini.</p></div>
  <section className="core-grid" aria-label="Statistik">{stats.map(([label,count,Icon])=><div className="core-card core-stat" key={label}><Icon size={19}/><span>{label}</span><strong>{count??0}</strong></div>)}</section>
  <section className="core-card core-stack"><div className="core-between"><h2>Proyek terbaru</h2><Link href={root+"/projects"} className="core-btn">Semua proyek <ArrowUpRight size={16}/></Link></div>
  {recent.data?.length?<ul className="core-results">{recent.data.map(item=><li key={item.id}><Link href={root+"/editor/"+item.id}>{item.name}</Link><span className="core-pill">{states[item.status]??item.status}</span></li>)}</ul>:<p className="core-subtle">Belum ada proyek. Buka menu Proyek untuk memulai.</p>}</section>
 </div>;
}
