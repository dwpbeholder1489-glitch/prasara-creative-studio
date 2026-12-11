"use server";
import { requireWorkspace, uuid } from "@/lib/core";
import { validateEditorState } from "@/lib/editor-state";
import { revalidatePath } from "next/cache";
export async function saveStoryboard(wid:string,pid:string,revision:string,input:unknown){
 if(!uuid(wid)||!uuid(pid)||typeof revision!=="string"||revision.length>60)return {error:"Proyek tidak valid."};
 const {supabase,role}=await requireWorkspace(wid);
 if(role==="viewer")return {error:"Akses hanya lihat."};
 let data;
 try{data=validateEditorState(input);}catch{return {error:"Periksa kembali judul, catatan, dan durasi adegan."};}
 const result=await supabase.from("projects").update({editor_state:data}).eq("id",pid).eq("workspace_id",wid).eq("updated_at",revision).neq("status","archived").select("updated_at").maybeSingle();
 if(result.error)return {error:"Storyboard belum berhasil disimpan."};
 if(!result.data)return {error:"Versi proyek telah berubah atau diarsipkan. Buka kembali proyek untuk memuat versi terbaru."};
 revalidatePath("/w/"+wid);
 return {revision:result.data.updated_at as string};
}
