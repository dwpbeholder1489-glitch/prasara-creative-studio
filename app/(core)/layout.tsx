import Link from "next/link";
import { Aperture, LayoutDashboard, UserRound } from "lucide-react";
import { requireAccount } from "@/lib/core";
export const dynamic="force-dynamic";

export default async function CoreLayout({children}:{children:React.ReactNode}){
  const {supabase,userId,email}=await requireAccount();
  const {data}=await supabase.from("profiles").select("display_name").eq("id",userId).maybeSingle();
  return <div className="core-root">
    <header className="core-top">
      <Link href="/dashboard" className="core-brand"><span><Aperture size={21}/></span><strong>PRASARA<small>CREATIVE STUDIO</small></strong></Link>
      <nav aria-label="Navigasi akun" className="core-actions">
        <Link className="core-btn core-top-link" href="/dashboard"><LayoutDashboard size={16}/><span>Workspace</span></Link>
        <Link className="core-btn core-top-link" href="/profile" aria-label="Profil"><UserRound size={16}/><span>{data?.display_name||email||"Profil"}</span></Link>
      </nav>
    </header>
    {children}
  </div>;
}
