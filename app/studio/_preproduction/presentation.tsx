"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, BookOpen, Check, Clapperboard, Clock3, Copy, Film, FileText, Image as ImageIcon, Layers3, ListChecks, Music, Plus, Redo2, Save, Scissors, Settings2, Trash2, Undo2, Upload, Wand2 } from "lucide-react";
import { projectStatus } from "../model";
import { ratios, type Document as CreativeDocument } from "../_editor/document";
import { drawFrame, syncMedia } from "../_editor/render";
import { useMedia } from "../_editor/use-media";
import { blankScene, blankShot, blueprintLimits, duplicateScene, moveScene, splitScene, validateBlueprint, type Blueprint, type Scene } from "./model";
import { autoAssignAssets, createShotList, previewProduction } from "./engine";

export type Phase04Asset = { id: string; name: string; mime_type: string };
export type Phase04ProjectSummary = { id: string; name: string; status: string; updatedAt: string; version?: number; sceneCount?: number; storyboardCount?: number };
export type Phase04Version = { id: string; label: string; createdAt: string };
export type ProductionMode = Blueprint["mode"];
export type Phase04DashboardProps = {
  projects: Phase04ProjectSummary[]; busy?: boolean; readOnly?: boolean; error?: string;
  onOpenProject: (id: string) => void; onNewProject: (mode: ProductionMode) => void;
};
export type Phase04EditorProps = {
  project: { id: string; name: string; status: string }; blueprint: Blueprint; assets: Phase04Asset[]; versions?: Phase04Version[];
  saveState?: "idle" | "saving" | "saved" | "error"; notice?: string; editorBase?: Pick<CreativeDocument, "ratio" | "format" | "background">; readOnly?: boolean; building?: boolean; canUndo?: boolean; canRedo?: boolean;
  onChange: (next: Blueprint) => void; onBack: () => void; onUndo: () => void; onRedo: () => void; onSave: () => void;
  onVersionSave: (label: string) => void; onVersionRestore: (id: string) => void;
  onBuild: (sceneId?: string, kind?: "build" | "rebuild") => void; onOpenCreativeEditor: () => void;
  onUpload: (file: File) => Promise<Phase04Asset>; onResolveAsset: (assetId: string) => Promise<string>;
};
const modes = [
  { id: "manual", name: "Manual", description: "Susun adegan dan pilih aset sendiri.", Icon: Layers3 },
  { id: "semi", name: "Semi-Automatic", description: "Susun dari preset, lalu tinjau hasilnya.", Icon: Settings2 },
  { id: "automatic", name: "Automatic", description: "Susun dari instruksi dan aturan aset.", Icon: Wand2 },
] as const;
const tabs = [
  { id: "brief", name: "Brief", Icon: BookOpen }, { id: "script", name: "Naskah", Icon: FileText },
  { id: "scenes", name: "Adegan", Icon: Film }, { id: "storyboard", name: "Storyboard", Icon: Layers3 },
  { id: "production", name: "Produksi", Icon: Clapperboard },
] as const;
const dateLabel = (date: string) => {
  const time = new Date(date);
  return Number.isNaN(time.getTime()) ? "—" : new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(time);
};
const labelStatus = (status: string) => projectStatus[status as keyof typeof projectStatus] ?? status;
const seconds = (n: number) => Number.isFinite(n) ? (Math.round(n * 10) / 10) + " dtk" : "—";
const clock = (n: number) => Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
const assetKind = (mime: string): Scene["assets"][number]["kind"] | null => {
  const prefix = mime.split("/", 1)[0];
  return prefix === "image" || prefix === "video" || prefix === "audio" ? prefix : null;
};
const assetIcon = (kind: string) => kind === "video" ? Film : kind === "audio" ? Music : ImageIcon;
const roleNames = { reference: "Referensi", visual: "Visual", character: "Karakter", environment: "Lingkungan", audio: "Audio" } satisfies Record<Scene["assets"][number]["role"], string>;

function ModePicker({ value, change, disabled }: { value: ProductionMode; change: (mode: ProductionMode) => void; disabled?: boolean }) {
  return <div className="phase04-modes" aria-label="Mode produksi">
    {modes.map(({ id, name, description, Icon }) => <button type="button" key={id} aria-pressed={value === id}
      className="studio-secondary phase04-mode" disabled={disabled} onClick={() => change(id)}>
      <Icon size={19} aria-hidden="true" /><strong>{name}</strong><span>{description}</span>
    </button>)}
  </div>;
}

