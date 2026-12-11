import Link from "next/link";
import { Suspense } from "react";
import { AuthForm } from "./form";

export default function LoginPage() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center px-6 py-12">
      <Link href="/" className="mb-8 text-sm font-bold tracking-widest text-plum">PRASARA / CREATIVE STUDIO</Link>
      <div className="rounded-3xl border border-ink/10 bg-white p-7 shadow-sm sm:p-9">
        <Suspense fallback={<p>Memuat formulir…</p>}><AuthForm /></Suspense>
      </div>
    </main>
  );
}
