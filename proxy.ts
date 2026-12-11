import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { studioEnv } from "./lib/env";
export async function proxy(request: NextRequest) {
  const env = studioEnv();
  let response=NextResponse.next({request});
  if(env){
    const sb=createServerClient(env.url,env.key,{
      cookieOptions:{sameSite:"lax",httpOnly:true,secure:process.env.CREATIVE_SITE_URL?.startsWith("https:")??false},
      cookies:{
        getAll:()=>request.cookies.getAll(),
        setAll:(all,headers)=>{
          for(const {name,value} of all)request.cookies.set(name,value);
          response=NextResponse.next({request});
          for(const {name,value,options} of all)response.cookies.set(name,value,options);
          if(headers)for(const [key,value] of Object.entries(headers))response.headers.set(key,value);
        },
      },
    });
    await sb.auth.getClaims();
  }
  response.headers.set("Cache-Control","private, no-store");
  return response;
}
export const config = {matcher:["/dashboard/:path*","/profile/:path*","/w/:path*","/auth/:path*","/api/assets/:path*"]};