export function Phase04Dashboard({ projects, busy, error, readOnly, onOpenProject, onNewProject }: Phase04DashboardProps) {
  const [mode, setMode] = useState<ProductionMode>("manual");
  const recent = useMemo(() => projects.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5), [projects]);
  return <div className="phase04-dashboard">
      <section className="dashboard-hero phase04-hero">
        <div>
          <p className="studio-eyebrow">SCRIPT &amp; STORYBOARD STUDIO</p>
          <h1>Rancang cerita. Siapkan produksi.</h1>
          <p>Susun brief, naskah, storyboard, dan arahan produksi sebelum membuka editor kreatif.</p>
          {!readOnly && <button className="studio-button" disabled={busy} onClick={() => onNewProject(mode)}><Plus size={16} /> Pra-Produksi Baru</button>}
        </div>
        <div className="dashboard-hero-image phase04-hero-art" aria-hidden="true"><Clapperboard size={84} strokeWidth={1.25} /></div>
      </section>
      <section className="studio-card phase04-choose">
        <div className="dash-heading"><h2>Mode Produksi</h2></div>
        <ModePicker value={mode} change={setMode} />
        <p className="phase04-note">Tanpa AI. Pilihan ini dipakai saat membuat pra-produksi baru.</p>
      </section>
      <section className="studio-card phase04-projects">
        <div className="dash-heading"><h2>Proyek Pra-Produksi</h2><span className="phase04-note">{projects.length} proyek</span></div>
        {error ? <p role="alert" className="phase04-empty">{error}</p> :
          busy && !projects.length ? <p role="status" className="phase04-empty">Memuat proyek workspace…</p> :
          projects.length ? <div className="phase04-table-wrap"><table className="project-table phase04-table">
            <thead><tr><th scope="col">Proyek</th><th scope="col">Naskah</th><th scope="col">Adegan</th><th scope="col">Storyboard</th><th scope="col">Status</th><th scope="col">Diperbarui</th><th scope="col"><span className="sr-only">Aksi</span></th></tr></thead>
            <tbody>{projects.map(project => <tr key={project.id}>
              <td><button type="button" className="table-project" onClick={() => onOpenProject(project.id)}><span className="project-tile"><Clapperboard size={17} /></span><strong>{project.name}</strong></button></td>
              <td>{project.version ? "v" + project.version : "—"}</td><td>{project.sceneCount ?? 0}</td>
              <td>{project.storyboardCount ?? 0}/{project.sceneCount ?? 0}</td>
              <td><span className={"status-pill " + project.status}>{labelStatus(project.status)}</span></td>
              <td>{dateLabel(project.updatedAt)}</td>
              <td><button type="button" className="icon-button" onClick={() => onOpenProject(project.id)} aria-label={"Buka " + project.name}><ArrowRight size={16} /></button></td>
            </tr>)}</tbody>
          </table></div> :
          <p className="phase04-empty">Belum ada proyek di workspace ini. Buat pra-produksi baru untuk mulai menyusun naskah.</p>}
      </section>
      <div className="phase04-insights">
        <section className="studio-card">
          <div className="dash-heading"><h2>Alur Kerja Pra-Produksi</h2></div>
          <ol className="phase04-flow">{tabs.map(({ id, name, Icon }) => <li key={id}><Icon size={20} aria-hidden="true" /><span>{name}</span></li>)}</ol>
        </section>
        <section className="studio-card">
          <div className="dash-heading"><h2>Pembaruan Proyek Terbaru</h2></div>
          {recent.length ? <ul className="activity-list phase04-activity">{recent.map(project => <li key={project.id}><Clock3 size={15} aria-hidden="true" />
            <button type="button" className="dash-link" onClick={() => onOpenProject(project.id)}>{project.name}</button>
            <time dateTime={project.updatedAt}>{dateLabel(project.updatedAt)}</time>
          </li>)}</ul> : <p className="phase04-note">Belum ada proyek yang diperbarui.</p>}
        </section>
      </div>
    </div>;
}

