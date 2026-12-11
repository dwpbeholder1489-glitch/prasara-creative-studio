import { NextRequest, NextResponse } from "next/server";
import { studioClient } from "@/lib/supabase";
import { authOrigin } from "@/lib/env";
export async function GET(req:NextRequest) {
  const base=authOrigin()??req.nextUrl.origin;
  const code=req.nextUrl.searchParams.get("code");
  const sb=await studioClient();
  const path=sb&&code&&!(await sb.auth.exchangeCodeForSession(code)).error
    ? req.nextUrl.searchParams.get("flow")==="recovery"?"/auth/reset":"/dashboard"
    : "/auth/login?notice=expired";
  return NextResponse.redirect(new URL(path,base),{headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
}
