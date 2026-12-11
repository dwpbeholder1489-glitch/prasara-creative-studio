"use server";
import { ownerOnly } from "@/lib/availability";
import { redirect } from "next/navigation";
import { requireAccount, uuid } from "@/lib/core";
export async function createTeam(form:FormData){
 const {supabase}=await requireAccount();
 if(ownerOnly())redirect("/dashboard");
 const name=String(form.get("name")??"").trim();
 if(name.length<2||name.length>80)redirect("/dashboard?notice=invalid");
 const {data,error}=await supabase.rpc("create_team_workspace",{p_name:name});
 if(error||!uuid(data))redirect("/dashboard?notice=error");
 redirect("/w/"+data);
}
