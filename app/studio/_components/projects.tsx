"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { canEdit, projectStatus, type Project, type Workspace } from "../model";
import { studioClient } from "../supabase";
import { studioHref, preproductionHref } from "../navigation";
import { readDocument, formats } from "../_editor/document";
import { FormatIcon, projectFields } from "./dashboard";

const fields = projectFields;
const pageSize = 30;

export function Jobs({ workspace, project, onDirty, back }: {
  workspace: Workspace; project: string | null; onDirty: (value: boolean) => void; back: () => void;
}) {
  const [items, setItems] = useState<Project[]>();
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const router = useRouter();

  useEffect(() => {
    const controller = new AbortController();
    let query = studioClient().from("projects").select(fields, { count: "exact" }).eq("workspace_id", workspace.id);
    query = project ? query.eq("id", project) : query.order("updated_at", { ascending: false }).order("id").range(page * pageSize, (page + 1) * pageSize - 1);
    query.abortSignal(controller.signal).returns<Project[]>().then(({ data, count, error }) => {
      if (controller.signal.aborted) return;
      setItems(data ?? []);
      setTotal(count ?? 0);
      if (error) setNotice("Daftar proyek gagal dimuat.");
      else if (project && !data?.length) setNotice("Proyek tidak ditemukan di workspace ini.");
    });
    return () => controller.abort();
  }, [workspace.id, page, project]);

  function close() { router.push(studioHref(workspace.id, "projects")); }

  if (project && items?.[0]) return <ProjectEditor project={items[0]} workspace={workspace} onDirty={onDirty} onClose={close} back={back} />;

  return <section className="studio-card">
    <div className="dash-heading"><h2>Daftar proyek</h2><span className="text-sm text-muted">{total} proyek</span></div>
    {notice && <p className="muted-empty" role="alert">{notice}</p>}
    {!items && <p className="muted-empty">Memuat proyek…</p>}
    {!items?.length && !notice && items && <p className="muted-empty">Belum ada proyek.</p>}
    {!!items?.length && <table className="project-table">
      <thead><tr><th>Proyek</th><th>Tipe</th><th>Status produksi</th><th>Diperbarui</th><th><span className="sr-only">Editor</span></th></tr></thead>
      <tbody>{items.map(item => {
        const format = readDocument(item.editor_state).format;
        return <tr key={item.id}>
          <td><Link className="table-project" href={studioHref(workspace.id, "projects", item.id, true)}><span className={`project-tile project-tile-${format}`}><FormatIcon format={format} size={20} /></span><strong>{item.name}</strong></Link></td>
          <td>{formats[format]}</td><td><span className={`status-pill ${item.status}`}>{projectStatus[item.status]}</span></td>
          <td>{new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(new Date(item.updated_at))}</td>
          <td><Link className="icon-button" title="Buka editor" aria-label={`Buka editor ${item.name}`} href={studioHref(workspace.id, "projects", item.id)}><ArrowRight size={16} /></Link></td>
        </tr>;
      })}</tbody>
    </table>}
    {total > pageSize && <div className="mt-5 flex flex-wrap gap-2">
      <button className="studio-secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Sebelumnya</button>
      <button className="studio-secondary" disabled={(page + 1) * pageSize >= total} onClick={() => setPage(page + 1)}>Berikutnya</button>
    </div>}
  </section>;
}

function sameDraft(a: Project, b: Project) {
  return a.name === b.name && a.description === b.description && a.status === b.status;
}

function ProjectEditor({ project, workspace, onClose, onDirty, back }: {
  project: Project; workspace: Workspace; onClose: () => void; onDirty: (value: boolean) => void; back: () => void;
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
        <button type="button" className="studio-secondary" disabled={dirty || saving || busy} onClick={back}>← Kembali</button>
        {writable && <button type="button" className="text-sm font-semibold text-red-800 disabled:opacity-50" disabled={dirty || saving || busy} onClick={remove}>Hapus proyek</button>}
      </div>
      <div className="flex flex-wrap gap-2"><Link className="studio-button" href={studioHref(workspace.id, "projects", project.id)}
        aria-disabled={dirty || saving || busy} onClick={event => { if (dirty || saving || busy) event.preventDefault(); }}>Buka Creative Editor <ArrowRight size={15} /></Link>
      <Link className="studio-secondary" href={preproductionHref(workspace.id, project.id)} aria-disabled={dirty || saving || busy}
        onClick={event => { if (dirty || saving || busy) event.preventDefault(); }}>Script &amp; Storyboard</Link></div>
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
