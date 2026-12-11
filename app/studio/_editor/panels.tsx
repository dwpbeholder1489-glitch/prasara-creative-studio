"use client";

import { useRef, useState } from "react";
import { Image, Type, Shapes, Music, Film, Plus, SlidersHorizontal, Diamond, Sparkles, Eye, EyeOff, Lock, LockOpen, Scissors, Trash2, ArrowUp, ArrowDown, Upload } from "lucide-react";
import Link from "next/link";
import { assetTypes, type Asset } from "../model";
import { studioHref } from "../navigation";
import { clamp, minimumClip, timecode, type Document, type Layer, type LayerKind } from "./document";

const icons = { text: Type, shape: Shapes, image: Image, video: Film, audio: Music };
const assetFilters = ["Semua", "Gambar", "Video", "Audio"] as const;
const filterKind = { Semua: "", Gambar: "image/", Video: "video/", Audio: "audio/" };
const propertyTabs = ["Properti", "Animasi", "Efek"] as const;

export function Tools({ assets, workspaceId, disabled, add, upload }: {
  assets: Asset[]; workspaceId: string; disabled: boolean; add: (kind: LayerKind, asset?: Asset) => void; upload: (file: File) => Promise<void>;
}) {
  const [filter, setFilter] = useState<typeof assetFilters[number]>("Semua");
  const [query, setQuery] = useState("");
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const shown = assets.filter(asset => asset.name.toLowerCase().includes(query.toLowerCase()) && asset.mime_type.startsWith(filterKind[filter]));
  return <div className="editor-tools">
    <div className="editor-toolrail">
      <button className="tool-active" onClick={() => { setFilter("Semua"); setQuery(""); }}><Image size={18} /> Media</button>
      <button disabled={disabled} onClick={() => add("text")}><Type size={18} /> Teks</button>
      <button disabled={disabled} onClick={() => add("shape")}><Shapes size={18} /> Bentuk</button>
      <button onClick={() => setFilter("Audio")}><Music size={18} /> Audio</button>
    </div>
    <section className="editor-assets">
      <h2>Aset workspace</h2>
      <input className="editor-input" type="search" aria-label="Cari aset editor" placeholder="Cari aset…" value={query} onChange={event => setQuery(event.target.value)} />
      {disabled ? <Link href={studioHref(workspaceId, "assets")} className="studio-secondary">Pustaka aset</Link> :
        <label className="studio-button editor-upload"><Upload size={14} />{uploading ? "Mengunggah…" : "Unggah aset"}
          <input className="sr-only" type="file" aria-label="Unggah aset editor" disabled={uploading} accept={assetTypes.join(",")}
            onChange={async event => {
              const input = event.currentTarget;
              const file = input.files?.[0];
              if (!file) return;
              setUploading(true);
              setMessage("");
              try {
                await upload(file);
                setQuery("");
                setFilter("Semua");
              } catch (error) {
                setMessage(error instanceof Error ? error.message : "Unggahan gagal.");
              } finally {
                setUploading(false);
                input.value = "";
              }
            }} />
        </label>}
      {message && <p role="alert" className="editor-help">{message}</p>}
      <div className="editor-filters">{assetFilters.map(item => <button key={item} aria-pressed={filter === item} onClick={() => setFilter(item)}>{item}</button>)}</div>
      <div className="editor-asset-grid">{shown.map(asset => {
        const kind = asset.mime_type.startsWith("video/") ? "video" : asset.mime_type.startsWith("audio/") ? "audio" : "image";
        const Icon = icons[kind];
        return <button disabled={disabled} className="editor-asset" key={asset.id} title={asset.name} onClick={() => add(kind, asset)}>
          <span>{kind === "image" ? <img loading="lazy" src={`/studio/aset/${asset.id}?preview`} alt="" /> : <Icon size={27} />}</span>
          <small>{asset.name}</small>
        </button>;
      })}</div>
      {!shown.length && <p className="editor-help">{assets.length ? "Tidak ada aset yang cocok." : "Belum ada aset. Unggah melalui Pustaka aset atau tambahkan teks dan bentuk."}</p>}
    </section>
  </div>;
}

