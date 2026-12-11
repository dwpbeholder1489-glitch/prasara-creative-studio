import Link from "next/link";

const workflow = [
  {
    title: "Rancang kampanye",
    description: "Tentukan pesan, audiens, dan format sejak awal agar setiap konten punya arah.",
  },
  {
    title: "Susun materi",
    description: "Kelompokkan referensi visual, naskah, dan draf konten menurut kebutuhan kampanye.",
  },
  {
    title: "Siapkan publikasi",
    description: "Tinjau materi dan urutkan konten berdasarkan jadwal rilis.",
  },
];

export default function Home() {
  return (
    <div className="mx-auto max-w-7xl px-5 sm:px-9 lg:px-14">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-ink/12 py-5 sm:py-6">
        <a href="/" className="flex items-center gap-3">
          <span aria-hidden="true" className="grid size-10 place-items-center rounded-xl bg-plum font-display text-2xl text-white">
            P
          </span>
          <span>
            <span className="block text-sm font-bold tracking-[0.18em]">PRASARA</span>
            <span className="block text-xs text-muted">Creative Studio</span>
          </span>
        </a>
        <nav aria-label="Navigasi utama" className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium sm:gap-x-8">
          <a className="hover:underline" href="#alur">Alur kerja</a>
          <a className="hover:underline" href="#pratinjau">Pratinjau</a>
          <Link className="font-semibold text-plum hover:underline" href="/studio">Buka Studio</Link>
        </nav>
      </header>

      <main>
        <section className="grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-[1fr_1.04fr] lg:gap-14 lg:py-24">
          <div>
            <h1 className="max-w-xl font-display text-5xl leading-[0.99] tracking-[-0.052em] sm:text-7xl">
              Satu ruang untuk <em className="text-[#63488a]">ide kreatif.</em>
            </h1>
            <p className="mt-6 max-w-md text-base leading-7 text-muted sm:text-lg">
              PRASARA Creative Studio adalah ruang kerja untuk menata ide, merancang materi, dan menyiapkan kampanye konten Anda.
            </p>
            <a href="#alur" className="mt-8 inline-flex items-center gap-4 rounded-full bg-plum px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#513866]">
              Lihat alur kerja <span aria-hidden="true">↓</span>
            </a>
          </div>

          <figure id="pratinjau" className="studio-preview overflow-hidden rounded-3xl p-5 text-white sm:p-8">
            <figcaption className="mb-5 text-sm font-medium text-lavender">Contoh ruang kerja</figcaption>
            <div className="overflow-hidden rounded-2xl bg-white text-ink shadow-xl">
              <div className="border-b border-ink/10 px-5 py-4 sm:px-6">
                <p className="text-xs font-medium text-muted">Kampanye</p>
                <p className="mt-1 font-semibold">Peluncuran koleksi baru</p>
              </div>

              <div className="grid gap-4 p-4 sm:grid-cols-[1fr_0.92fr] sm:p-5">
                <div className="cover flex min-h-44 items-end rounded-xl p-4 text-white">
                  <p className="max-w-32 font-display text-3xl leading-none [text-shadow:0_1px_10px_#34234b]">Koleksi baru</p>
                </div>
                <ul className="grid content-center gap-3 text-sm">
                  {[
                    ["Brief kampanye", "Selesai"],
                    ["Video pengenalan", "Draf"],
                    ["Konten peluncuran", "Terjadwal"],
                  ].map(([title, status]) => (
                    <li key={title} className="rounded-lg bg-[#f3eef9] px-3 py-2">
                      <p className="font-medium">{title}</p>
                      <p className="text-xs text-muted">{status}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </figure>
        </section>

        <section id="alur" aria-labelledby="workflow-title" className="border-t border-ink/12 py-12 sm:py-16">
          <h2 id="workflow-title" className="font-display text-4xl tracking-tight">Dari brief hingga siap tayang</h2>
          <ol className="mt-7 grid gap-4 md:grid-cols-3">
            {workflow.map(({ title, description }) => (
              <li key={title} className="rounded-2xl border border-ink/12 bg-white px-6 py-6">
                <h3 className="text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted">{description}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="border-t border-ink/12 py-6 text-sm text-muted">
        PRASARA Creative Studio
      </footer>
    </div>
  );
}
