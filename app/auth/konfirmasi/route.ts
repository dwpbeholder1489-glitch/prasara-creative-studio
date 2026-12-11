import { NextRequest, NextResponse } from "next/server";
import { studioServer } from "../../studio/server";

export async function GET(request: NextRequest) {
  const supabase = await studioServer();
  const code = request.nextUrl.searchParams.get("code");
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const result = tokenHash
    ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "email" })
    : code ? await supabase.auth.exchangeCodeForSession(code) : null;
  const target = result && !result.error ? "/studio" : "/masuk?konfirmasi=gagal";
  return NextResponse.redirect(new URL(target, request.url));
}
