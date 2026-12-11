import Link from "next/link";
import { LogOut } from "lucide-react";
import { requireAccount } from "@/lib/core";
import { logout } from "@/app/auth/actions";
import { saveProfile } from "./actions";
const notices:Record<string,string>={saved:"Profil disimpan.",invalid:"Nama harus berisi 2–80 karakter.",error:"Profil belum berhasil disimpan.",logout:"Belum berhasil keluar. Coba lagi."};
export default async function Profile({searchParams}:{searchParams:Promise<{notice?:string}>}){
 const {supabase,userId,email}=await requireAccount(),{notice}=await searchParams;
 const {data,error}=await supabase.from("profiles").select("display_name").eq("id",userId).single();
 if(error)throw new Error("Profil tidak dapat dimuat.");
 return <main className="core-index core-stack"><div className="core-hero"><p className="core-kicker">Pengaturan akun</p><h1>Profil</h1><p>Kelola nama yang tampil di Creative Studio.</p></div>
  {typeof notice==="string"&&Object.hasOwn(notices,notice)&&<p className="core-notice" role="status">{notices[notice]}</p>}
  <form className="core-card core-stack" action={saveProfile}><label className="core-field">Nama tampilan<input name="name" required minLength={2} maxLength={80} defaultValue={data.display_name}/></label><label className="core-field">Email akun<input value={email} readOnly/></label><div><button className="core-btn core-btn-primary">Simpan profil</button></div></form>
  <div className="core-card core-between"><Link className="core-btn" href="/auth/forgot">Atur ulang kata sandi via email</Link><form action={logout}><button className="core-btn"><LogOut size={16}/> Keluar</button></form></div>
 </main>;
}
