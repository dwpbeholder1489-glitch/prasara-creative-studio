"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/core";
export async function saveProfile(form:FormData){
 const {supabase,userId}=await requireAccount(), name=String(form.get("name")??"").trim();
 if(name.length<2||name.length>80)redirect("/profile?notice=invalid");
 const {data,error}=await supabase.from("profiles").update({display_name:name}).eq("id",userId).select("id").maybeSingle();
 if(error||!data)redirect("/profile?notice=error");
 revalidatePath("/","layout");
 redirect("/profile?notice=saved");
}
