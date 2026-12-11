import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { studioClient } from "./supabase";
export type Role = "owner" | "editor" | "viewer";
export const uuid = (v: unknown): v is string => typeof v==="string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const requireAccount=cache(async ()=>{
  const supabase=await studioClient();
  if(!supabase)redirect("/auth/login?notice=setup");
  const {data}=await supabase.auth.getClaims();
  if(!uuid(data?.claims?.sub))redirect("/auth/login");
  return {supabase,userId:data.claims.sub,email:typeof data.claims.email==="string"?data.claims.email:""};
});
export const requireWorkspace=cache(async(id:string)=>{
  if(!uuid(id))notFound();
  const {supabase,userId}=await requireAccount();
  const [{data:workspace,error:w},{data:membership,error:m}]=await Promise.all([
    supabase.from("workspaces").select("id,name,kind,owner_id").eq("id",id).maybeSingle(),
    supabase.from("workspace_members").select("role").eq("workspace_id",id).eq("user_id",userId).maybeSingle(),
  ]);
  if(w||m)throw new Error("Workspace tidak dapat dimuat.");
  if(!workspace||!membership||!["owner","editor","viewer"].includes(membership.role))notFound();
  return {supabase,userId,workspace,role:membership.role as Role};
});
