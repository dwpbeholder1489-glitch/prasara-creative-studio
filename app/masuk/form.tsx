"use client";

import { FormEvent, useState } from "react";
import { useSearchParams } from "next/navigation";
import { studioClient } from "../studio/supabase";

const passwordHint = "Minimal 8 karakter, dengan setidaknya satu huruf dan satu angka.";

function authMessage(error: { code?: string; status?: number }, registering: boolean) {
  switch (error.code) {
    case "weak_password":
      return "Supabase menolak kata sandi ini. Gunakan kombinasi yang lebih panjang dan unik, dengan huruf, angka, dan simbol.";
    case "email_address_invalid":
      return "Alamat email tidak dikenali. Periksa kembali penulisannya.";
    case "email_address_not_authorized":
      return "Layanan email Studio belum mengizinkan pengiriman ke alamat ini.";
    case "email_exists":
    case "user_already_exists":
      return "Email ini sudah terdaftar. Silakan masuk atau kirim ulang email verifikasi.";
    case "email_not_confirmed":
      return "Email belum diverifikasi. Buka tautan di email Anda atau kirim ulang email verifikasi.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.";
    case "invalid_credentials":
      return "Email atau kata sandi belum cocok. Jika belum punya akun Studio, pilih Daftar.";
    default:
      if (error.status === 0) return "Koneksi ke Studio gagal. Periksa jaringan dan coba lagi.";
      return registering
        ? "Pendaftaran belum berhasil. Pastikan kode aktivasi masih berlaku dan sesuai dengan email ini."
        : "Gagal masuk. Coba lagi sebentar.";
  }
}

function PasswordField({ confirmation = false, register = false }: { confirmation?: boolean; register?: boolean }) {
  const [visible, setVisible] = useState(false);
  const id = confirmation ? "password-confirmation" : "password";
  const label = confirmation ? "Ulangi kata sandi" : "Kata sandi";
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id}>{label}</label>
      <div className="flex min-w-0 gap-2">
        <input id={id} name={id} type={visible ? "text" : "password"} className="w-full"
          aria-describedby={register && !confirmation ? "password-hint" : undefined}
          required autoComplete={register ? "new-password" : "current-password"} />
        <button type="button" className="studio-secondary shrink-0"
          aria-label={`${visible ? "Sembunyikan" : "Tampilkan"} ${label.toLowerCase()}`}
          aria-pressed={visible} onClick={() => setVisible(!visible)}>
          {visible ? "Sembunyikan" : "Lihat"}
        </button>
      </div>
      {register && !confirmation && <p id="password-hint" className="text-xs text-muted">{passwordHint}</p>}
    </div>
  );
}

export function AuthForm() {
  const params = useSearchParams();
  const [register, setRegister] = useState(params.get("daftar") === "1");
  const [busy, setBusy] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState("");
  const [message, setMessage] = useState(params.has("konfirmasi") ? "Tautan konfirmasi tidak berlaku. Coba buka tautan terbaru atau masuk setelah email terverifikasi." : "");

  function confirmationUrl() {
    return new URL("/auth/konfirmasi", window.location.origin).href;
  }

  async function resend() {
    setBusy(true);
    try {
      const { error } = await studioClient().auth.resend({
        type: "signup", email: verificationEmail, options: { emailRedirectTo: confirmationUrl() },
      });
      setMessage(error ? authMessage(error, false) : "Jika akun masih menunggu verifikasi, tautan baru dikirim. Periksa juga folder Spam.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const email = String(values.get("email")).trim();
    const password = String(values.get("password"));
    setVerificationEmail("");
    if (register) {
      if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        setMessage(passwordHint);
        return;
      }
      if (password !== values.get("password-confirmation")) {
        setMessage("Kedua isian kata sandi harus sama.");
        return;
      }
    }

    const supabase = studioClient();
    setBusy(true);
    setMessage("");
    try {
      if (register) {
        const activation = String(values.get("activation")).trim();
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: {
            emailRedirectTo: confirmationUrl(),
            data: { display_name: String(values.get("name")).trim(), owner_activation: activation },
          },
        });
        if (error) {
          setMessage(authMessage(error, true));
          if (error.code === "user_already_exists" || error.code === "email_exists") setVerificationEmail(email);
        } else if (data.user?.identities?.length === 0) {
          setMessage("Jika email sudah terdaftar, silakan masuk atau kirim ulang email verifikasi.");
          setVerificationEmail(email);
        } else {
          sessionStorage.setItem("studio-pending-invitation", activation);
          if (data.session) window.location.assign("/studio");
          else {
            setVerificationEmail(email);
            setMessage("Periksa email dan folder Spam untuk tautan verifikasi. Setelah verifikasi, kembali ke Studio dan masuk.");
          }
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          setMessage(authMessage(error, false));
          if (error.code === "email_not_confirmed") setVerificationEmail(email);
        } else window.location.assign("/studio");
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
        <PasswordField register={register} />
        {register && <PasswordField register confirmation />}
        {register && <label>Kode aktivasi atau undangan<input name="activation" maxLength={128} required autoComplete="off" /></label>}
        <button className="studio-button" disabled={busy}>{busy ? "Memproses…" : register ? "Daftar" : "Masuk"}</button>
      </form>
      <p role="status" className="mt-4 text-sm text-muted">{message}</p>
      {verificationEmail && <button className="studio-secondary mt-3" type="button" disabled={busy} onClick={resend}>Kirim ulang email verifikasi</button>}
      <div>
        <button type="button" className="mt-5 text-sm font-semibold text-plum underline" disabled={busy}
          onClick={() => { setRegister(!register); setMessage(""); setVerificationEmail(""); }}>
          {register ? "Sudah punya akun? Masuk" : "Punya kode aktivasi? Daftar"}
        </button>
      </div>
    </>
  );
}
