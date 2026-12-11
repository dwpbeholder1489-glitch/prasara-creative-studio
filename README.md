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

## Phase 02 — SaaS Core

Buka `/studio` dari halaman utama. Studio memakai proyek Supabase khusus
`prasara-creative-studio` (ref `aufnhvcaiijforyqgrxa`). Untuk menjalankan
aplikasi di Supabase lokal, atur `NEXT_PUBLIC_STUDIO_SUPABASE_URL` dan
`NEXT_PUBLIC_STUDIO_SUPABASE_PUBLISHABLE_KEY` sebelum menjalankan Next.js. Aplikasi
hanya memakai kunci publishable dan sesi pengguna untuk operasi data.

- Pendaftaran terbuka untuk alamat email yang valid. Pengguna memverifikasi
  email sebelum masuk. Untuk membuka workspace bersama, penerima undangan
  menggunakan kode undangan di menu **Tim**.
- Workspace personal dibuat saat pendaftaran. Pemilik dapat menambah workspace
  tim, mengubah peran, dan mencabut akses. Akses ke proyek dan aset berasal
  dari keanggotaan workspace di database.
- Brief, nama, dan status proyek tersimpan otomatis. Pembaruan menggunakan
  versi server untuk mencegah sesi lama menimpa perubahan sesi lain.
- Pustaka menggunakan bucket privat `studio-assets`, dengan batas per file
  4 MB. Unduhan memerlukan sesi dan keanggotaan workspace. Pengaturan profil
  menyimpan nama tampilan dan zona waktu dashboard.

Migrasi berada di `supabase/migrations/`. Untuk Supabase Auth, pakai URL
produksi `https://prasara-creative-studio.vercel.app` sebagai Site URL dan
izinkan redirect ke `https://prasara-creative-studio.vercel.app/auth/konfirmasi`.
Untuk pengembangan lokal, tambahkan URL callback lokal ke daftar redirect
proyek lokal. Gunakan Mailpit pada Supabase CLI untuk menguji email tanpa
mengirim ke alamat sungguhan. Pendaftaran publik memerlukan SMTP khusus pada proyek Supabase Creative Studio.
Pengirim bawaan Supabase membatasi tujuan email ke anggota organisasi dan
menerapkan kuota pengiriman yang rendah.

Uji integrasi `node tests/studio-integration.cjs` memerlukan
`PRASARA_TEST_SUPABASE_URL`, `PRASARA_TEST_SUPABASE_KEY`, dan
`PRASARA_TEST_FIXTURE` (path ke JSON berisi `password` bersama serta tiga
objek `users` dengan `id` dan `email`). Gunakan akun terverifikasi khusus
uji dengan alamat `studio-phase02-*@example.invalid`. Skrip membuat
workspace dan proyek uji serta membersihkan berkas yang diunggah. Gunakan
proyek lokal atau hapus akun sintetis setelah pengujian.

## Creative Editor

- Buka editor dari proyek yang sudah ada, Quick Create Project, atau salah satu
  template bawaan. Template merupakan komposisi yang dapat diedit dan disimpan
  sebagai proyek baru.
- Tambahkan teks, bentuk, gambar, video, atau audio dari pustaka privat.
  Pilih layer di timeline, gunakan pegangan trim atau isian waktu, dan pilih
  **Split layer** untuk membagi klip di playhead. Tab **Animasi** menyimpan
  keyframe posisi dan opasitas. **Efek** menyediakan filter visual dasar.
- Komposisi tersimpan di `projects.editor_state` dan menggunakan versi baris
  untuk mencegah penimpaan dari tab lain. Dashboard memakai status proyek dan
  waktu pembaruan aktual. Production Activity merangkum perubahan terakhir
  tiap proyek.
- Ekspor PNG mengambil bingkai aktif. Ekspor Video memakai enkoder browser
  (WebM atau MP4 sesuai dukungan) dan berjalan selama durasi komposisi. Biarkan
  tab aktif selama ekspor. Cadangan JSON berisi komposisi tanpa berkas media.
- Transisi, efek lanjutan, stock library, dan render di server belum tersedia.

Uji model timeline dengan `node --test tests/studio-editor.test.mjs`. Foto
arsitektur pada halaman utama dan dashboard berasal dari Unsplash
(`photo-1486406146926-c627a92ad1ab`).
