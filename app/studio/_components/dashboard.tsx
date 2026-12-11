"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Clapperboard, Image, Layers3, Monitor, Megaphone, FolderPlus, Plus, LayoutTemplate, CircleDot, Clock3 } from "lucide-react";
import { studioClient } from "../supabase";
import { canEdit, projectStatus, type Asset, type Project, type Workspace } from "../model";
import { studioHref } from "../navigation";
import { formats, readDocument, type Format } from "../_editor/document";
import { templates, type Template } from "../templates";

export const projectFields = "id,name,description,status,created_at,updated_at,editor_state";
const assetFields = "id,name,object_path,mime_type,size_bytes";
const statusKeys = Object.keys(projectStatus) as (keyof typeof projectStatus)[];
const colors = ["#b7c1bf", "#078153", "#75ca9d", "#344840"];
const formatIcons = { video: Clapperboard, photo: Image, design: Layers3, content: Monitor, campaign: Megaphone, custom: FolderPlus };
export type QuickCreate = (format: Format, template?: Template) => void;
type Overview = { counts: number[]; assets: number; recent: Project[]; files: Asset[] };

export function FormatIcon({ format, size = 17 }: { format: Format; size?: number }) {
  const Icon = formatIcons[format];
  return <Icon size={size} strokeWidth={1.75} />;
}

function CardLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link className="dash-link" href={href}>{children}<ArrowRight size={14} /></Link>;
}

export function TemplateCard({ template, onUse }: { template: Template; onUse?: () => void }) {
  return <div className="template-card">
    <div className="template-art" style={{ backgroundColor: template.background, color: template.id === "product-launch" ? "#143e2b" : "#fff", "--accent": template.accent } as React.CSSProperties}>
      <LayoutTemplate size={18} /><strong>{template.name}</strong>
    </div>
    {onUse && <button className="studio-secondary" onClick={onUse}>Gunakan template</button>}
  </div>;
}

export function Templates({ workspace, create }: { workspace: Workspace; create: QuickCreate }) {
  return <div className="template-library">
    {templates.map(template => <TemplateCard key={template.id} template={template} onUse={canEdit(workspace.role) ? () => create(template.format, template) : undefined} />)}
  </div>;
}

