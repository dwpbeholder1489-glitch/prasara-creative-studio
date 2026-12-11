import { Suspense } from "react";
import { Brand } from "../_components/brand";
import { AuthForm } from "./form";

export default function LoginPage() {
  return <main className="auth-layout">
    <aside className="auth-art"><Brand /><p>Produksi kreatif,<br />dari brief hingga rilis.</p></aside>
    <div className="auth-content">
      <div className="auth-mobile-brand"><Brand /></div>
      <div className="auth-card studio-card">
        <Suspense fallback={<p>Memuat formulir…</p>}><AuthForm /></Suspense>
      </div>
    </div>
  </main>;
}
