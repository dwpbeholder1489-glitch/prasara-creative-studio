import Link from "next/link";
import { FolderOpen, Plus, ArrowUpRight } from "lucide-react";
import { requireWorkspace } from "@/lib/core";
import { createProject } from "./actions";
import { dateLabel, parseStatus, statusNames, statuses, statusStyles, type Project } from "./model";

const pageSize = 24;
const notices: Record<string, string> = {
  permission: "Peran Anda hanya dapat melihat proyek.",
  invalid: "Periksa nama dan deskripsi proyek, lalu coba lagi.",
  failed: "Proyek belum tersimpan. Coba lagi.",
};

export default async function ProjectsPage({ params, searchParams }: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{ status?: string; page?: string; notice?: string }>;
}) {
  const [{ workspaceId }, filters] = await Promise.all([params, searchParams]);
  const { supabase, workspace, role } = await requireWorkspace(workspaceId);
  const path = `/w/${workspace.id}/projects`;
  const filter = parseStatus(filters.status);
  const candidatePage = Number(filters.page);
  const page = Number.isSafeInteger(candidatePage) && candidatePage > 0 ? Math.min(candidatePage, 1000) : 1;
  const offset = (page - 1) * pageSize;
  let query = supabase.from("projects").select("id,name,description,status,updated_at", { count: "exact" })
    .eq("workspace_id", workspace.id).order("updated_at", { ascending: false }).order("id");
  query = filter ? query.eq("status", filter) : query.neq("status", "archived");
  const { data, error, count } = await query.range(offset, offset + pageSize - 1);
  const projects = (data ?? []) as Project[];
  const notice = typeof filters.notice === "string" && Object.hasOwn(notices, filters.notice) ? notices[filters.notice] : null;
  const pageUrl = (number: number) => `${path}?${filter ? `status=${filter}&` : ""}page=${number}`;

  return <div className="core-stack">
    <header>
      <p className="core-subtle text-sm">Ruang produksi</p>
      <h1 className="text-3xl font-semibold tracking-tight">Proyek</h1>
      <p className="core-subtle mt-2">Susun brief, pantau status, dan buka ruang editor produksi.</p>
    </header>
    {notice && <p className="core-card text-sm text-red-700" role="alert">{notice}</p>}
    {role !== "viewer" && <details className="core-card" open={Boolean(notice)}>
      <summary className="cursor-pointer list-none font-semibold"><span className="inline-flex items-center gap-2"><Plus size={18} aria-hidden /> Proyek baru</span></summary>
      <form action={createProject.bind(null, workspace.id)} className="core-stack mt-4">
        <label className="grid gap-1 font-medium">Nama proyek <input className="core-field" name="name" required maxLength={120} placeholder="Contoh: Video promosi akhir tahun" /></label>
        <label className="grid gap-1 font-medium">Brief singkat <textarea className="core-field" name="description" rows={3} maxLength={2000} placeholder="Tujuan, audiens, dan gagasan utama" /></label>
        <div><button className="core-btn core-btn-primary" type="submit">Buat proyek</button></div>
      </form>
    </details>}
    <nav aria-label="Filter status proyek" className="flex flex-wrap gap-2">
      <Link aria-current={!filter ? "page" : undefined} className={`core-btn ${!filter ? "core-btn-primary" : ""}`} href={path}>Aktif</Link>
      {statuses.map((status) => <Link key={status} href={`${path}?status=${status}`} aria-current={filter === status ? "page" : undefined} className={`core-btn ${filter === status ? "core-btn-primary" : ""}`}>{statusNames[status]}</Link>)}
    </nav>
    {error ? <p className="core-card text-sm text-red-700" role="alert">Daftar proyek gagal dimuat. Muat ulang untuk mencoba lagi.</p>
      : projects.length ? <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {projects.map((project) => <Link key={project.id} className="core-card group flex min-w-0 flex-col gap-4 transition hover:border-emerald-500 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-emerald-600" href={`${path}/${project.id}`}>
          <div className="flex items-start justify-between gap-3">
            <span className="rounded-lg bg-emerald-100 p-2.5 text-emerald-900"><FolderOpen size={21} aria-hidden /></span>
            <ArrowUpRight size={18} className="core-subtle" aria-hidden />
          </div>
          <div className="min-w-0">
            <h2 className="break-words text-lg font-semibold">{project.name}</h2>
            {project.description && <p className="core-subtle mt-1 line-clamp-2 break-words text-sm">{project.description}</p>}
          </div>
          <div className="mt-auto flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[project.status]}`}>{statusNames[project.status]}</span>
            <time className="core-subtle text-xs" dateTime={project.updated_at}>{dateLabel(project.updated_at)}</time>
          </div>
        </Link>)}
      </div> : <div className="core-card">
        <h2 className="font-semibold">Belum ada proyek di tampilan ini</h2>
        <p className="core-subtle mt-1 text-sm">Pilih status lain{role !== "viewer" ? " atau buat proyek baru" : ""} untuk melanjutkan.</p>
      </div>}
    {!error && (page > 1 || (count ?? 0) > offset + projects.length) && <nav aria-label="Halaman proyek" className="core-actions">
      {page > 1 && <Link className="core-btn" href={pageUrl(page - 1)}>Sebelumnya</Link>}
      <span className="core-subtle text-sm">Halaman {page}</span>
      {(count ?? 0) > offset + projects.length && page < 1000 && <Link className="core-btn" href={pageUrl(page + 1)}>Berikutnya</Link>}
    </nav>}
  </div>;
}
