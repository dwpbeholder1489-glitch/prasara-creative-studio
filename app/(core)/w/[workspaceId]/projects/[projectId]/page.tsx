import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clapperboard } from "lucide-react";
import { requireWorkspace } from "@/lib/core";
import { updateProject } from "../actions";
import { dateLabel, statusNames, statuses, statusStyles, type Project } from "../model";

const notices: Record<string, string> = {
  invalid: "Periksa nama, deskripsi, dan status proyek.",
  failed: "Perubahan tidak tersimpan. Muat ulang dan coba lagi.",
  created: "Proyek berhasil dibuat.",
  saved: "Perubahan proyek tersimpan.",
};

export default async function ProjectPage({ params, searchParams }: {
  params: Promise<{ workspaceId: string; projectId: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const [{ workspaceId, projectId }, { notice }] = await Promise.all([params, searchParams]);
  const { supabase, workspace, role } = await requireWorkspace(workspaceId);
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(projectId)) notFound();
  const { data, error } = await supabase.from("projects").select("id,name,description,status,updated_at")
    .eq("workspace_id", workspace.id).eq("id", projectId).maybeSingle();
  const root = `/w/${workspace.id}`;
  if (error) return <div className="core-card" role="alert">Proyek gagal dimuat. Muat ulang untuk mencoba lagi.</div>;
  if (!data) notFound();
  const project = data as Project;
  const readOnly = role === "viewer";
  const message = typeof notice === "string" && Object.hasOwn(notices, notice) ? notices[notice] : null;
  const failed = notice === "invalid" || notice === "failed";

  return <div className="core-stack max-w-4xl">
    <Link className="core-subtle inline-flex w-fit items-center gap-2 text-sm font-medium hover:underline" href={`${root}/projects`}><ArrowLeft size={16} aria-hidden /> Semua proyek</Link>
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="break-words text-3xl font-semibold tracking-tight">{project.name}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[project.status]}`}>{statusNames[project.status]}</span>
          <span className="core-subtle text-sm">Diperbarui {dateLabel(project.updated_at)}</span>
        </div>
      </div>
      <Link className="core-btn core-btn-primary inline-flex items-center gap-2" href={`${root}/editor/${project.id}`}><Clapperboard size={18} aria-hidden /> Buka editor</Link>
    </header>
    {message && <p role={failed ? "alert" : "status"} className={`core-card text-sm ${failed ? "text-red-700" : "text-emerald-800"}`}>{message}</p>}
    <section className="core-card">
      <h2 className="mb-5 text-lg font-semibold">Detail proyek</h2>
      {readOnly ? <p className="core-subtle whitespace-pre-wrap break-words">{project.description || "Belum ada brief."}</p> :
        <form action={updateProject.bind(null, workspace.id, project.id)} className="core-stack">
          <label className="grid gap-1 font-medium">Nama proyek <input className="core-field" name="name" required maxLength={120} defaultValue={project.name} /></label>
          <label className="grid gap-1 font-medium">Brief singkat <textarea className="core-field" name="description" rows={5} maxLength={2000} defaultValue={project.description ?? ""} /></label>
          <label className="grid gap-1 font-medium">Status <select className="core-field" name="status" defaultValue={project.status}>
            {statuses.map((status) => <option value={status} key={status}>{statusNames[status]}</option>)}
          </select></label>
          <p className="core-subtle text-sm">Status Diarsipkan memindahkan proyek dari daftar aktif tanpa menghapusnya.</p>
          <div><button className="core-btn core-btn-primary" type="submit">Simpan perubahan</button></div>
        </form>}
    </section>
  </div>;
}
