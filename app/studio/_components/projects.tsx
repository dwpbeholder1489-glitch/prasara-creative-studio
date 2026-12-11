"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { canEdit, projectStatus, type Project, type Workspace } from "../model";
import { studioClient } from "../supabase";

const fields = "id,name,description,status,updated_at";
const pageSize = 30;

export function Projects({ workspace, onDirty }: { workspace: Workspace; onDirty: (value: boolean) => void }) {
  const [projects, setProjects] = useState<Project[]>();
  const [selected, setSelected] = useState<Project>();
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [revision, reload] = useState(0);
  const writable = canEdit(workspace.role);

  useEffect(() => {
    const controller = new AbortController();
    studioClient().from("projects").select(fields, { count: "exact" }).eq("workspace_id", workspace.id)
      .order("updated_at", { ascending: false }).order("id").range(page * pageSize, (page + 1) * pageSize - 1)
      .abortSignal(controller.signal).returns<Project[]>().then(({ data, count, error }) => {
        if (controller.signal.aborted) return;
        setProjects(data ?? []);
        setTotal(count ?? 0);
        if (error) setNotice("Daftar proyek gagal dimuat.");
      });
    return () => controller.abort();
  }, [workspace.id, page, revision]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name")).trim();
    if (!name) return;
    setCreating(true);
    setNotice("");
    const { data, error } = await studioClient().from("projects").insert({ name, workspace_id: workspace.id })
      .select(fields).single<Project>();
    if (error) setNotice("Gagal membuat proyek.");
    else { setSelected(data); setPage(0); reload((value) => value + 1); }
    setCreating(false);
  }

  if (selected) return <ProjectEditor key={selected.id} project={selected} workspace={workspace} onDirty={onDirty}
    onClose={() => { setSelected(undefined); reload((value) => value + 1); }} />;

  return (
    <div className="grid gap-5">
      {writable && <form className="studio-card studio-form sm:grid-cols-[1fr_auto] sm:items-end" onSubmit={create}>
        <label>Nama proyek baru<input name="name" required maxLength={120} placeholder="Contoh: Kampanye peluncuran" /></label>
        <button disabled={creating} className="studio-button">{creating ? "Membuat…" : "Buat proyek"}</button>
      </form>}
      <p role="status" className="text-sm text-muted">{notice}</p>
      <section className="studio-card">
        <h2 className="text-lg font-semibold">Daftar proyek</h2>
        <ul className="mt-2 divide-y divide-ink/10">
          {projects?.map((project) => (
            <li key={project.id}>
              <button type="button" onClick={() => setSelected(project)} className="flex w-full flex-wrap justify-between gap-2 px-1 py-4 text-left text-sm hover:text-[#63488a]">
                <strong className="break-all">{project.name}</strong><span>{projectStatus[project.status]}</span>
              </button>
            </li>
          ))}
        </ul>
        {!projects && <p className="mt-3 text-sm text-muted">Memuat proyek…</p>}
        {projects?.length === 0 && !notice && <p className="mt-3 text-sm text-muted">Belum ada proyek.</p>}
        {total > pageSize && <div className="mt-5 flex gap-2">
          <button className="studio-secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Sebelumnya</button>
          <button className="studio-secondary" disabled={(page + 1) * pageSize >= total} onClick={() => setPage(page + 1)}>Berikutnya</button>
        </div>}
      </section>
    </div>
  );
}

function sameDraft(a: Project, b: Project) {
  return a.name === b.name && a.description === b.description && a.status === b.status;
}

function ProjectEditor({ project, workspace, onClose, onDirty }: {
  project: Project; workspace: Workspace; onClose: () => void; onDirty: (value: boolean) => void;
}) {
  const [draft, setDraft] = useState(project);
  const [stored, setStored] = useState(project);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const writable = canEdit(workspace.role);
  const dirty = !sameDraft(draft, stored);
  const valid = draft.name.trim().length > 0;

  useEffect(() => { onDirty(dirty || saving || busy); }, [dirty, saving, busy, onDirty]);
  useEffect(() => () => onDirty(false), [onDirty]);

  useEffect(() => {
    if (!writable || !dirty || !valid || saving || error || busy) return;
    const timeout = setTimeout(async () => {
      if (inFlight.current) return;
      inFlight.current = true;
      setSaving(true);
      const { data, error: failure } = await studioClient().from("projects")
        .update({ name: draft.name.trim(), status: draft.status, description: draft.description })
        .eq("id", project.id).eq("workspace_id", workspace.id).eq("updated_at", stored.updated_at)
        .select(fields).maybeSingle<Project>();
      if (failure) setError("Simpan otomatis gagal. Coba lagi.");
      else if (!data) setError("Proyek berubah di sesi lain atau akses telah dicabut. Muat ulang sebelum melanjutkan.");
      else {
        setStored(data);
        setDraft((current) => sameDraft(current, draft) ? data : current);
      }
      inFlight.current = false;
      setSaving(false);
    }, 650);
    return () => clearTimeout(timeout);
  }, [draft, stored.updated_at, workspace.id, project.id, writable, dirty, valid, saving, error, busy]);

  async function remove() {
    if (!window.confirm(`Hapus proyek “${stored.name}” secara permanen?`)) return;
    setBusy(true);
    const { data, error } = await studioClient().from("projects").delete().eq("id", stored.id)
      .eq("workspace_id", workspace.id).eq("updated_at", stored.updated_at).select("id").maybeSingle();
    if (error || !data) {
      setError("Proyek gagal dihapus atau sudah berubah.");
      setBusy(false);
    } else onClose();
  }

  return (
    <section className="studio-card grid gap-5">
      <div className="flex flex-wrap justify-between gap-2">
        <button type="button" className="studio-secondary" disabled={dirty || saving || busy} onClick={onClose}>← Daftar proyek</button>
        {writable && <button type="button" className="text-sm font-semibold text-red-800 disabled:opacity-50" disabled={dirty || saving || busy} onClick={remove}>Hapus proyek</button>}
      </div>
      <div className="studio-form">
        <label>Nama proyek<input value={draft.name} maxLength={120} readOnly={!writable}
          onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
        <label>Status<select value={draft.status} disabled={!writable}
          onChange={(event) => setDraft({ ...draft, status: event.target.value as Project["status"] })}>
          {Object.entries(projectStatus).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Brief proyek<textarea rows={9} value={draft.description} maxLength={5000} readOnly={!writable}
          onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
      </div>
      <p className="text-sm text-muted" role="status">
        {error || (!writable ? "Akses baca" : !valid ? "Nama proyek wajib diisi." : saving || dirty ? "Menyimpan perubahan…" : "Semua perubahan tersimpan.")}
      </p>
      {error && <div className="flex flex-wrap gap-2">
        <button className="studio-secondary" onClick={() => setError("")}>Coba simpan lagi</button>
        <button className="studio-secondary" onClick={onClose}>Buang perubahan dan buka daftar</button>
      </div>}
    </section>
  );
}
