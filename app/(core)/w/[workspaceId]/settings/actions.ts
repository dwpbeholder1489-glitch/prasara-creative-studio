"use server";
import { ownerOnly } from "@/lib/availability";
import { redirect } from "next/navigation";
import { requireWorkspace,uuid } from "@/lib/core";
export async function setMember(form:FormData){
 const id=String(form.get("workspace")??""),{supabase,role,workspace}=await requireWorkspace(id);
 const path="/w/"+id+"/settings?notice=";
 if(ownerOnly()||role!=="owner"||workspace.kind!=="team")redirect(path+"denied");
 const email=String(form.get("email")??"").trim(), memberRole=String(form.get("role")??"");
 if(!email||email.length>254||!["editor","viewer"].includes(memberRole))redirect(path+"invalid");
 const {error}=await supabase.rpc("set_workspace_member",{p_workspace_id:id,p_email:email,p_role:memberRole});
 redirect(path+(error?"error":"saved"));
}
export async function removeMember(form:FormData){
 const id=String(form.get("workspace")??""),{supabase,role,workspace}=await requireWorkspace(id);
 const path="/w/"+id+"/settings?notice=", userId=form.get("user");
 if(ownerOnly()||role!=="owner"||workspace.kind!=="team")redirect(path+"denied");
 if(!uuid(userId))redirect(path+"invalid");
 const {error}=await supabase.rpc("remove_workspace_member",{p_workspace_id:id,p_user_id:userId});
 redirect(path+(error?"error":"removed"));
}
