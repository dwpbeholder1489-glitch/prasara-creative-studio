import Link from "next/link";
import { notFound } from "next/navigation";
import { requireWorkspace, uuid } from "@/lib/core";
import { loadEditorState } from "@/lib/editor-state";
import { Storyboard } from "./storyboard";
export default async function Editor({params}:{params:Promise<{workspaceId:string,projectId:string}>}){
 const {workspaceId,projectId}=await params,{supabase,role}=await requireWorkspace(workspaceId);
 if(!uuid(projectId))notFound();
 const {data,error}=await supabase.from("projects").select("id,name,editor_state,status,updated_at").eq("workspace_id",workspaceId).eq("id",projectId).maybeSingle();
 if(error)throw new Error("Proyek tidak dapat dimuat.");
 if(!data)notFound();
 const readOnly=role==="viewer"||data.status==="archived";
 return <div className="core-stack"><div className="core-between core-lead"><div><p className="core-kicker">Editor produksi</p><h1>{data.name}</h1><p className="core-subtle">Storyboard dan susunan adegan.</p></div><Link className="core-btn" href={"/w/"+workspaceId+"/projects"}>Ke daftar proyek</Link></div>
 <Storyboard workspaceId={workspaceId} projectId={projectId} initial={loadEditorState(data.editor_state)} revision={data.updated_at} readOnly={readOnly}/></div>;
}
