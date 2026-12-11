import Link from "next/link";
import { ArrowRight, Clapperboard, FolderOpen, Layers3 } from "lucide-react";
import { Brand } from "./_components/brand";

const workflow = [
  { icon: FolderOpen, title: "Rancang kampanye", description: "Tulis brief, pilih format proyek, dan atur progres produksi dalam workspace Anda." },
  { icon: Layers3, title: "Susun materi", description: "Simpan gambar, video, dan audio di satu pustaka privat. Mulai dari kanvas kosong atau gunakan template." },
  { icon: Clapperboard, title: "Edit dan ekspor", description: "Susun layer di timeline, tinjau komposisi, dan unduh hasilnya saat siap tayang." },
];

export default function Home() {
  return <div className="landing">
    <header className="landing-header">
      <div><Brand /><nav aria-label="Navigasi utama">
        <a href="#alur">Alur kerja</a><a href="#pratinjau">Studio</a>
        <Link className="studio-button" href="/studio">Buka Studio <ArrowRight size={15} /></Link>
      </nav></div>
    </header>
    <main className="landing-main">
      <section id="pratinjau" className="landing-hero">
        <div>
          <p className="studio-eyebrow">PRASARA CREATIVE STUDIO</p>
          <h1>Produksi kreatif,<br />dari brief hingga rilis.</h1>
          <p>Kelola proyek, aset, dan produksi bersama tim. Rangkai gambar, video, audio, dan teks di Creative Editor.</p>
          <div><Link className="studio-button" href="/studio">Buka Studio <ArrowRight size={16} /></Link>
          <a className="studio-secondary" href="#alur">Lihat alur kerja</a></div>
        </div>
        <div className="landing-hero-image" aria-hidden="true" />
      </section>
      <section id="alur" className="landing-workflow" aria-labelledby="workflow-title">
        <h2 id="workflow-title">Dari brief hingga siap tayang</h2>
        <ul>{workflow.map(({ icon: Icon, title, description }) => <li className="studio-card" key={title}>
          <span><Icon size={22} /></span><h3>{title}</h3><p>{description}</p>
        </li>)}</ul>
      </section>
    </main>
    <footer className="landing-footer"><Brand /></footer>
  </div>;
}