export function Dashboard({ workspace, timeZone, create, production = false }: {
  workspace: Workspace; timeZone: string; create: QuickCreate; production?: boolean;
}) {
  const [overview, setOverview] = useState<Overview>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const db = studioClient();
    const counts = statusKeys.map(status => db.from("projects").select("id", { count: "exact", head: true })
      .eq("workspace_id", workspace.id).eq("status", status).abortSignal(controller.signal));
    Promise.all([
      db.from("projects").select(projectFields).eq("workspace_id", workspace.id).order("updated_at", { ascending: false })
        .limit(production ? 24 : 5).abortSignal(controller.signal).returns<Project[]>(),
      db.from("assets").select(assetFields, { count: "exact" }).eq("workspace_id", workspace.id)
        .order("created_at", { ascending: false }).limit(4).abortSignal(controller.signal).returns<Asset[]>(),
      Promise.all(counts),
    ]).then(([projects, assets, result]) => {
      if (controller.signal.aborted) return;
      if (projects.error || assets.error || result.some(item => item.error)) setError(true);
      else setOverview({ counts: result.map(item => item.count ?? 0), assets: assets.count ?? 0, recent: projects.data, files: assets.data });
    });
    return () => controller.abort();
  }, [workspace.id, production]);

  const date = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone });
  const time = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone });
  const writable = canEdit(workspace.role);
  const total = overview?.counts.reduce((sum, count) => sum + count, 0) ?? 0;
  let offset = 0;
  const gradient = overview?.counts.map((count, index) => {
    const start = offset;
    offset += total ? count / total * 100 : 0;
    return `${colors[index]} ${start}% ${offset}%`;
  }).join(", ");

  return (
    <div className="dashboard-grid">
      {!production && <>
        <section className="dashboard-hero">
          <div>
            <p className="studio-eyebrow">PRASARA CREATIVE STUDIO</p>
            <h1>Produksi kreatif,<br />dari brief hingga rilis.</h1>
            <p>Rancang, kelola, dan selesaikan proyek kreatif bersama tim Anda dalam satu workspace.</p>
            <div className="flex flex-wrap gap-2">
              {writable && <button className="studio-button" onClick={() => create("custom")}><Plus size={17} /> Buat proyek</button>}
              <Link className="studio-secondary" href={studioHref(workspace.id, "projects")}>Lihat proyek <ArrowRight size={14} /></Link>
            </div>
          </div>
          <div className="dashboard-hero-image" aria-hidden="true" />
        </section>
        <section className="studio-card dashboard-quick">
          <header className="dash-heading"><h2>Quick Create Project</h2></header>
          {writable ? <div className="quick-grid">
            {(Object.keys(formats) as Format[]).map(format => (
              <button key={format} onClick={() => create(format)}><FormatIcon format={format} size={25} /><span>{formats[format]}</span></button>
            ))}
          </div> : <p className="muted-empty">Akses baca. Pemilik dan editor dapat membuat proyek.</p>}
        </section>
      </>}
      {error && <p role="alert" className="dashboard-message">Data workspace gagal dimuat. Muat ulang halaman untuk mencoba lagi.</p>}
      {!overview && !error && <p role="status" className="dashboard-message">Memuat data workspace…</p>}
      {overview && <>
        <section className="studio-card dashboard-recent">
          <header className="dash-heading"><h2>Recent Projects</h2><CardLink href={studioHref(workspace.id, "projects")}>Semua proyek</CardLink></header>
          {overview.recent.length ? <table className="project-table">
            <thead><tr><th>Proyek</th><th>Tipe</th><th>Status produksi</th><th>Diperbarui</th><th><span className="sr-only">Editor</span></th></tr></thead>
            <tbody>{overview.recent.map(project => {
              const format = readDocument(project.editor_state).format;
              return <tr key={project.id}>
                <td><Link className="table-project" href={studioHref(workspace.id, "projects", project.id, true)}>
                  <span className={`project-tile project-tile-${format}`}><FormatIcon format={format} size={20} /></span><strong>{project.name}</strong>
                </Link></td>
                <td>{formats[format]}</td><td><span className={`status-pill ${project.status}`}>{projectStatus[project.status]}</span></td>
                <td>{date.format(new Date(project.updated_at))}</td>
                <td><Link className="icon-button" title="Buka editor" aria-label={`Buka editor ${project.name}`} href={studioHref(workspace.id, "projects", project.id)}><ArrowRight size={16} /></Link></td>
              </tr>;
            })}</tbody>
          </table> : <p className="muted-empty">Belum ada proyek di workspace ini.</p>}
        </section>
        <div className="dashboard-insights">
        <section className="studio-card dashboard-status">
          <header className="dash-heading"><h2>Production Status</h2><span className="text-xs text-muted">Semua proyek</span></header>
          <div className="status-chart">
            <div className="status-ring" style={{ background: total ? `conic-gradient(${gradient})` : "#e9eeeb" }}>
              <div><strong>{total}</strong><span>Proyek</span></div>
            </div>
            <ul>{statusKeys.map((key, i) => <li key={key}><span className="status-dot" style={{ background: colors[i] }} />{projectStatus[key]}<strong>{overview.counts[i]}</strong></li>)}</ul>
          </div>
        </section>
        <section className="studio-card dashboard-activity">
          <header className="dash-heading"><h2>Production Activity</h2>{!production && <CardLink href={studioHref(workspace.id, "production")}>Lihat aktivitas</CardLink>}</header>
          {overview.recent.length ? <ol className="activity-list">{overview.recent.map(project => {
            const created = project.created_at === project.updated_at;
            const Icon = created ? Plus : project.status === "completed" ? CircleDot : Clock3;
            return <li key={project.id}><span className="activity-icon"><Icon size={15} /></span>
              <div><strong>{created ? "Proyek dibuat" : "Proyek diperbarui"}</strong>
                <Link href={studioHref(workspace.id, "projects", project.id, true)}>{project.name}</Link>
                <time dateTime={project.updated_at}>{time.format(new Date(project.updated_at))}</time>
              </div></li>;
          })}</ol> : <p className="muted-empty">Belum ada aktivitas proyek.</p>}
        </section>
        </div>
        {!production && <div className="dashboard-libraries">
          <section className="studio-card dashboard-library">
            <header className="dash-heading"><h2><Image size={19} /> Asset Library</h2><CardLink href={studioHref(workspace.id, "assets")}>Lihat aset</CardLink></header>
            <p className="library-count">{overview.assets} <span>Aset</span></p>
            {overview.files.length ? <div className="asset-thumbnails">{overview.files.map(file =>
              <Link key={file.id} className="asset-mini" href={studioHref(workspace.id, "assets")} title={file.name}>
                {file.mime_type.startsWith("image/") ? <img src={`/studio/aset/${file.id}?preview`} alt={file.name} /> : <><Image size={19} /><span>{file.name}</span></>}
              </Link>
            )}</div> : <p className="muted-empty">Unggah aset agar tersedia bagi workspace.</p>}
          </section>
          <section className="studio-card dashboard-library">
            <header className="dash-heading"><h2><Layers3 size={19} /> Template Library</h2><CardLink href={studioHref(workspace.id, "templates")}>Lihat template</CardLink></header>
            <p className="library-count">{templates.length} <span>Template</span></p>
            <div className="template-library mini">{templates.map(template => <TemplateCard key={template.id} template={template} />)}</div>
          </section>
        </div>}
      </>}
    </div>
  );
}