function Numeric({ label, value, min, max, step = 1, disabled, update }: {
  label: string; value: number; min: number; max: number; step?: number; disabled: boolean; update: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return <label>{label}<input className="editor-input" aria-label={label} type="number" min={min} max={max} step={step} disabled={disabled}
    value={draft ?? Number(value.toFixed(2))}
    onFocus={event => setDraft(event.currentTarget.value)}
    onChange={event => setDraft(event.currentTarget.value)}
    onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}
    onBlur={() => {
      if (draft?.trim() && Number.isFinite(Number(draft))) update(clamp(Number(draft), min, max));
      setDraft(null);
    }} /></label>;
}

export function Properties({ layer, doc, time, disabled, update, updateDoc, keyframe, removeKeyframe, reorder }: {
  layer?: Layer; doc: Document; time: number; disabled: boolean; update: (patch: Partial<Layer>) => void;
  updateDoc: (patch: Partial<Document>) => void; keyframe: () => void; removeKeyframe: (at: number) => void; reorder: (delta: number) => void;
}) {
  const [tab, setTab] = useState<typeof propertyTabs[number]>("Properti");
  const locked = disabled || Boolean(layer?.locked);
  const tabIcons = [SlidersHorizontal, Diamond, Sparkles];
  return <section className="editor-properties">
    <div className="editor-property-tabs">{propertyTabs.map((item, index) => {
      const Icon = tabIcons[index];
      return <button key={item} aria-pressed={tab === item} onClick={() => setTab(item)}><Icon size={14} />{item}</button>;
    })}</div>
    <div className="editor-property-body">
      {tab === "Properti" && <>
        <div className="property-group">
          <h3>Kanvas</h3>
          <div className="property-grid">
            <label>Latar<input className="editor-input" type="color" value={doc.background} disabled={disabled} onChange={event => updateDoc({ background: event.target.value })} /></label>
            <Numeric label="Durasi (dtk)" value={doc.duration} min={Math.max(1, ...doc.layers.map(item => item.end))} max={120} disabled={disabled} update={duration => updateDoc({ duration })} />
          </div>
        </div>
        {layer ? <>
          <div className="property-group">
            <h3>Layer</h3>
            <label>Nama<input className="editor-input" value={layer.name} maxLength={80} disabled={locked} onChange={event => update({ name: event.target.value })} /></label>
            {layer.kind === "text" && <label>Isi teks<textarea rows={3} className="editor-input" value={layer.text} maxLength={400} disabled={locked} onChange={event => update({ text: event.target.value })} /></label>}
            {layer.kind !== "audio" && <div className="property-grid">
              {(layer.kind === "text" || layer.kind === "shape") && <label>Warna<input className="editor-input" type="color" value={layer.color} disabled={locked} onChange={event => update({ color: event.target.value })} /></label>}
              {layer.kind === "text" && <Numeric label="Ukuran teks (%)" min={1} max={35} value={layer.fontSize * 100} disabled={locked} update={fontSize => update({ fontSize: fontSize / 100 })} />}
            </div>}
            <div className="flex flex-wrap gap-1"><button className="studio-secondary" disabled={locked} onClick={() => reorder(-1)}><ArrowUp size={13}/> Ke depan</button>
            <button className="studio-secondary" disabled={locked} onClick={() => reorder(1)}><ArrowDown size={13}/> Ke belakang</button></div>
          </div>
          {layer.kind !== "audio" && <div className="property-group">
            <h3>Transformasi</h3>
            <div className="property-grid">
              <Numeric label="X (%)" value={layer.x * 100} min={0} max={100} disabled={locked} update={x => update({ x: x / 100 })} />
              <Numeric label="Y (%)" value={layer.y * 100} min={0} max={100} disabled={locked} update={y => update({ y: y / 100 })} />
              <Numeric label="Lebar (%)" value={layer.w * 100} min={1} max={200} disabled={locked} update={w => update({ w: w / 100 })} />
              <Numeric label="Tinggi (%)" value={layer.h * 100} min={1} max={200} disabled={locked} update={h => update({ h: h / 100 })} />
              <Numeric label="Rotasi (°)" value={layer.rotation} min={-360} max={360} disabled={locked} update={rotation => update({ rotation })} />
              <Numeric label="Opasitas (%)" value={layer.opacity * 100} min={0} max={100} disabled={locked} update={opacity => update({ opacity: opacity / 100 })} />
            </div>
          </div>}
          <div className="property-group">
            <h3>Trim timeline</h3>
            <div className="property-grid">
              <Numeric label="Mulai (dtk)" value={layer.start} min={0} max={layer.end - minimumClip} disabled={locked} step={0.1}
                update={start => update({ start, offset: Math.max(0, layer.offset + start - layer.start) })} />
              <Numeric label="Akhir (dtk)" value={layer.end} min={layer.start + minimumClip} max={doc.duration} disabled={locked} step={0.1} update={end => update({ end })} />
            </div>
          </div>
        </> : <p className="editor-help">Pilih layer di kanvas atau timeline untuk melihat propertinya.</p>}
      </>}
      {tab === "Animasi" && <div className="property-group">
        <h3>Keyframe posisi dan opasitas</h3>
        {!layer || layer.kind === "audio" ? <p className="editor-help">Pilih layer visual untuk membuat keyframe.</p> : <>
          <p className="editor-help">Atur X, Y, dan opasitas di Properti, lalu simpan nilainya pada posisi playhead.</p>
          <button className="studio-button" disabled={locked || time < layer.start || time >= layer.end} onClick={keyframe}><Diamond size={14} /> Tambah keyframe</button>
          <ul className="editor-keyframes">{layer.keyframes.map(item => <li key={item.at}>{timecode(Math.max(0, layer.start + item.at - layer.offset))}
            <button className="icon-button" disabled={locked} aria-label="Hapus keyframe" onClick={() => removeKeyframe(item.at)}><Trash2 size={14} /></button></li>)}</ul>
        </>}
      </div>}
      {tab === "Efek" && <div className="property-group">
        <h3>Filter visual</h3>
        {!layer || layer.kind === "audio" ? <p className="editor-help">Pilih layer visual untuk menerapkan filter.</p> :
          <label>Filter<select aria-label="Filter" className="editor-input" value={layer.filter} disabled={locked} onChange={event => update({ filter: event.target.value as Layer["filter"] })}>
            <option value="none">Asli</option><option value="gray">Hitam putih</option><option value="sepia">Sepia</option>
          </select></label>}
        <p className="editor-help">Transisi dan efek lanjutan belum tersedia.</p>
      </div>}
    </div>
  </section>;
}

