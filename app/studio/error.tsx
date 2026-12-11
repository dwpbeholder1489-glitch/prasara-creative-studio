"use client";

export default function StudioError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-lg px-6 py-24">
      <h1 className="font-display text-4xl">Ruang kerja belum dapat dimuat</h1>
      <p className="my-4 text-muted">Coba muat ulang halaman untuk menyambungkan kembali ke Studio.</p>
      <button className="studio-button" onClick={reset}>Coba lagi</button>
    </main>
  );
}
