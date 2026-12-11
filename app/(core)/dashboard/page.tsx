import { ownerOnly } from "@/lib/availability";
import Link from "next/link";
import { ArrowUpRight, Boxes, UserRound } from "lucide-react";
import { requireAccount } from "@/lib/core";
import { createTeam } from "./actions";
export default async function Dashboard({searchParams}:{searchParams:Promise<{notice?:string}>}){
 const {supabase}=await requireAccount(), {notice}=await searchParams;
 const {data,error}=await supabase.from("workspaces").select("id,name,kind").order("kind").order("name");
 if(error)throw new Error("Workspace tidak dapat dimuat.");
 return <main className="core-index core-stack">
  <div className="core-hero"><p className="core-kicker">Beranda studio</p><h1>Ruang kerja Anda</h1><p>Pisahkan pekerjaan pribadi dari produksi tim. Setiap workspace memiliki proyek, aset, dan izin tersendiri.</p></div>
  {notice&&<p className="core-notice" role="status">{notice==="invalid"?"Nama workspace harus 2–80 karakter.":"Workspace belum berhasil dibuat."}</p>}
  <section aria-labelledby="my-workspaces" className="core-stack"><h2 id="my-workspaces">Workspace tersedia</h2>
    <div className="core-grid">{(data??[]).map(w=><Link className="core-card core-space-card" key={w.id} href={"/w/"+w.id}><span className="core-icon">{w.kind==="personal"?<UserRound size={21}/>:<Boxes size={21}/>}</span><div><h3>{w.name}</h3><p className="core-subtle">{w.kind==="personal"?"Pribadi":"Tim"}</p></div><ArrowUpRight size={18}/></Link>)}</div>
    {!data?.length&&<p className="core-card core-subtle">Belum ada workspace. Hubungi admin bila workspace pribadi tidak muncul setelah verifikasi akun.</p>}
  </section>
  {!ownerOnly()&&<section className="core-card core-stack"><h2>Buat workspace tim</h2><form action={createTeam} className="core-actions core-build-team"><label className="core-field">Nama workspace<input name="name" required minLength={2} maxLength={80} placeholder="Contoh: Tim Produksi"/></label><button className="core-btn core-btn-primary">Buat workspace</button></form></section>}
 </main>;
}
