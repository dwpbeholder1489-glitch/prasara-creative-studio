"use client";
import Link from "next/link";
export default function CoreError({reset}:{reset:()=>void}){
 return <main className="core-index"><div className="core-card core-stack"><h1>Data belum bisa dimuat</h1><p>Periksa koneksi dan coba kembali. Tidak ada data contoh yang ditampilkan.</p><div className="core-actions"><button className="core-btn core-btn-primary" onClick={reset}>Coba lagi</button><Link className="core-btn" href="/">Ke halaman utama</Link></div></div></main>;
}
