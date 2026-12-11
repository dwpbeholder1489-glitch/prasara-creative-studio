import Link from "next/link";
import { AudioLines, CloudUpload, Download, Film, ImageIcon, LibraryBig, Trash2 } from "lucide-react";
import { requireWorkspace } from "@/lib/core";
import { deleteAsset, uploadAsset } from "./actions";
import { assetCategories, assetMimeTypes, categories, formatSize, literalAssetSearch, type Asset } from "./model";
import { AssetUploadForm } from "./upload-form";

const pageSize = 24;
const icons = { image: ImageIcon, video: Film, audio: AudioLines };
const notices: Record<string, string> = {
  permission: "Peran Anda hanya dapat melihat dan mengunduh aset.",
  empty: "Pilih satu file media terlebih dahulu.",
  size: "File melebihi batas 4 MB.",
  type: "Format media tidak didukung atau isi file tidak cocok dengan formatnya.",
  upload: "File gagal diunggah. Coba lagi.",
  record: "Pencatatan aset gagal. File yang diunggah sudah dibersihkan; coba lagi.",
  uncertain: "Status unggahan belum pasti. Muat ulang daftar sebelum mencoba lagi.",
  missing: "Aset tidak ditemukan.",
  delete: "File gagal dihapus. Coba lagi.",
  "delete-record": "File sudah dihapus, tetapi daftar belum diperbarui. Ulangi penghapusan.",
  uploaded: "Aset berhasil diunggah.",
  deleted: "Aset berhasil dihapus.",
};

export default async function AssetsPage({ params, searchParams }: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{ q?: string; type?: string; page?: string; notice?: string }>;
}) {
  const [{ workspaceId }, filter] = await Promise.all([params, searchParams]);
  const { supabase, workspace, role } = await requireWorkspace(workspaceId);
  const path = `/w/${workspace.id}/assets`;
  const category = assetCategories.find((value) => value === filter.type);
  const search = typeof filter.q === "string" ? filter.q.trim().slice(0, 100) : "";
  const candidatePage = Number(filter.page);
  const page = Number.isSafeInteger(candidatePage) && candidatePage > 0 ? Math.min(candidatePage, 1000) : 1;
  const offset = (page - 1) * pageSize;
  let query = supabase.from("assets").select("id,name,mime_type,size_bytes,created_at", { count: "exact" })
    .eq("workspace_id", workspace.id).order("created_at", { ascending: false }).order("id");
  if (category) query = query.in("mime_type", assetMimeTypes.filter((mime) => mime.startsWith(`${category}/`)));
  const term = literalAssetSearch(search);
  if (term) query = query.filter("name", "imatch", term);
  const { data, error, count } = await query.range(offset, offset + pageSize - 1);
  const assets = (data ?? []) as Asset[];
  const message = typeof filter.notice === "string" && Object.hasOwn(notices, filter.notice) ? notices[filter.notice] : null;
  const success = filter.notice === "uploaded" || filter.notice === "deleted";

  function pageUrl(number: number) {
    const query = new URLSearchParams();
    if (category) query.set("type", category);
    if (search) query.set("q", search);
    query.set("page", String(number));
    return `${path}?${query.toString()}`;
  }

  return <div className="core-stack">
    <header>
      <p className="core-subtle text-sm">Ruang produksi</p>
      <h1 className="text-3xl font-semibold tracking-tight">Pustaka aset</h1>
      <p className="core-subtle mt-2">Simpan gambar, video, dan audio. Aset ini hanya tersedia untuk anggota workspace.</p>
    </header>
    {message && <p role={success ? "status" : "alert"} className={`core-card text-sm ${success ? "text-emerald-800" : "text-red-700"}`}>{message}</p>}
    {role !== "viewer" && <details className="core-card" open={Boolean(message && !success && filter.notice !== "delete" && filter.notice !== "delete-record")}>
      <summary className="cursor-pointer list-none font-semibold"><span className="inline-flex items-center gap-2"><CloudUpload size={19} aria-hidden /> Unggah aset</span></summary>
      <AssetUploadForm action={uploadAsset.bind(null, workspace.id)} />
    </details>}

    <form action={path} className="core-card flex flex-wrap items-end gap-3" role="search">
      <label className="grid min-w-0 flex-1 basis-52 gap-1 text-sm font-medium">Cari nama aset <input className="core-field" type="search" name="q" maxLength={100} defaultValue={search} placeholder="Cari file…" /></label>
      <label className="grid flex-1 basis-32 gap-1 text-sm font-medium">Jenis file <select className="core-field" name="type" defaultValue={category ?? ""}>
        <option value="">Semua jenis</option>
        {assetCategories.map((item) => <option key={item} value={item}>{categories[item]}</option>)}
      </select></label>
      <button className="core-btn" type="submit">Terapkan filter</button>
      {(search || category) && <Link className="core-btn" href={path}>Reset</Link>}
    </form>

    {error ? <p className="core-card text-sm text-red-700" role="alert">Pustaka gagal dimuat. Muat ulang untuk mencoba lagi.</p>
      : assets.length ? <div className="grid gap-3">
        {assets.map((asset) => {
          const kind = assetCategories.find((category) => asset.mime_type.startsWith(`${category}/`));
          const Icon = kind ? icons[kind] : LibraryBig;
          return <article key={asset.id} className="core-card flex min-w-0 flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 flex-1 basis-56 items-center gap-3">
              <div className="shrink-0 rounded-lg bg-emerald-100 p-2.5 text-emerald-900"><Icon size={21} aria-hidden /></div>
              <div className="min-w-0">
                <h2 className="break-words font-semibold">{asset.name}</h2>
                <p className="core-subtle text-sm">{kind ? categories[kind] : asset.mime_type} · {formatSize(asset.size_bytes)}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-start gap-2">
              <a className="core-btn inline-flex items-center gap-1.5" href={`${path}/${asset.id}/download`} download><Download size={16} aria-hidden /> Unduh</a>
              {role !== "viewer" && <details>
                <summary className="core-btn inline-flex cursor-pointer items-center gap-1.5 text-red-700"><Trash2 size={16} aria-hidden /> Hapus</summary>
                <form className="mt-3 grid max-w-48 gap-2" action={deleteAsset.bind(null, workspace.id, asset.id)}>
                  <p className="text-sm">File akan dihapus permanen dari workspace.</p>
                  <button className="core-btn !border-red-200 text-red-800" type="submit">Hapus permanen</button>
                </form>
              </details>}
            </div>
          </article>;
        })}
      </div> : <div className="core-card">
        <h2 className="font-semibold">{search || category ? "Tidak ada aset yang cocok" : "Pustaka masih kosong"}</h2>
        <p className="core-subtle mt-1 text-sm">{search || category ? "Ubah nama pencarian atau jenis file." : role === "viewer" ? "Aset baru akan muncul setelah anggota yang punya izin mengunggahnya." : "Unggah file media pertama untuk workspace Anda."}</p>
      </div>}
    {!error && (page > 1 || (count ?? 0) > offset + assets.length) && <nav aria-label="Halaman aset" className="core-actions">
      {page > 1 && <Link className="core-btn" href={pageUrl(page - 1)}>Sebelumnya</Link>}
      <span className="core-subtle text-sm">Halaman {page}</span>
      {(count ?? 0) > offset + assets.length && page < 1000 && <Link className="core-btn" href={pageUrl(page + 1)}>Berikutnya</Link>}
    </nav>}
  </div>;
}
