"use server";
import { redirect } from "next/navigation";
import { studioClient } from "@/lib/supabase";
import { authOrigin } from "@/lib/env";
import { requireAccount } from "@/lib/core";
import { ownerOnly } from "@/lib/availability";

const jump=(mode:string,notice:string):never=>redirect("/auth/"+mode+"?notice="+notice);
const val=(fm:FormData,key:string)=>String(fm.get(key)??"");
export async function login(fm:FormData){
  const sb=await studioClient();
  if(!sb)return jump("login","setup");
  const {error}=await sb.auth.signInWithPassword({email:val(fm,"email").trim(),password:val(fm,"password")});
  if(error)return jump("login","invalid");
  redirect("/dashboard");
}
export async function register(fm:FormData){
  const sb=await studioClient(), origin=authOrigin();
  if(!sb||!origin)return jump("register","setup");
  const email=val(fm,"email").trim(),password=val(fm,"password"),name=val(fm,"name").trim();
  if(name.length<2||name.length>80||password.length<10||password.length>72||password!==val(fm,"confirm"))return jump("register","fields");
  const activation=val(fm,"activation").trim();
  if(ownerOnly()&&!/^[A-Za-z0-9_-]{43}$/.test(activation))return jump("register","ownerLink");
  const {data,error}=await sb.auth.signUp({email,password,options:{data:{display_name:name,...(ownerOnly()?{owner_activation:activation}:{})},emailRedirectTo:origin+"/auth/callback?flow=signup"}});
  if(error&&error.status!==422)return jump("register",error.status===429?"limit":"retry");
  if(data?.session)redirect("/dashboard");
  jump("login","check");
}
export async function forgot(fm:FormData){
  const sb=await studioClient(), origin=authOrigin();
  if(!sb||!origin)return jump("forgot","setup");
  await sb.auth.resetPasswordForEmail(val(fm,"email").trim(),{redirectTo:origin+"/auth/callback?flow=recovery"});
  jump("forgot","sent");
}
export async function reset(fm:FormData){
  const {supabase}=await requireAccount();
  const password=val(fm,"password");
  if(password.length<10||password.length>72||password!==val(fm,"confirm"))return jump("reset","fields");
  const {error}=await supabase.auth.updateUser({password});
  if(error)return jump("reset","retry");
  await supabase.auth.signOut({scope:"global"});
  jump("login","changed");
}
export async function logout(){
  const sb=await studioClient();
  if(sb){
    const {error}=await sb.auth.signOut({scope:"local"});
    if(error)redirect("/profile?notice=logout");
  }
  jump("login","out");
}