type InputProps = { label: string; value: string; onChange: (val: string) => void; rows?: number; placeholder?: string; wide?: boolean };
function Field({ label, value, onChange, rows, placeholder, wide }: InputProps) {
  return <label className={wide ? "phase04-wide" : undefined}>{label}
    {rows ? <textarea rows={rows} value={value} placeholder={placeholder} onChange={ev => onChange(ev.target.value)} /> :
      <input value={value} placeholder={placeholder} onChange={ev => onChange(ev.target.value)} />}
  </label>;
}
function Card({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={"studio-card " + (className ?? "")}><div className="dash-heading"><h2>{title}</h2>{action}</div>{children}</section>;
}

function AssetPreview({ item, resolve, play = false, at = 0, transport = false }: {
  item: Scene["assets"][number]; resolve: Phase04EditorProps["onResolveAsset"]; play?: boolean; at?: number; transport?: boolean;
}) {
  const [media, setMedia] = useState<{ id: string; url?: string; error?: boolean }>();
  const el = useRef<HTMLMediaElement | null>(null);
  const { id, kind, label } = item;
  useEffect(() => {
    let live = true;
    resolve(id).then(url => { if (live) setMedia({ id, url }); }, () => { if (live) setMedia({ id, error: true }); });
    return () => { live = false; };
  }, [id, resolve]);
  const current = media?.id === id ? media : undefined;
  useEffect(() => {
    const element = el.current;
    if (!transport || !element || !current?.url) return;
    const sync = () => {
      const max = Number.isFinite(element.duration) ? element.duration : at;
      const actual = Math.min(at, max);
      if (Math.abs(element.currentTime - actual) > 0.4) element.currentTime = actual;
      if (play && actual < max) void element.play().catch(() => undefined); else element.pause();
    };
    if (element.readyState > 0) sync();
    else { element.addEventListener("loadedmetadata", sync, { once: true }); return () => element.removeEventListener("loadedmetadata", sync); }
  }, [at, current?.url, play, transport]);
  if (!current?.url) return <p className="phase04-note">{current?.error ? "Aset tidak tersedia" : "Memuat aset…"}: {label}</p>;
  if (kind === "image") return <img src={current.url} alt={label} loading="lazy" />;
  return kind === "video" ? <video aria-label={label} playsInline preload="metadata" controls={!transport} src={current.url} ref={node => { el.current = node; }} /> :
    <audio aria-label={label} preload="metadata" controls={!transport} src={current.url} ref={node => { el.current = node; }} />;
}

function Animatic({ blueprint, selectedId, resolve, all }: {
  blueprint: Blueprint; selectedId?: string; resolve: Phase04EditorProps["onResolveAsset"]; all: boolean;
}) {
  const scene = blueprint.scenes.find(item => item.id === selectedId);
  const scenes = all ? blueprint.scenes : scene ? [scene] : [];
  const duration = scenes.reduce((sum, item) => sum + Math.max(0, item.duration || 0), 0);
  const [current, setCurrent] = useState(0);
  const [playFrom, setPlayFrom] = useState<number | null>(null);
  const playing = playFrom !== null;
  const rangeId = useId();
  useEffect(() => {
    if (playFrom === null || duration <= 0) return;
    let start: number | undefined;
    let id: number;
    const tick = (now: number) => {
      start ??= now;
      const elapsed = Math.min(duration, playFrom + (now - start) / 1000);
      setCurrent(elapsed);
      if (elapsed >= duration) setPlayFrom(null);
      else id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playFrom, duration]);
  let active = scenes[0];
  let offset = 0;
  const point = Math.min(current, Math.max(0, duration - 0.001));
  for (const item of scenes) {
    active = item;
    if (point < offset + item.duration) break;
    offset += item.duration;
  }
  if (!active) return <p className="phase04-empty">Tambahkan adegan untuk memulai pratinjau.</p>;
  const frames = active.assets.filter(a => a.kind !== "audio" && a.role === "visual");
  const local = Math.max(0, point - offset);
  const shotPlan = createShotList({ ...blueprint, scenes: [active] }).filter(shot => shot.duration > 0);
  const shotIndex = shotPlan.findIndex(shot => local >= shot.start && local < shot.end);
  const equalSlot = Math.min(frames.length - 1, Math.floor(local / Math.max(0.001, active.duration) * frames.length));
  const frameIndex = shotPlan.length === frames.length && shotIndex >= 0 ? shotIndex : equalSlot;
  const picture = frames[frameIndex] ?? active.assets.find(a => a.kind !== "audio");
  const sound = active.assets.find(a => a.kind === "audio" && a.role === "audio");
  const mediaOffset = active.sourceOffset || 0;
  const frameStart = shotPlan.length === frames.length && shotIndex >= 0 ? shotPlan[shotIndex].start :
    frames.length > 0 ? frameIndex * active.duration / frames.length : 0;
  return <div className="phase04-animatic">
    <div className="phase04-frame">
      {picture ? <AssetPreview key={active.id + picture.id} item={picture} resolve={resolve} play={playing} at={mediaOffset + Math.max(0, local - frameStart)} transport /> :
        <div className="phase04-frame-empty"><Clapperboard size={26} /><strong>{active.title || "Adegan tanpa judul"}</strong><span>{active.visual || "Belum ada aset visual untuk adegan ini."}</span></div>}
      {active.text && <p className="phase04-caption">{active.text}</p>}
    </div>
    {sound && <AssetPreview key={active.id + sound.id} item={sound} resolve={resolve} play={playing} at={mediaOffset + local} transport />}
    <div className="phase04-preview-controls">
      <button type="button" className="studio-secondary" disabled={!duration} onClick={() => setPlayFrom(playing ? null : current >= duration ? 0 : current)}>{playing ? "Jeda" : "Putar"}</button>
      <label htmlFor={rangeId} className="sr-only">Posisi pratinjau</label>
      <input id={rangeId} type="range" min={0} max={duration || 1} step={0.01} value={Math.min(current, duration)} disabled={!duration}
        onChange={ev => { setPlayFrom(null); setCurrent(Number(ev.target.value)); }} />
      <span>{clock(Math.min(current, duration))} / {clock(duration)}</span>
    </div>
    <p className="phase04-note">Pratinjau susunan adegan, media, dan teks. Buka Creative Editor setelah build untuk melihat komposisi hasil produksi.</p>
  </div>;
}

function CompositionPreview({ blueprint, assets, base }: {
  blueprint: Blueprint; assets: Phase04Asset[]; base?: Phase04EditorProps["editorBase"];
}) {
  const result = useMemo(() => previewProduction(blueprint, assets, base), [blueprint, assets, base]);
  const doc = result.document;
  const { bank, version, unavailable, pending } = useMedia(doc.layers, assets);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [time, setTime] = useState(0);
  const [playFrom, setPlayFrom] = useState<number | null>(null);
  const running = playFrom !== null;
  const rangeId = useId();
  const [w, h] = ratios[doc.ratio];
  const factor = Math.min(1, 820 / Math.max(w, h));
  useEffect(() => {
    if (playFrom === null) return;
    let id = 0;
    let start: number | undefined;
    const tick = (now: number) => {
      start ??= now;
      const next = Math.min(doc.duration, playFrom + (now - start) / 1000);
      setTime(next);
      if (next >= doc.duration) setPlayFrom(null);
      else id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playFrom, doc.duration]);

  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    const moment = Math.min(time, Math.max(0, doc.duration - 0.001));
    syncMedia(doc, moment, bank.current, running);
    const paint = () => drawFrame(target, doc, moment, bank.current);
    paint();
    const videos = [...bank.current.values()].filter(item => item instanceof HTMLVideoElement && item.seeking);
    videos.forEach(video => video.addEventListener("seeked", paint, { once: true }));
    return () => videos.forEach(video => video.removeEventListener("seeked", paint));
  }, [doc, bank, version, time, running]);

  const errors = result.issues.filter(issue => issue.severity === "error");
  if (errors.length) return <ul className="phase04-issues" role="status">{errors.map((item, index) => <li key={item.code + index} data-severity="error">{item.message}</li>)}</ul>;
  if (!doc.layers.length) return <p className="phase04-empty">Belum ada layer yang dapat dipratinjau. Tambahkan aset produksi atau teks layar.</p>;
  return <div className="phase04-animatic">
    <div className="phase04-frame phase04-production-canvas" style={{ aspectRatio: w + "/" + h }}>
      <canvas ref={canvas} width={Math.round(w * factor)} height={Math.round(h * factor)} aria-label="Komposisi hasil build sementara" />
    </div>
    <div className="phase04-preview-controls">
      <button type="button" className="studio-secondary" onClick={() => setPlayFrom(running ? null : time >= doc.duration ? 0 : time)}>{running ? "Jeda" : "Putar komposisi"}</button>
      <label htmlFor={rangeId} className="sr-only">Posisi komposisi</label>
      <input id={rangeId} type="range" min={0} max={doc.duration} step={0.01} value={Math.min(time, doc.duration)}
        onChange={ev => { setPlayFrom(null); setTime(Number(ev.target.value)); }} />
      <span>{clock(Math.min(time, doc.duration))} / {clock(doc.duration)}</span>
    </div>
    {pending && <p className="phase04-note" role="status">Memuat media komposisi…</p>}
    {unavailable.length > 0 && <p className="phase04-note" role="status">{unavailable.length} layer media tidak dapat dimuat.</p>}
    <p className="phase04-note">Build sementara memakai renderer Creative Editor, tanpa menyimpan atau menimpa layer proyek. Layer manual yang sudah tersimpan tetap dapat dilihat di Creative Editor.</p>
    {result.issues.some(issue => issue.code === "manual-override") && <p className="phase04-note">Adegan Manual Override dilewati pada pratinjau build ini.</p>}
  </div>;
}

function SceneProperties({ scene, change, disabled }: { scene: Scene; change: (changes: Partial<Scene>) => void; disabled?: boolean }) {
  const inputs: [string, keyof Pick<Scene, "characters" | "expression" | "environment" | "lighting" | "camera" | "animation" | "motion" | "effect" | "transition" | "text" | "notes">][] = [
    ["Karakter", "characters"], ["Ekspresi", "expression"], ["Lingkungan", "environment"], ["Pencahayaan", "lighting"],
    ["Arah kamera", "camera"], ["Animasi", "animation"], ["Motion graphics", "motion"], ["Efek", "effect"],
    ["Transisi", "transition"], ["Teks overlay", "text"], ["Catatan produksi", "notes"],
  ];
  return <fieldset className="studio-form phase04-properties-fields" disabled={disabled}>
    <label>Durasi (detik)<input type="number" min={blueprintLimits.minimumScene} step={0.1} value={Number.isFinite(scene.duration) ? scene.duration : ""}
      onChange={ev => change({ duration: ev.target.value === "" ? 0 : Number(ev.target.value) })} /></label>
    {inputs.map(([label, field]) => <Field key={field} label={label} value={scene[field]} rows={field === "notes" ? 3 : undefined} onChange={value => change({ [field]: value })} />)}
    <Field label="Arahan audio / musik" value={scene.audio ?? ""} rows={2} onChange={audio => change({ audio })} />
    <label className="phase04-check"><input type="checkbox" checked={scene.manualOverride} onChange={ev => change({ manualOverride: ev.target.checked })} /> Kunci adegan (Manual Override)</label>
    <p className="phase04-note">Arahan yang tidak didukung engine disimpan di blueprint, bukan dirender sebagai efek.</p>
  </fieldset>;
}

const sceneDrag = "application/x-prasara-scene";
const assetDrag = "application/x-prasara-asset";

export function Phase04Editor(props: Phase04EditorProps) {
  const { project, blueprint, assets, versions = [], saveState = "idle", notice, readOnly, building, onChange } = props;
  const [tab, setTab] = useState<typeof tabs[number]["id"]>("brief");
  const [sceneId, select] = useState<string>();
  const [assetId, setAssetId] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [previewAll, setPreviewAll] = useState(false);
  const [productionPreview, setProductionPreview] = useState(false);
  const [versionLabel, setVersionLabel] = useState("");
  const [splitAt, setSplitAt] = useState("");
  const [showIssues, setShowIssues] = useState(false);
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const properties = useRef<HTMLDetailsElement | null>(null);
  const activeBlueprint = useRef(blueprint);
  useEffect(() => { activeBlueprint.current = blueprint; }, [blueprint]);
  const selectScene = (id: string) => { select(id); setSplitAt(""); setMessage(""); };
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 851px)");
    const switchLayout = () => { if (properties.current) properties.current.open = desktop.matches; };
    switchLayout(); desktop.addEventListener("change", switchLayout);
    return () => desktop.removeEventListener("change", switchLayout);
  }, []);
  // When a user creates the first scene, its properties rail mounts anew.
  const bindProperties = useCallback((node: HTMLDetailsElement | null) => {
    if (node && node !== properties.current) node.open = window.matchMedia("(min-width: 851px)").matches;
    properties.current = node;
  }, []);
  const scene = blueprint.scenes.find(item => item.id === sceneId) ?? blueprint.scenes[0];
  const sceneIndex = scene ? blueprint.scenes.indexOf(scene) : -1;
  const mediaAssets = assets.filter(asset => assetKind(asset.mime_type));
  const shownAssets = mediaAssets.filter(asset => asset.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())).slice(0, 30);
  const assetIds = useMemo(() => new Set(assets.map(asset => asset.id)), [assets]);
  const issues = validateBlueprint(blueprint, { assetIds });
  const hasErrors = issues.some(issue => issue.severity === "error");
  const disabled = Boolean(readOnly || building);
  const canBuild = Boolean(!disabled && !hasErrors && blueprint.scenes.length);
  const emit = (next: Blueprint) => { if (!disabled) { activeBlueprint.current = next; onChange(next); } };
  const changeScene = (id: string, value: Partial<Scene>) => {
    const base = activeBlueprint.current;
    emit({ ...base, scenes: base.scenes.map(item => item.id === id ? { ...item, ...value } : item) });
  };
  const changeHere = (value: Partial<Scene>) => { if (scene) changeScene(scene.id, value); };
  const addScene = () => {
    const base = activeBlueprint.current;
    if (base.scenes.length >= blueprintLimits.scenes) return;
    const item = blankScene("Adegan " + String(base.scenes.length + 1).padStart(2, "0"));
    emit({ ...base, scenes: [...base.scenes, item] });
    selectScene(item.id);
    if (tab === "brief" || tab === "production") setTab("script");
  };
  const attach = (targetId: string, asset: Phase04Asset) => {
    const kind = assetKind(asset.mime_type);
    const target = activeBlueprint.current.scenes.find(item => item.id === targetId);
    if (!kind || !target || target.assets.some(item => item.id === asset.id)) return;
    if (target.assets.length >= blueprintLimits.assetsPerScene) { setMessage("Maksimal " + blueprintLimits.assetsPerScene + " aset per adegan."); return; }
    const role = kind === "audio" ? "audio" : "visual";
    changeScene(targetId, { assets: [...target.assets, { id: asset.id, kind, role, label: asset.name }] });
  };
  const upload = async (files: FileList | File[], targetId: string) => {
    if (disabled || uploading) return;
    setUploadError("");
    setUploading(true);
    const failures: string[] = [];
    try {
      for (const file of Array.from(files)) {
        if (!assetKind(file.type)) { failures.push(file.name + ": hanya gambar, video, dan audio."); continue; }
        try { attach(targetId, await props.onUpload(file)); }
        catch (error) { failures.push(file.name + ": " + (error instanceof Error ? error.message : "Unggah gagal.")); }
      }
    } finally { setUploading(false); setUploadError(failures.join(" ")); }
  };
  const dropMedia = (ev: DragEvent<HTMLElement>) => {
    ev.preventDefault();
    if (!scene || disabled) return;
    const itemId = ev.dataTransfer.getData(assetDrag);
    const item = mediaAssets.find(asset => asset.id === itemId);
    if (item) attach(scene.id, item);
    else if (ev.dataTransfer.files.length) void upload(ev.dataTransfer.files, scene.id);
  };
  const reorder = (id: string, to: number) => { if (!disabled && id && to >= 0) emit(moveScene(activeBlueprint.current, id, to)); };
  const sceneButton = (item: Scene, index: number, timeline = false) => <button key={item.id} type="button"
    className={timeline ? "studio-secondary phase04-tile" : "studio-secondary phase04-scene-button"}
    draggable={!disabled} onDragStart={event => { event.dataTransfer.setData(sceneDrag, item.id); event.dataTransfer.effectAllowed = "move"; }}
    onDragOver={event => { if (!disabled && event.dataTransfer.types.includes(sceneDrag)) event.preventDefault(); }}
    onDrop={event => { if (!disabled && event.dataTransfer.types.includes(sceneDrag)) { event.preventDefault(); reorder(event.dataTransfer.getData(sceneDrag), index); } }}
    aria-pressed={scene?.id === item.id} onClick={() => selectScene(item.id)}>
    <span className="project-tile"><Film size={15} /></span><span><strong>{item.title || "Adegan " + (index + 1)}</strong><small>{seconds(item.duration)}{item.manualOverride ? " · Dikunci" : ""}</small></span>
  </button>;
  const onSplit = () => {
    if (!scene) return;
    const amount = Number(splitAt);
    if (amount <= 0 || amount >= scene.duration) { setMessage("Posisi potong harus di antara awal dan akhir adegan."); return; }
    const current = activeBlueprint.current;
    const next = splitScene(current, scene.id, amount);
    if (next.scenes.length === current.scenes.length) { setMessage("Adegan tidak dapat dipotong di posisi ini."); return; }
    emit(next); setSplitAt(""); setMessage("Adegan dipotong menjadi dua.");
  };
  const removeScene = () => {
    if (!scene || !window.confirm("Hapus adegan ini dari blueprint?")) return;
    const base = activeBlueprint.current;
    emit({ ...base, scenes: base.scenes.filter(item => item.id !== scene.id) });
  };
  const copyScene = () => {
    if (!scene) return;
    const base = activeBlueprint.current;
    const next = duplicateScene(base, scene.id);
    emit(next);
    const inserted = next.scenes.find(item => !base.scenes.some(existing => existing.id === item.id));
    if (inserted) selectScene(inserted.id);
  };
  const assign = () => {
    const base = activeBlueprint.current;
    const next = autoAssignAssets(base, mediaAssets, scene?.id);
    const before = base.scenes.reduce((sum, item) => sum + item.assets.length, 0);
    const after = next.scenes.reduce((sum, item) => sum + item.assets.length, 0);
    if (after > before) { emit(next); setMessage((after - before) + " aset ditautkan."); }
    else setMessage("Tidak ada aset cocok yang bisa ditambahkan. Ubah arahan adegan atau pilih aset secara manual.");
  };
  const downloadBlueprint = () => {
    const data = new Blob([JSON.stringify(blueprint, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(data);
    const link = document.createElement("a");
    link.href = url; link.download = "blueprint-" + project.id + ".json"; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const saving = saveState === "saving";
  const saveLabel = readOnly ? "Akses baca" : saveState === "saved" ? "Tersimpan" : saving ? "Menyimpan…" : saveState === "error" ? "Gagal menyimpan" : "Draf";
  const totalTime = blueprint.scenes.reduce((sum, item) => sum + (item.duration || 0), 0);
  return <article className="phase04-editor" aria-label="Script & Storyboard Studio">
    <header className="phase04-editor-top">
      <div className="phase04-project-bar">
        <button type="button" className="icon-button" onClick={props.onBack} aria-label="Kembali ke pra-produksi"><ArrowLeft size={18} /></button>
        <div className="phase04-project-title"><h1>{project.name}</h1><span className={"status-pill " + project.status}>{labelStatus(project.status)}</span></div>
        <span className="phase04-save-state" role="status">{saveState === "saved" && <Check size={14} />}{saveLabel}</span>
        <div className="phase04-actions">
          {!readOnly && <>
            <button type="button" className="icon-button" aria-label="Urungkan" disabled={!props.canUndo || building} onClick={props.onUndo}><Undo2 size={17} /></button>
            <button type="button" className="icon-button" aria-label="Ulangi" disabled={!props.canRedo || building} onClick={props.onRedo}><Redo2 size={17} /></button>
            <button type="button" className="studio-button" disabled={saving || building} onClick={props.onSave}><Save size={16} /> Simpan</button>
          </>}
          <button type="button" className="studio-secondary" onClick={() => { setTab("storyboard"); setPreviewAll(true); }}>Preview</button>
        </div>
      </div>
      <nav className="phase04-tabs" aria-label="Tahap pra-produksi">
        {tabs.map(({ id, name, Icon }) => <button type="button" key={id} aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}><Icon size={16} /><span>{name}</span></button>)}
      </nav>
    </header>
    {notice && <p className="editor-notice" role="status">{notice}</p>}
    <div className="phase04-editor-grid">
      <Card title={tab === "script" ? "Struktur Naskah" : "Daftar Adegan"} className="phase04-scene-rail"
        action={<span className="phase04-note">{blueprint.scenes.length} adegan</span>}>
        <div className="phase04-scene-list">{blueprint.scenes.map((item, idx) => sceneButton(item, idx))}</div>
        {!blueprint.scenes.length && <p className="phase04-note">Belum ada adegan.</p>}
        {!readOnly && <button type="button" className="studio-secondary" disabled={disabled || blueprint.scenes.length >= blueprintLimits.scenes} onClick={addScene}><Plus size={15} /> Tambah Adegan</button>}
        {!!scene && <details className="phase04-asset-library">
          <summary>Asset Library</summary>
          <label className="studio-field">Cari aset <input value={query} placeholder="Nama gambar, video, audio…" onChange={e => setQuery(e.target.value)} /></label>
          <p className="phase04-note">Pilih atau seret aset ke Storyboard.</p>
          <ul>{shownAssets.map(asset => {
            const Icon = assetIcon(assetKind(asset.mime_type) ?? "");
            return <li key={asset.id}><button type="button" className="studio-secondary" draggable={!disabled}
              disabled={disabled || scene.assets.some(item => item.id === asset.id)} onClick={() => attach(scene.id, asset)}
              onDragStart={event => { event.dataTransfer.setData(assetDrag, asset.id); event.dataTransfer.effectAllowed = "copy"; }}>
              <Icon size={14} /><span>{asset.name}</span>
            </button></li>;
          })}</ul>
          {!shownAssets.length && <p className="phase04-note">Tidak ada media yang cocok.</p>}
        </details>}
      </Card>

      <div className="phase04-center">
        {tab === "brief" && <Card title="Creative Brief">
          <p className="phase04-note">Tentukan tujuan dan pesan proyek agar naskah dan aset mengikuti arahan yang sama.</p>
          <fieldset className="studio-form phase04-fields" disabled={disabled}>
            {([
              ["Judul brief", "title"], ["Tujuan produksi", "objective"], ["Target audiens", "audience"],
              ["Pesan utama", "message"], ["Nada / gaya", "tone"], ["Catatan brief", "notes"],
            ] as const).map(([label, name]) => <Field key={name} label={label} value={blueprint.brief[name]}
              rows={name === "notes" || name === "message" ? 4 : undefined} wide={name === "notes" || name === "message"}
              onChange={value => emit({ ...blueprint, brief: { ...blueprint.brief, [name]: value } })} />)}
          </fieldset>
        </Card>}

        {tab === "script" && (scene ? <Card title="Script Editor" action={<span className="phase04-note">Adegan {sceneIndex + 1} / {blueprint.scenes.length}</span>}>
          <fieldset className="studio-form" disabled={disabled}>
            <Field label="Judul adegan" value={scene.title} onChange={title => changeHere({ title })} />
            <Field label="Naskah" value={scene.script} rows={7} placeholder="Tulis alur atau dialog adegan…" onChange={script => changeHere({ script })} />
            <Field label="Visual" value={scene.visual} rows={2} onChange={visual => changeHere({ visual })} />
            <Field label="Narasi / Voice-over" value={scene.voiceover} rows={3} onChange={voiceover => changeHere({ voiceover })} />
            <Field label="Aksi" value={scene.action} rows={3} onChange={action => changeHere({ action })} />
          </fieldset>
          <p className="phase04-note">{scene.script.trim() ? scene.script.trim().split(/\s+/).length : 0} kata · {seconds(scene.duration)}</p>
        </Card> : <Card title="Script Editor"><p className="phase04-empty">Tambahkan adegan untuk mulai menulis naskah.</p></Card>)}

        {tab === "scenes" && <Card title="Scene Breakdown & Shot List" action={<span className="phase04-note">{seconds(totalTime)} total</span>}>
          {scene ? <>
            <div className="phase04-button-row">
              <button type="button" className="studio-secondary" disabled={disabled || sceneIndex <= 0} onClick={() => reorder(scene.id, sceneIndex - 1)}><ArrowUp size={15} /> Naikkan</button>
              <button type="button" className="studio-secondary" disabled={disabled || sceneIndex >= blueprint.scenes.length - 1} onClick={() => reorder(scene.id, sceneIndex + 1)}><ArrowDown size={15} /> Turunkan</button>
              <button type="button" className="studio-secondary" disabled={disabled || blueprint.scenes.length >= blueprintLimits.scenes} onClick={copyScene}><Copy size={15} /> Duplikasi</button>
              <button type="button" className="studio-secondary" disabled={disabled} onClick={removeScene}><Trash2 size={15} /> Hapus</button>
            </div>
            <fieldset className="studio-form phase04-fields phase04-breakdown" disabled={disabled}>
              <Field label="Visual" value={scene.visual} rows={3} onChange={visual => changeHere({ visual })} />
              <Field label="Aksi" value={scene.action} rows={3} onChange={action => changeHere({ action })} />
              <label>Potong pada (detik)<input type="number" min={0.1} max={Math.max(0.1, scene.duration - 0.1)} step={0.1} value={splitAt} onChange={ev => setSplitAt(ev.target.value)} /></label>
              <button type="button" className="studio-secondary" onClick={onSplit} disabled={!splitAt || blueprint.scenes.length >= blueprintLimits.scenes}><Scissors size={15} /> Potong Adegan</button>
            </fieldset>
            <div className="dash-heading phase04-divider"><h2>Shot List</h2><button type="button" className="studio-secondary" disabled={disabled || scene.shots.length >= blueprintLimits.shotsPerScene} onClick={() => changeHere({ shots: [...scene.shots, blankShot("Shot " + (scene.shots.length + 1))] })}><Plus size={15} /> Tambah shot</button></div>
            {!scene.shots.length && <p className="phase04-empty">Belum ada shot untuk adegan ini.</p>}
            {scene.shots.map((shot, index) => {
              const patch = (value: Partial<typeof shot>) => changeHere({ shots: scene.shots.map(item => item.id === shot.id ? { ...item, ...value } : item) });
              return <fieldset className="studio-form phase04-fields phase04-shot" key={shot.id} disabled={disabled}>
                <legend>Shot {index + 1}</legend>
                <Field label="Judul shot" value={shot.title} onChange={title => patch({ title })} />
                <Field label="Jenis shot / framing" value={shot.framing} onChange={framing => patch({ framing })} />
                <Field label="Gerakan kamera" value={shot.camera} onChange={camera => patch({ camera })} />
                <label>Durasi shot (detik)<input type="number" min={0} step={0.1} value={Number.isFinite(shot.duration) ? shot.duration : ""} onChange={event => patch({ duration: Number(event.target.value) })} /></label>
                <Field label="Catatan shot" value={shot.notes} rows={2} wide onChange={notes => patch({ notes })} />
                <button type="button" className="studio-secondary" onClick={() => changeHere({ shots: scene.shots.filter(item => item.id !== shot.id) })}><Trash2 size={15} /> Hapus shot</button>
              </fieldset>;
            })}
          </> : <p className="phase04-empty">Tambahkan adegan sebelum menyusun shot list.</p>}
        </Card>}

        {tab === "storyboard" && <Card title="Storyboard Editor" action={scene && <span className="phase04-note">{scene.assets.length} aset · {seconds(scene.duration)}</span>}>
          {scene && <>
            <div className="phase04-drop" onDragOver={ev => { if (!disabled && (ev.dataTransfer.types.includes(assetDrag) || ev.dataTransfer.types.includes("Files"))) ev.preventDefault(); }}
              onDrop={dropMedia}>
              {!readOnly && <fieldset className="studio-form phase04-fields" disabled={disabled}>
                <label>Aset workspace<select value={assetId} onChange={ev => setAssetId(ev.target.value)}>
                  <option value="">Pilih gambar, video, atau audio</option>
                  {mediaAssets.map(asset => <option key={asset.id} value={asset.id} disabled={scene.assets.some(item => item.id === asset.id)}>{asset.name}</option>)}
                </select></label>
                <button type="button" className="studio-secondary" disabled={!assetId} onClick={() => {
                  const asset = mediaAssets.find(item => item.id === assetId);
                  if (asset) { attach(scene.id, asset); setAssetId(""); }
                }}><Plus size={15} /> Pakai aset</button>
                <label className="studio-secondary phase04-upload"><Upload size={15} /> {uploading ? "Mengunggah…" : "Unggah gambar, video, audio"}
                  <input type="file" className="sr-only" accept="image/*,video/*,audio/*" multiple disabled={uploading || disabled}
                    onChange={ev => { if (ev.target.files?.length) void upload(Array.from(ev.target.files), scene.id); ev.target.value = ""; }} />
                </label>
              </fieldset>}
              <p className="phase04-note">Seret foto, video, audio, atau aset dari daftar ke area ini.</p>
            </div>
            {uploadError && <p className="studio-alert" role="alert">{uploadError}</p>}
            {!!scene.assets.length && <ul className="phase04-board">
              {scene.assets.map((item, index) => {
                const role = (role: Scene["assets"][number]["role"]) => changeHere({ assets: scene.assets.map(asset => asset.id === item.id ? { ...asset, role } : asset) });
                const moveAsset = (direction: number) => {
                  const at = index + direction;
                  if (at < 0 || at >= scene.assets.length) return;
                  const items = scene.assets.slice();
                  [items[index], items[at]] = [items[at], items[index]];
                  changeHere({ assets: items });
                };
                return <li key={item.id} className="studio-card phase04-board-item">
                  <div className="phase04-board-image"><AssetPreview item={item} resolve={props.onResolveAsset} /></div>
                  <strong title={item.label}>{index + 1}. {item.label}</strong>
                  <label className="studio-field">Peran aset<select value={item.role} disabled={disabled} onChange={ev => role(ev.target.value as Scene["assets"][number]["role"])}>
                    {(Object.entries(roleNames) as [Scene["assets"][number]["role"], string][]).filter(([value]) => item.kind === "audio" ? value === "audio" || value === "reference" : value !== "audio")
                      .map(([value, title]) => <option key={value} value={value}>{title}</option>)}
                  </select></label>
                  {!readOnly && <div className="phase04-button-row">
                    <button type="button" className="icon-button" aria-label={"Majukan " + item.label} disabled={disabled || index === 0} onClick={() => moveAsset(-1)}><ArrowLeft size={15} /></button>
                    <button type="button" className="icon-button" aria-label={"Mundurkan " + item.label} disabled={disabled || index === scene.assets.length - 1} onClick={() => moveAsset(1)}><ArrowRight size={15} /></button>
                    <button type="button" className="icon-button" aria-label={"Lepas " + item.label} disabled={disabled} onClick={() => changeHere({ assets: scene.assets.filter(asset => asset.id !== item.id) })}><Trash2 size={15} /></button>
                  </div>}
                </li>;
              })}
            </ul>}
          </>}
          <div className="dash-heading phase04-divider"><h2>Animatic Preview</h2>
            <div className="phase04-button-row">
              <button type="button" className="studio-secondary" aria-pressed={!previewAll} onClick={() => setPreviewAll(false)}>Adegan ini</button>
              <button type="button" className="studio-secondary" aria-pressed={previewAll} onClick={() => setPreviewAll(true)}>Semua adegan</button>
            </div>
          </div>
          <Animatic key={(previewAll ? "all" : scene?.id) ?? "empty"} blueprint={blueprint} selectedId={scene?.id} resolve={props.onResolveAsset} all={previewAll} />
        </Card>}

        {tab === "production" && <>
          <Card title="Production Builder" action={<span className="status-pill">Tanpa AI</span>}>
            <ModePicker value={blueprint.mode} disabled={disabled} change={mode => emit({ ...blueprint, mode })} />
            <div className="phase04-button-row phase04-builder">
              <label className="studio-field">Preset<select value={blueprint.preset} disabled={disabled} onChange={ev => emit({ ...blueprint, preset: ev.target.value as Blueprint["preset"] })}>
                <option value="clean">Bersih</option><option value="story">Cerita</option><option value="dynamic">Dinamis</option>
              </select></label>
              <button type="button" className="studio-secondary" disabled={disabled || !scene || scene.manualOverride || blueprint.mode === "manual"} onClick={assign}>Auto Assign Assets</button>
              <button type="button" className="studio-secondary" disabled={!canBuild || !scene || scene.manualOverride} onClick={() => props.onBuild(scene?.id, "build")}>Build Scene</button>
              <button type="button" className="studio-secondary" disabled={!canBuild || !scene || scene.manualOverride} onClick={() => props.onBuild(scene?.id, "rebuild")}>Rebuild Scene</button>
              <button type="button" className="studio-button" disabled={!canBuild} onClick={() => props.onBuild()}>{building ? "Menyusun…" : "Build All Scenes"}</button>
            </div>
            <p className="phase04-note">Aset dipilih dari Asset Library. Tidak ada gambar, suara, atau video yang dibuat oleh AI. Adegan yang dikunci tidak dibangun ulang.</p>
            <div className="phase04-divider phase04-button-row">
              <button type="button" className="studio-secondary" aria-expanded={productionPreview} onClick={() => setProductionPreview(!productionPreview)}>Production Preview</button>
              <button type="button" className="studio-secondary" disabled={building} onClick={props.onOpenCreativeEditor}>Buka Creative Editor <ArrowRight size={15} /></button>
            </div>
          </Card>
          {productionPreview && <Card title="Production Preview"><CompositionPreview blueprint={blueprint} assets={assets} base={props.editorBase} /></Card>}
          <Card title="Production Blueprint" action={<button type="button" className="studio-secondary" onClick={downloadBlueprint}>Unduh JSON</button>}>
            <p className="phase04-note">{blueprint.scenes.length} adegan · {blueprint.scenes.reduce((sum, item) => sum + item.shots.length, 0)} shot · {seconds(totalTime)}</p>
            {blueprint.scenes.length > 0 && <ol className="phase04-blueprint-list">{blueprint.scenes.map(item => <li key={item.id}>
              <button type="button" className="dash-link" onClick={() => { selectScene(item.id); setTab("scenes"); }}>{item.title || "Adegan tanpa judul"}</button>
              <div>{seconds(item.duration)} · {item.assets.length} aset · {item.shots.length} shot{item.manualOverride ? " · Dikunci" : ""}</div>
            </li>)}</ol>}
            <button type="button" className="studio-secondary" aria-expanded={showIssues} onClick={() => setShowIssues(!showIssues)}><ListChecks size={16} /> Validasi Blueprint {hasErrors ? "· Perlu dilengkapi" : "· Tidak ada error"}</button>
            {showIssues && <ul className="phase04-issues">{issues.length ? issues.map((issue, index) => <li key={issue.code + index} data-severity={issue.severity}>{issue.severity === "error" ? "Perlu diperbaiki" : "Catatan"}: {issue.message}</li>) : <li>Tidak ada masalah yang terdeteksi.</li>}</ul>}
            <p className="phase04-note"><strong>Belum tersedia:</strong> pembuatan karakter/lingkungan 3D, suara narasi sintetis, dan render arahan yang belum didukung editor. Arahan tetap tersimpan di blueprint.</p>
          </Card>
          <Card title="Riwayat Versi">
            {!readOnly && <form className="studio-form phase04-fields" onSubmit={ev => { ev.preventDefault(); const label = versionLabel.trim(); if (label) { props.onVersionSave(label); setVersionLabel(""); } }}>
              <Field label="Nama versi" value={versionLabel} onChange={setVersionLabel} />
              <button type="submit" className="studio-secondary" disabled={disabled || saving || !versionLabel.trim()}><Save size={15} /> Simpan Versi</button>
            </form>}
            {versions.length ? <ul className="phase04-versions">{versions.map(item => <li key={item.id}><span><strong>{item.label}</strong><small>{dateLabel(item.createdAt)}</small></span>
              {!readOnly && <button type="button" className="studio-secondary" disabled={disabled || saving} onClick={() => {
                if (window.confirm("Pulihkan versi ini ke blueprint aktif? Komposisi di Creative Editor tidak ikut diubah.")) props.onVersionRestore(item.id);
              }}>Pulihkan</button>}
            </li>)}</ul> : <p className="phase04-note">Belum ada versi yang disimpan.</p>}
          </Card>
        </>}
        {message && <p className="editor-notice" role="status">{message}</p>}
      </div>

      <aside className="phase04-properties">
        {scene ? <details className="studio-card" ref={bindProperties}>
          <summary>{tab === "storyboard" ? "Instruksi Produksi" : "Properti Adegan"}</summary>
          <SceneProperties scene={scene} change={changeHere} disabled={disabled} />
        </details> : <Card title="Properti Adegan"><p className="phase04-note">Pilih adegan untuk membuka properti.</p></Card>}
      </aside>

      <Card title="Timeline Adegan" className="phase04-timeline"
        action={<span className="phase04-note">{blueprint.scenes.length} adegan · {seconds(totalTime)}</span>}>
        {blueprint.scenes.length ? <div className="phase04-timeline-track" aria-label="Urutan adegan">{blueprint.scenes.map((item, index) => sceneButton(item, index, true))}</div>
          : <p className="phase04-note">Timeline muncul setelah adegan ditambahkan.</p>}
      </Card>
    </div>
  </article>;
}
