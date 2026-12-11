# PRASARA Creative Studio

Landing page berbahasa Indonesia dengan Next.js App Router, TypeScript, dan Tailwind CSS. Rute `/` didefinisikan di `app/page.tsx` dan dirender statis saat build. Contoh kampanye di halaman bersifat ilustratif.

## Pengembangan lokal

Gunakan Node.js 24 dan npm.

```sh
npm ci
npm run dev
```

Buka `http://localhost:3000/`. Untuk memeriksa build produksi, jalankan `npm run build`, `npm run typecheck`, kemudian `npm start`.

## Vercel

- **Root Directory** — root repository, dengan kolom Root Directory kosong. Folder `promo-video/` berisi proyek Remotion mandiri.
- **Framework Preset** — Next.js.
- **Build Command** — `npm run build`.
- **Output Directory** — `.next` relatif terhadap root aplikasi, diproses oleh preset Next.js.
- **Production Branch** — `claude/affectionate-allen-gc3cly`, branch yang digunakan oleh deployment produksi saat audit.

Setelah deploy, pastikan deployment terbaru memiliki alias produksi dan `https://prasara-creative-studio.vercel.app/` mengembalikan HTTP 200 dengan judul PRASARA Creative Studio.
