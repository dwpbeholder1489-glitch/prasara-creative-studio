"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { ArrowLeft, Check, Download, Expand, PanelLeft, PanelRight, Pause, Play, Redo2, SkipBack, SkipForward, Undo2, Volume2, VolumeX } from "lucide-react";
import { canEdit, projectStatus, type Asset, type Project, type Workspace } from "../model";
import { studioClient } from "../supabase";
import { projectFields } from "../_components/dashboard";
import { activeLayer, clamp, makeLayer, minimumClip, ratios, readDocument, sourceTime, splitLayer, timecode, visualAt, type Document, type Layer, type LayerKind, type Ratio } from "./document";
import { drawFrame, syncMedia } from "./render";
import { useMedia } from "./use-media";
import { Properties, type PropertyTab } from "./panels";
import { Timeline, type LayerPreview } from "./timeline";
import { BottomTools, Tools, type Tool } from "./tools";
import { MediaImport, isVisualMedia } from "./media-import";
import { ExportMenu } from "./export-menu";
import { exportImage, exportVideo, videoFormat, type ExportOptions } from "./export";

type LoadedProject = { project: Project; assets: Asset[] };
type History = { past: Document[]; current: Document; future: Document[] };

export function Editor({ id, workspace, userId, back, setDirty }: {
  id: string; workspace: Workspace; userId: string; back: () => void; setDirty: (dirty: boolean) => void;
}) {
  const [loaded, setLoaded] = useState<LoadedProject>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const db = studioClient();
    async function load() {
      const project = await db.from("projects").select(projectFields).eq("id", id).eq("workspace_id", workspace.id)
        .abortSignal(controller.signal).maybeSingle<Project>();
      if (controller.signal.aborted) return;
      if (project.error || !project.data) { setError(true); return; }
      const assets: Asset[] = [];
      for (let start = 0; ; start += 500) {
        const files = await db.from("assets").select("id,name,object_path,mime_type,size_bytes").eq("workspace_id", workspace.id)
          .order("created_at", { ascending: false }).order("id").range(start, start + 499)
          .abortSignal(controller.signal).returns<Asset[]>();
        if (controller.signal.aborted) return;
        if (files.error) { setError(true); return; }
        assets.push(...files.data);
        if (files.data.length < 500) break;
      }
      setLoaded({ project: project.data, assets });
    }
    void load();
    return () => controller.abort();
  }, [id, workspace.id]);
  if (error) return <div className="editor-empty"><button className="studio-secondary" onClick={back}><ArrowLeft size={16} /> Kembali</button><p role="alert">Proyek atau aset tidak dapat dimuat.</p></div>;
  if (!loaded) return <div className="editor-empty"><p role="status">Memuat editor…</p></div>;
  return <EditorSurface {...loaded} workspace={workspace} userId={userId} back={back} setDirty={setDirty} />;
}

function storedDraft(key: string, version: string): Document | undefined {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return;
    const draft = JSON.parse(raw);
    if (draft.version === version) return readDocument(draft.doc);
  } catch {}
}

