"use client";

import { FormEvent, useState } from "react";
import { useSearchParams } from "next/navigation";
import { studioClient } from "../studio/supabase";

export function AuthForm() {
  const params = useSearchParams();
  const [register, setRegister] = useState(params.get("daftar") === "1");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(params.has("konfirmasi") ? "Tautan konfirmasi tidak berlaku. Coba buka tautan terbaru atau masuk setelah email terverifikasi." : "");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const email = String(values.get("email")).trim();
    const password = String(values.get("password"));
    const supabase = studioClient();
    setBusy(true);
    setMessage("");
    try {
      if (register) {
        const activation = String(values.get("activation")).trim();
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: {
            emailRedirectTo: new URL("/auth/konfirmasi", window.location.origin).href,
            data: { display_name: String(values.get("name")).trim(), owner_activation: activation },
          },
        });
        if (error) {
          setMessage("Pendaftaran gagal. Periksa alamat email dan kode aktivasi, lalu coba lagi.");
        } else {
          sessionStorage.setItem("studio-pending-invitation", activation);
          if (data.session) window.location.assign("/studio");
          else setMessage("Periksa email untuk konfirmasi akun, lalu masuk ke Studio. Jika ada undangan tim, simpan kodenya sampai berhasil bergabung.");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) setMessage("Gagal masuk. Periksa email, kata sandi, dan status konfirmasi akun.");
        else window.location.assign("/studio");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1 className="font-display text-4xl tracking-tight">{register ? "Daftar ke Studio" : "Masuk ke Studio"}</h1>
      <form onSubmit={submit} className="studio-form mt-7" key={String(register)}>
        {register && <label>Nama tampilan<input name="name" maxLength={80} required autoComplete="name" /></label>}
        <label>Email<input type="email" name="email" maxLength={254} required autoComplete="email" /></label>
        <label>Kata sandi<input type="password" name="password" minLength={register ? 12 : undefined} required autoComplete={register ? "new-password" : "current-password"} /></label>
        {register && <label>Kode aktivasi atau undangan<input name="activation" maxLength={128} required autoComplete="off" /></label>}
        <button className="studio-button" disabled={busy}>{busy ? "Memproses…" : register ? "Daftar" : "Masuk"}</button>
      </form>
      <p role="status" className="mt-4 text-sm text-muted">{message}</p>
      <button type="button" className="mt-5 text-sm font-semibold text-plum underline" onClick={() => { setRegister(!register); setMessage(""); }}>
        {register ? "Sudah punya akun? Masuk" : "Punya kode aktivasi? Daftar"}
      </button>
    </>
  );
}
