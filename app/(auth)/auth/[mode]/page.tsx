import Link from "next/link";
import { notFound } from "next/navigation";
import { Aperture, ArrowLeft } from "lucide-react";
import { studioEnv } from "@/lib/env";
import { ownerOnly } from "@/lib/availability";
import { OwnerActivation } from "./owner-activation";
import { requireAccount } from "@/lib/core";
import { login, register, forgot, reset } from "@/app/auth/actions";

const flows={
  login:["Masuk ke studio","Lanjutkan pekerjaan di workspace Anda.",login,"Masuk"],
  register:["Buat akun Creative Studio","Workspace pribadi dibuat setelah akun terdaftar.",register,"Daftar"],
  forgot:["Lupa kata sandi?","Kami akan mengirim tautan pemulihan jika akun tersedia.",forgot,"Kirim tautan pemulihan"],
  reset:["Buat kata sandi baru","Gunakan minimal 10 karakter.",reset,"Simpan kata sandi"],
} as const;
const notices:Record<string,string>={
  setup:"Koneksi Creative Studio belum dikonfigurasi.",
  invalid:"Email atau kata sandi tidak cocok, atau email belum terverifikasi.",
  fields:"Periksa kembali nama, kata sandi (10–72 karakter), dan konfirmasi.",
  ownerLink:"Gunakan tautan aktivasi pribadi dari pemilik proyek.",
  retry:"Permintaan belum berhasil. Coba kembali.",
  limit:"Terlalu banyak percobaan. Tunggu sebentar sebelum mencoba lagi.",
  check:"Periksa email untuk tautan verifikasi, lalu buka di perangkat yang sama.",
  sent:"Jika akun tersedia, tautan akan dikirim. Buka di perangkat yang sama.",
  changed:"Kata sandi sudah diperbarui. Silakan masuk kembali.",
  expired:"Tautan tidak berlaku atau sudah dipakai. Minta tautan baru.",
  out:"Anda sudah keluar.",
};
export default async function AuthPage({params,searchParams}:{params:Promise<{mode:string}>,searchParams:Promise<{notice?:string}>}){
  const {mode}=await params;
  if(!Object.hasOwn(flows,mode))notFound();
  if(mode==="reset")await requireAccount();
  const [title,description,action,label]=flows[mode as keyof typeof flows];
  const {notice}=await searchParams;
  const ready=Boolean(studioEnv());
  const message=!ready?notices.setup:typeof notice==="string"&&Object.hasOwn(notices,notice)?notices[notice]:null;
  return <main className="auth-stage">
    <div className="auth-frame">
      <section className="auth-panel">
        <Link href="/" className="core-brand"><span><Aperture size={21}/></span><strong>PRASARA<small>CREATIVE STUDIO</small></strong></Link>
        <div><p className="core-kicker">Workspace produksi</p><h1>{mode==="register"&&ownerOnly()?"Aktivasi akun pemilik":title}</h1><p className="core-subtle">{mode==="register"&&ownerOnly()?"Creative Studio khusus akun pemilik yang terdaftar.":description}</p></div>
        {message&&<p className="core-notice" role="status">{message}</p>}
        <form action={action} className="core-stack">
          {mode==="register"&&ownerOnly()&&<OwnerActivation/>}
          {mode==="register"&&<label className="core-field">Nama<input name="name" autoComplete="name" required minLength={2} maxLength={80}/></label>}
          {mode!=="reset"&&<label className="core-field">Email<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>}
          {mode!=="forgot"&&<label className="core-field">Kata sandi<input name="password" type="password" autoComplete={mode==="login"?"current-password":"new-password"} required minLength={mode==="login"?undefined:10} maxLength={72}/></label>}
          {(mode==="register"||mode==="reset")&&<label className="core-field">Ulangi kata sandi<input name="confirm" type="password" autoComplete="new-password" required minLength={10} maxLength={72}/></label>}
          <button className="core-btn core-btn-primary" disabled={!ready}>{label}</button>
        </form>
        <nav className="core-actions">{mode==="login"?<><Link href="/auth/register">{ownerOnly()?"Aktivasi akun pemilik":"Buat akun"}</Link><Link href="/auth/forgot">Lupa kata sandi</Link></>:<Link href="/auth/login"><ArrowLeft size={15}/> Kembali ke login</Link>}</nav>
      </section>
      <aside className="auth-aside"><span>STUDIO / 01</span><div><p>Ide rapi.<br/>Produksi terarah.</p><small>Brief, aset, dan editor dalam satu ruang kerja.</small></div></aside>
    </div>
  </main>;
}
