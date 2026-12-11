import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { studioEnv } from "./env";
export async function studioClient() {
  const config = studioEnv();
  if (!config) return null;
  const jar = await cookies();
  return createServerClient(config.url, config.key, {
    cookieOptions:{sameSite:"lax",httpOnly:true, secure:process.env.CREATIVE_SITE_URL?.startsWith("https:")??false},
    cookies:{
      getAll:()=>jar.getAll(),
      setAll: (items)=>{try{for(const {name,value,options} of items) jar.set(name,value,options);}catch{/* Read-only RSC; Proxy refreshes its cookies. */}},
    },
  });
}