function EditorSurface({ project, assets: initialAssets, workspace, userId, back, setDirty }: LoadedProject & {
  workspace: Workspace; userId: string; back: () => void; setDirty: (dirty: boolean) => void;
}) {
  const writable = canEdit(workspace.role);
  const [assets, setAssets] = useState(initialAssets);
  const draftKey = `studio-editor:${userId}:${workspace.id}:${project.id}`;
  const [saved, setSaved] = useState(() => ({ doc: readDocument(project.editor_state), version: project.updated_at }));
  const [history, setHistory] = useState<History>(() => ({
    past: [], current: (writable ? storedDraft(draftKey, project.updated_at) : undefined) ?? saved.doc, future: [],
  }));
  const doc = history.current;
  const dirty = JSON.stringify(saved.doc) !== JSON.stringify(doc);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [selected, setSelected] = useState<string>();
  const [panel, setPanel] = useState<"tools" | "properties" | null>(null);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [tool, setTool] = useState<Tool>("Media");
  const [assetTool, setAssetTool] = useState<Tool>("Media");
  const [propertyTab, setPropertyTab] = useState<PropertyTab>("Properti");
  const [importing, setImporting] = useState(false);
  const [canvasZoom, setCanvasZoom] = useState(1);
  const [stageHeight, setStageHeight] = useState(0);
  const [timelineDraft, setTimelineDraft] = useState<LayerPreview>();
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [preview, setPreview] = useState(false);
  const [exportMenu, setExportMenu] = useState(false);
  const [exportOptions, setExportOptions] = useState<ExportOptions>(() => ({
    resolution: 720, fps: 30, format: videoFormat("webm") ? "webm" : "mp4", quality: "high",
  }));
  const [progress, setProgress] = useState<number>();
  const [outputStatus, setOutputStatus] = useState("");
  const [dragPreview, setDragPreview] = useState<{ id: string; x: number; y: number }>();
  const inFlight = useRef(false);
  const exportController = useRef<AbortController | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ layer: Layer; x: number; y: number } | null>(null);
  const clockTime = useRef(0);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);
  const { bank, version, unavailable, pending, previews } = useMedia(doc.layers, assets);
  const layer = doc.layers.find(item => item.id === selected);
  const inUse = new Set(doc.layers.flatMap(item => item.asset ? [item.asset] : []));
  const linked = new Set([...doc.assetIds, ...inUse]);
  const projectAssets = assets.filter(asset => linked.has(asset.id));
  const exporting = progress !== undefined;
  const blockedMedia = unavailable.some(item => !item.hidden);

  useEffect(() => { setDirty(dirty || saving || exporting || importing); }, [dirty, saving, exporting, importing, setDirty]);
  useEffect(() => () => { setDirty(false); exportController.current?.abort(); }, [setDirty]);

  useEffect(() => {
    if (!writable) return;
    try {
      if (dirty) sessionStorage.setItem(draftKey, JSON.stringify({ version: saved.version, doc }));
      else sessionStorage.removeItem(draftKey);
    } catch {}
    if (!dirty || saving || saveError) return;
    const timer = setTimeout(async () => {
      if (inFlight.current) return;
      inFlight.current = true;
      setSaving(true);
      const { data, error } = await studioClient().from("projects").update({ editor_state: doc })
        .eq("id", project.id).eq("workspace_id", workspace.id).eq("updated_at", saved.version)
        .select("updated_at").maybeSingle();
      if (error) setSaveError("Autosave gagal. Coba lagi.");
      else if (!data) setSaveError("Versi proyek berubah atau akses dicabut. Salin cadangan proyek sebelum memuat ulang.");
      else {
        setSaved({ doc, version: data.updated_at });
        // A completed request may outlive this view after browser Back.
        try {
          const local = storedDraft(draftKey, saved.version);
          if (local && JSON.stringify(local) === JSON.stringify(doc)) sessionStorage.removeItem(draftKey);
        } catch {}
      }
      inFlight.current = false;
      setSaving(false);
    }, 620);
    return () => clearTimeout(timer);
  }, [dirty, doc, draftKey, project.id, saveError, saved.version, saving, workspace.id, writable]);

  useEffect(() => {
    if (!playing) return;
    const from = clockTime.current >= doc.duration ? 0 : clockTime.current;
    const start = performance.now();
    let frame = 0;
    function tick(now: number) {
      const next = Math.min(doc.duration, from + (now - start) / 1000);
      clockTime.current = next;
      setTime(next);
      if (next >= doc.duration) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, doc.duration]);

  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    const moment = Math.min(time, Math.max(0, doc.duration - 0.001));
    const activeDoc = timelineDraft ? {
      ...doc, layers: doc.layers.map(item => item.id === timelineDraft.id ? { ...item, ...timelineDraft.patch } : item),
    } : doc;
    syncMedia(activeDoc, moment, bank.current, playing, muted);
    for (const element of bank.current.values()) if (element instanceof HTMLMediaElement) element.muted = muted;
    const frameDoc = dragPreview ? { ...activeDoc, layers: activeDoc.layers.map(item => item.id === dragPreview.id ? { ...item, ...dragPreview } : item) } : activeDoc;
    const paint = () => drawFrame(target, frameDoc, moment, bank.current, preview || playing ? undefined : selected);
    paint();
    const videos = [...bank.current.values()].filter(element => element instanceof HTMLVideoElement && element.seeking);
    videos.forEach(video => video.addEventListener("seeked", paint, { once: true }));
    return () => videos.forEach(video => video.removeEventListener("seeked", paint));
  }, [doc, dragPreview, timelineDraft, time, bank, version, playing, muted, selected, preview]);

  function commit(edit: (current: Document) => Document) {
    if (!writable || exporting) return;
    setHistory(state => {
      const current = edit(state.current);
      return JSON.stringify(current) === JSON.stringify(state.current) ? state : {
        past: [...state.past.slice(-39), state.current], current, future: [],
      };
    });
  }

  function stepHistory(redo: boolean) {
    if (!writable || exporting) return;
    setHistory(state => {
      const next = redo ? state.future[0] : state.past.at(-1);
      if (!next) return state;
      return redo
        ? { past: [...state.past, state.current], current: next, future: state.future.slice(1) }
        : { past: state.past.slice(0, -1), current: next, future: [state.current, ...state.future] };
    });
  }

  function seek(at: number) {
    setPlaying(false);
    const value = clamp(at, 0, doc.duration);
    clockTime.current = value;
    setTime(value);
  }

  function chooseTool(next: Tool) {
    setTool(next);
    if (next === "Efek" || next === "Animasi" || next === "Transisi") {
      setPropertyTab(next);
      setRightOpen(true);
      setPanel("properties");
    } else {
      setAssetTool(next);
      setLeftOpen(true);
      setPanel("tools");
    }
  }

  function togglePanel(which: "tools" | "properties") {
    if (window.matchMedia("(min-width: 981px)").matches) {
      if (which === "tools") setLeftOpen(!leftOpen);
      else setRightOpen(!rightOpen);
    } else setPanel(panel === which ? null : which);
  }

  function linkAssets(files: Asset[]) {
    setAssets(current => [...files.filter(asset => !current.some(existing => existing.id === asset.id)), ...current]);
    commit(current => {
      const ids = [...new Set([...current.assetIds, ...files.map(asset => asset.id)])];
      return { ...current, assetIds: ids.slice(0, 200) };
    });
  }

  function kindOf(asset: Asset): LayerKind | undefined {
    return asset.mime_type.startsWith("audio/") ? "audio" : asset.mime_type.startsWith("video/") ? "video" :
      asset.mime_type.startsWith("image/") ? "image" : undefined;
  }

  function add(kind: LayerKind, asset?: Asset, options: Partial<Layer> = {}, at = time) {
    if (doc.layers.length >= 60) { setOutputStatus("Maksimal 60 layer per proyek."); return; }
    const start = clamp(at, 0, doc.duration - minimumClip);
    const mediaDuration = asset ? previews.get(asset.id)?.duration : undefined;
    const end = mediaDuration ? clamp(start + mediaDuration, start + minimumClip, doc.duration) : doc.duration;
    const newLayer = makeLayer(kind, doc.duration, { start, end, ...(asset ? { name: asset.name, asset: asset.id, w: 1, h: 1 } : {}), ...options });
    commit(current => ({ ...current, layers: [newLayer, ...current.layers] }));
    setSelected(newLayer.id);
    setPanel(null);
  }

  function dropAsset(id: string, at: number) {
    if (!writable || exporting) return;
    const asset = projectAssets.find(item => item.id === id);
    const kind = asset && kindOf(asset);
    if (asset && kind) { add(kind, asset, {}, at); seek(at); }
  }

  function editLayer(id: string, patch: Partial<Layer>) {
    commit(current => ({ ...current, layers: current.layers.map(item => item.id === id && !item.locked ? { ...item, ...patch } : item) }));
  }

  function moveLayer(item: Layer, toId: string) {
    if (item.locked) return;
    commit(current => {
      const from = current.layers.findIndex(row => row.id === item.id);
      const to = current.layers.findIndex(row => row.id === toId);
      if (from < 0 || to < 0 || from === to) return current;
      const next = [...current.layers];
      next.splice(to, 0, next.splice(from, 1)[0]);
      return { ...current, layers: next };
    });
  }

  function duplicate() {
    if (!layer || layer.locked || doc.layers.length >= 60) return;
    const shift = Math.min(doc.duration - layer.end, 0.3);
    const copy: Layer = { ...layer, id: crypto.randomUUID(), name: `${layer.name} salinan`.slice(0, 180), start: layer.start + shift, end: layer.end + shift };
    commit(current => ({ ...current, layers: current.layers.flatMap(item => item.id === layer.id ? [copy, item] : [item]) }));
    setSelected(copy.id);
  }

  function update(patch: Partial<Layer>) {
    if (!layer || layer.locked) return;
    commit(current => ({ ...current, layers: current.layers.map(item => item.id === selected ? { ...item, ...patch } : item) }));
  }

  function reorder(delta: number) {
    if (!layer || layer.locked) return;
    commit(current => {
      const from = current.layers.findIndex(item => item.id === selected);
      const to = clamp(from + delta, 0, current.layers.length - 1);
      const next = [...current.layers];
      next.splice(to, 0, next.splice(from, 1)[0]);
      return { ...current, layers: next };
    });
  }

  function startDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (event.pointerType === "touch") {
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      event.currentTarget.setPointerCapture(event.pointerId);
      if (touches.current.size > 1) {
        const [a, b] = [...touches.current.values()];
        pinch.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), zoom: canvasZoom };
        drag.current = null;
        setDragPreview(undefined);
        return;
      }
    }
    if (playing || preview || exporting) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const item = doc.layers.find(item => {
      if (item.kind === "audio" || !activeLayer(item, time)) return false;
      const transformed = visualAt(item, time);
      const angle = -transformed.rotation * Math.PI / 180;
      const dx = (x - transformed.x) * rect.width;
      const dy = (y - transformed.y) * rect.height;
      return Math.abs(dx * Math.cos(angle) - dy * Math.sin(angle)) <= transformed.w * rect.width / 2 &&
        Math.abs(dx * Math.sin(angle) + dy * Math.cos(angle)) <= transformed.h * rect.height / 2;
    });
    setSelected(item?.id);
    if (!item || !writable || item.locked || item.keyframes.length) return;
    drag.current = { layer: item, x: x - item.x, y: y - item.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (touches.current.has(event.pointerId)) {
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pinch.current && touches.current.size > 1) {
        const [a, b] = [...touches.current.values()];
        if (pinch.current.distance > 0) setCanvasZoom(clamp(pinch.current.zoom * Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.distance, 0.5, 2.5));
        return;
      }
    }
    if (!drag.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const { layer, x, y } = drag.current;
    setDragPreview({ id: layer.id, x: clamp((event.clientX - rect.left) / rect.width - x, 0, 1), y: clamp((event.clientY - rect.top) / rect.height - y, 0, 1) });
  }

  function endDrag(event: PointerEvent<HTMLCanvasElement>, cancel = false) {
    touches.current.delete(event.pointerId);
    if (pinch.current && touches.current.size < 2) pinch.current = null;
    if (!cancel && dragPreview) commit(current => ({
      ...current, layers: current.layers.map(item => item.id === dragPreview.id ? { ...item, x: dragPreview.x, y: dragPreview.y } : item),
    }));
    drag.current = null;
    setDragPreview(undefined);
  }

  async function exportTo(format: "png" | "video" | "json") {
    setExportMenu(false);
    setOutputStatus("");
    setPlaying(false);
    if (format === "json") {
      const { saveFile } = await import("./export");
      saveFile(new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" }), `${project.name}.json`);
      setOutputStatus("Cadangan komposisi diunduh. Berkas media tidak disertakan.");
      return;
    }
    if (format === "video" && !videoFormat(exportOptions.format)) return;
    const controller = new AbortController();
    exportController.current = controller;
    setProgress(0);
    try {
      if (format === "png") await exportImage(doc, Math.min(time, doc.duration - 0.001), bank.current, project.name, exportOptions.resolution);
      else await exportVideo(doc, bank.current, project.name, exportOptions, controller.signal, setProgress);
      setOutputStatus(controller.signal.aborted ? "Ekspor dibatalkan." : "Ekspor selesai.");
    } catch (error) {
      setOutputStatus(error instanceof Error ? error.message : "Ekspor gagal.");
    } finally {
      exportController.current = null;
      setProgress(undefined);
    }
  }

  const [width, height] = ratios[doc.ratio];
  return <article className="editor-area">
    <header className="editor-header">
      <button className="icon-button" aria-label="Kembali ke proyek" disabled={saving || exporting || dirty} onClick={back}><ArrowLeft size={18} /></button>
      <div className="editor-title"><h1 title={project.name}>{project.name}</h1><span className={`status-pill ${project.status}`}>{projectStatus[project.status]}</span></div>
      <span className="editor-save" role="status">{saveError ? <button className="studio-secondary" onClick={() => setSaveError("")}>Coba simpan lagi</button> : writable ? <><Check size={15}/>{dirty || saving ? "Menyimpan…" : "Tersimpan"}</> : "Akses baca"}</span>
      <div className="editor-actions">
        <button className="icon-button" aria-label="Undo" title="Undo" disabled={!writable || !history.past.length || exporting} onClick={() => stepHistory(false)}><Undo2 size={17} /></button>
        <button className="icon-button" aria-label="Redo" title="Redo" disabled={!writable || !history.future.length || exporting} onClick={() => stepHistory(true)}><Redo2 size={17} /></button>
        <button className="studio-secondary preview-button" aria-pressed={preview} disabled={exporting} onClick={() => setPreview(!preview)}><Expand size={15} /> <span>{preview ? "Tutup preview" : "Preview"}</span></button>
        <div className="export-wrap">
          <button className="studio-button" disabled={exporting} aria-expanded={exportMenu} onClick={() => setExportMenu(!exportMenu)}><Download size={15} /> Ekspor</button>
          {exportMenu && <ExportMenu ratio={doc.ratio} options={exportOptions} update={setExportOptions}
            blocked={pending || blockedMedia} run={format => void exportTo(format)} />}
        </div>
      </div>
    </header>
    {(saveError || outputStatus || exporting || blockedMedia) && <div className="editor-notice" role="status">
      {saveError || (exporting ? `Mengekspor… ${progress}%` : outputStatus || "Sebagian aset tidak tersedia. Hapus atau sembunyikan layer tersebut untuk mengekspor.")}
      {exporting && <button className="studio-secondary" onClick={() => exportController.current?.abort()}>Batalkan</button>}
      {saveError && <button className="studio-secondary" onClick={back}>Kembali dengan draf lokal</button>}
    </div>}
    <div className={`editor-layout ${preview ? "editor-preview" : ""} ${!leftOpen ? "editor-hide-left" : ""} ${!rightOpen ? "editor-hide-right" : ""}`}
      style={{ "--editor-stage-height": stageHeight ? `${stageHeight}px` : "calc(100dvh - 372px)" } as React.CSSProperties}>
      {!preview && <aside className={`editor-left ${panel === "tools" ? "mobile-panel-open" : ""}`}>
        <button className="editor-panel-close studio-secondary" onClick={() => setPanel(null)}>Tutup alat</button>
        <Tools key={assetTool === "Audio" ? "audio" : "tools"} assets={projectAssets} tool={assetTool} disabled={!writable || exporting} inUse={inUse}
          choose={chooseTool} add={add} openImport={() => setImporting(true)}
          detach={asset => commit(current => ({ ...current, assetIds: current.assetIds.filter(id => id !== asset.id) }))} />
      </aside>}
      <section className="editor-stage" aria-label="Kanvas editor">
        <div className="stage-toolbar">
          <button className="studio-secondary stage-panel-toggle" onClick={() => togglePanel("tools")} disabled={preview}><PanelLeft size={15} /> Alat</button>
          <select className="editor-input" aria-label="Rasio kanvas" value={doc.ratio} disabled={!writable || exporting}
            onChange={event => commit(current => ({ ...current, ratio: event.target.value as Ratio }))}>
            {Object.keys(ratios).map(ratio => <option key={ratio}>{ratio}</option>)}
          </select>
          <label className="canvas-zoom">Zoom
            <select className="editor-input" aria-label="Zoom kanvas" value={[0.5, 0.75, 1, 1.25, 1.5, 2, 2.5].includes(canvasZoom) ? canvasZoom : ""}
              onChange={event => setCanvasZoom(Number(event.target.value))}>
              {![0.5, 0.75, 1, 1.25, 1.5, 2, 2.5].includes(canvasZoom) && <option value="">{Math.round(canvasZoom * 100)}%</option>}
              {[0.5, 0.75, 1, 1.25, 1.5, 2, 2.5].map(zoom => <option key={zoom} value={zoom}>{Math.round(zoom * 100)}%</option>)}
            </select>
          </label>
          <label className="stage-height-control" title="Tinggi area kanvas"><input aria-label="Tinggi area kanvas" type="range" min={285} max={720}
            value={stageHeight || Math.max(285, Math.min(720, typeof window === "undefined" ? 440 : window.innerHeight - 372))}
            onChange={event => setStageHeight(Number(event.target.value))} /></label>
          <button className="studio-secondary stage-panel-toggle" onClick={() => togglePanel("properties")} disabled={preview}><PanelRight size={15} /> Properti</button>
        </div>
        <div className="stage-backdrop" onDragOver={event => {
          if (writable && event.dataTransfer.types.includes("application/x-prasara-asset")) event.preventDefault();
        }} onDrop={event => {
          const id = event.dataTransfer.getData("application/x-prasara-asset");
          if (id) { event.preventDefault(); dropAsset(id, time); }
        }}>
          <div className="canvas-zoom-frame" style={{ "--canvas-aspect": width / height, "--canvas-zoom": canvasZoom } as React.CSSProperties}>
            <canvas ref={canvas} width={width} height={height} aria-label="Pratinjau proyek"
              onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={event => endDrag(event)} onPointerCancel={event => endDrag(event, true)} />
          </div>
        </div>
        <div className="stage-playback">
          <span className="stage-time">{timecode(time)} / {timecode(doc.duration)}</span>
          <div>
            <button className="icon-button" title="Ke awal" aria-label="Ke awal" disabled={exporting} onClick={() => seek(0)}><SkipBack size={16} /></button>
            <button className="stage-play" title={playing ? "Jeda" : "Putar"} aria-label={playing ? "Jeda" : "Putar"} disabled={exporting}
              onClick={() => setPlaying(!playing)}>{playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}</button>
            <button className="icon-button" title="Ke akhir" aria-label="Ke akhir" disabled={exporting} onClick={() => seek(doc.duration)}><SkipForward size={16} /></button>
          </div>
          <button className="icon-button" aria-label={muted ? "Nyalakan suara" : "Bisukan suara"} onClick={() => setMuted(!muted)}>{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
        </div>
        {preview && <input className="preview-scrubber" aria-label="Posisi preview" type="range" min={0} max={doc.duration} step={0.01} value={time} onChange={event => seek(Number(event.target.value))} />}
      </section>
      {!preview && <>
        <aside className={`editor-right ${panel === "properties" ? "mobile-panel-open" : ""}`}>
          <button className="editor-panel-close studio-secondary" onClick={() => setPanel(null)}>Tutup properti</button>
          <Properties tab={propertyTab} onTab={setPropertyTab} layer={layer} doc={doc} time={time} disabled={!writable || exporting} update={update} reorder={reorder}
            updateDoc={patch => commit(current => ({ ...current, ...patch }))}
            keyframe={() => {
              if (!layer || layer.keyframes.length >= 60) return;
              const at = Number(sourceTime(layer, time).toFixed(2));
              update({ keyframes: [...layer.keyframes.filter(item => item.at !== at), { at, x: layer.x, y: layer.y, opacity: layer.opacity }].sort((a,b) => a.at - b.at) });
            }} removeKeyframe={at => layer && update({ keyframes: layer.keyframes.filter(item => item.at !== at) })} />
        </aside>
        <Timeline doc={doc} time={time} selected={selected} disabled={!writable || exporting} seek={seek} select={setSelected}
          previews={previews} preview={setTimelineDraft} edit={editLayer} reorder={moveLayer} duplicate={duplicate} dropAsset={dropAsset}
          toggle={(item, field) => commit(current => ({ ...current, layers: current.layers.map(row => row.id === item.id ? { ...row, [field]: !row[field] } : row) }))}
          split={() => {
            if (!layer || doc.layers.length >= 60) return;
            const pair = splitLayer(layer, time);
            commit(current => ({ ...current, layers: current.layers.flatMap(item => item.id === layer.id ? pair : [item]) }));
            setSelected(pair[1].id);
          }}
          remove={() => { commit(current => ({ ...current, layers: current.layers.filter(item => item.id !== selected) })); setSelected(undefined); }}
          add={() => chooseTool("Teks")} />
      </>}
    </div>
    {!preview && <BottomTools choose={chooseTool} active={tool} />}
    {importing && <MediaImport workspace={workspace.id} assets={assets} alreadyLinked={linked} close={() => setImporting(false)} imported={linkAssets} />}
  </article>;
}