export function Timeline({ doc, time, selected, disabled, seek, select, toggle, trim, split, remove, add }: {
  doc: Document; time: number; selected?: string; disabled: boolean;
  seek: (time: number) => void; select: (id: string) => void; toggle: (layer: Layer, field: "hidden" | "locked") => void;
  trim: (layer: Layer, edge: "start" | "end", delta: number) => void;
  split: () => void; remove: () => void; add: () => void;
}) {
  const [zoom, setZoom] = useState(1);
  const trimStart = useRef(0);
  const width = Math.max(540, doc.duration * 19 * zoom);
  const step = doc.duration <= 10 ? 1 : doc.duration <= 40 ? 5 : 10;
  const ticks = Array.from({ length: Math.floor(doc.duration / step) + 1 }, (_, index) => index * step);
  const current = doc.layers.find(layer => layer.id === selected);
  const canSplit = Boolean(current && time - current.start >= minimumClip && current.end - time >= minimumClip);
  return <section className="editor-timeline">
    <div className="timeline-toolbar">
      <button className="studio-secondary" disabled={disabled} onClick={add}><Plus size={15} /> Tambah layer</button>
      <button className="icon-button" title="Split di playhead" aria-label="Split layer" disabled={disabled || !canSplit || current?.locked} onClick={split}><Scissors size={16} /></button>
      <button className="icon-button" title="Hapus layer" aria-label="Hapus layer" disabled={disabled || !current || current.locked} onClick={remove}><Trash2 size={16} /></button>
      <label className="timeline-zoom">Zoom timeline <input type="range" min={1} max={3} step={0.5} value={zoom} onChange={event => setZoom(Number(event.target.value))} /></label>
    </div>
    <div className="timeline-scroll">
      <div className="timeline-sheet" style={{ "--track-width": `${width}px` } as React.CSSProperties}>
        <div className="track-label timeline-ruler-label">Layer</div>
        <div className="timeline-ruler">
          {ticks.map(tick => <span key={tick} style={{ left: `${tick / doc.duration * 100}%` }}>{timecode(tick).slice(0, 5)}</span>)}
          <input type="range" aria-label="Posisi playhead timeline" min={0} max={doc.duration} step={0.01} value={time} onChange={event => seek(Number(event.target.value))} />
        </div>
        {doc.layers.map(layer => {
          const Icon = icons[layer.kind];
          return <div key={layer.id} className="timeline-row">
            <div className="track-label">
              <button className="icon-button" aria-label={layer.hidden ? "Tampilkan layer" : "Sembunyikan layer"} disabled={disabled} onClick={() => toggle(layer, "hidden")}>{layer.hidden ? <EyeOff size={13} /> : <Eye size={13} />}</button>
              <button className="icon-button" aria-label={layer.locked ? "Buka kunci layer" : "Kunci layer"} disabled={disabled} onClick={() => toggle(layer, "locked")}>{layer.locked ? <Lock size={13} /> : <LockOpen size={13} />}</button>
              <button className="track-title" onClick={() => select(layer.id)}><Icon size={14} /><span>{layer.name}</span></button>
            </div>
            <div className="track-lane" onDoubleClick={event => {
              const bounds = event.currentTarget.getBoundingClientRect();
              seek(clamp((event.clientX - bounds.left) / bounds.width * doc.duration, 0, doc.duration));
            }}>
              <button className={`timeline-clip ${layer.kind}`} aria-pressed={selected === layer.id} onClick={() => select(layer.id)}
                style={{ left: `${layer.start / doc.duration * 100}%`, width: `${(layer.end - layer.start) / doc.duration * 100}%` }}>
                <Icon size={13} /><span>{layer.name}</span>
                {layer.keyframes.filter(k => k.at >= layer.offset && k.at < layer.offset + layer.end - layer.start).map(k => <i key={k.at} style={{ left: `${(k.at - layer.offset) / (layer.end - layer.start) * 100}%` }} />)}
              </button>
              {!disabled && !layer.locked && selected === layer.id && (["start", "end"] as const).map(edge =>
                <button className={`trim-handle ${edge}`} key={edge} type="button"
                  aria-label={edge === "start" ? "Trim sisi awal" : "Trim sisi akhir"}
                  style={{ left: `${layer[edge] / doc.duration * 100}%` }}
                  onPointerDown={event => { trimStart.current = event.clientX; event.currentTarget.setPointerCapture(event.pointerId); }}
                  onPointerUp={event => trim(layer, edge, (event.clientX - trimStart.current) / width * doc.duration)}
                  onKeyDown={event => {
                    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                    event.preventDefault();
                    trim(layer, edge, event.key === "ArrowLeft" ? -0.1 : 0.1);
                  }} />)}
            </div>
          </div>;
        })}
        {!doc.layers.length && <p className="timeline-empty">Tambahkan layer untuk mulai menyusun timeline.</p>}
        <div className="playhead" style={{ "--playhead": `${time / doc.duration * width}px` } as React.CSSProperties} />
      </div>
    </div>
  </section>;
}
