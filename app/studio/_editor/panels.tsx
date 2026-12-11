"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Blend, Diamond, SlidersHorizontal, Sparkles, Trash2 } from "lucide-react";
import { alignments, clamp, entrances, fonts, loops, minimumClip, shapes, timecode, timelineTime, transitions, trimLayer, type Document, type Layer } from "./document";

const propertyTabs = ["Properti", "Animasi", "Efek", "Transisi"] as const;
export type PropertyTab = typeof propertyTabs[number];
const labels: Record<string, string> = {
  none: "Tidak ada", fade: "Fade", slide: "Geser", zoom: "Zoom", pulse: "Denyut", float: "Melayang",
  spin: "Putar", dissolve: "Dissolve", wipe: "Wipe", gray: "Hitam putih", sepia: "Sepia",
  rect: "Persegi", ellipse: "Elips", diamond: "Belah ketupat", line: "Garis", left: "Kiri", center: "Tengah", right: "Kanan",
};

function Choice<T extends string>({ label, value, choices, disabled, change }: {
  label: string; value: T; choices: readonly T[]; disabled: boolean; change: (value: T) => void;
}) {
  return <label>{label}<select className="editor-input" aria-label={label} value={value} disabled={disabled}
    onChange={event => change(event.target.value as T)}>
    {choices.map(choice => <option key={choice} value={choice}>{labels[choice] ?? choice}</option>)}
  </select></label>;
}

export function Numeric({ label, value, min, max, step = 1, disabled, update }: {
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

export function Properties({ layer, doc, time, disabled, update, updateDoc, keyframe, removeKeyframe, reorder, tab, onTab }: {
  layer?: Layer; doc: Document; time: number; disabled: boolean; update: (patch: Partial<Layer>) => void;
  tab: PropertyTab; onTab: (tab: PropertyTab) => void; updateDoc: (patch: Partial<Document>) => void; keyframe: () => void; removeKeyframe: (at: number) => void; reorder: (delta: number) => void;
}) {

  const locked = disabled || Boolean(layer?.locked);
  const tabIcons = [SlidersHorizontal, Diamond, Sparkles, Blend];
  return <section className="editor-properties">
    <div className="editor-property-tabs">{propertyTabs.map((item, index) => {
      const Icon = tabIcons[index];
      return <button key={item} aria-pressed={tab === item} onClick={() => onTab(item)}><Icon size={14} />{item}</button>;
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
            {layer.kind === "text" && <div className="property-grid">
              <Choice label="Font" value={layer.font} choices={fonts} disabled={locked} change={font => update({ font })} />
              <Choice label="Rataan" value={layer.align} choices={alignments} disabled={locked} change={align => update({ align })} />
              <label>Ketebalan<select className="editor-input" value={layer.weight} disabled={locked} onChange={event => update({ weight: event.target.value === "400" ? 400 : 700 })}>
                <option value={400}>Regular</option><option value={700}>Bold</option>
              </select></label>
              <Numeric label="Jarak huruf" value={layer.tracking} min={0} max={20} disabled={locked} update={tracking => update({ tracking })} />
            </div>}
            {layer.kind === "shape" && <Choice label="Bentuk grafis" value={layer.shape} choices={shapes} disabled={locked} change={shape => update({ shape })} />}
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
                update={start => update(trimLayer(layer, "start", start, doc.duration))} />
              <Numeric label="Akhir (dtk)" value={layer.end} min={layer.start + minimumClip} max={doc.duration} disabled={locked} step={0.1} update={end => update({ end })} />
            </div>
          </div>
          {(layer.kind === "audio" || layer.kind === "video") && <div className="property-group">
            <h3>Playback media</h3>
            <div className="property-grid">
              <Numeric label="Kecepatan (×)" value={layer.speed} min={0.25} max={4} step={0.25} disabled={locked} update={speed => update({ speed })} />
              <Numeric label="Volume (%)" value={layer.volume * 100} min={0} max={100} disabled={locked} update={volume => update({ volume: volume / 100 })} />
            </div>
          </div>}
        </> : <p className="editor-help">Pilih layer di kanvas atau timeline untuk melihat propertinya.</p>}
      </>}
      {tab === "Animasi" && <div className="property-group">
        <h3>Animasi layer</h3>
        {!layer || layer.kind === "audio" ? <p className="editor-help">Pilih layer visual untuk membuat keyframe.</p> : <>
          <div className="property-grid">
            <Choice label="Masuk" value={layer.enter} choices={entrances} disabled={locked} change={enter => update({ enter })} />
            <Choice label="Keluar" value={layer.exit} choices={entrances} disabled={locked} change={exit => update({ exit })} />
            <Choice label="Berulang" value={layer.loop} choices={loops} disabled={locked} change={loop => update({ loop })} />
            <Numeric label="Durasi animasi" value={layer.motionTime} min={0.1} max={3} step={0.1} disabled={locked} update={motionTime => update({ motionTime })} />
          </div>
          <p className="editor-help">Atur X, Y, dan opasitas di Properti, lalu simpan nilainya pada posisi playhead.</p>
          <button className="studio-button" disabled={locked || time < layer.start || time >= layer.end} onClick={keyframe}><Diamond size={14} /> Tambah keyframe</button>
          <ul className="editor-keyframes">{layer.keyframes.map(item => <li key={item.at}>{timecode(Math.max(0, timelineTime(layer, item.at)))}
            <button className="icon-button" disabled={locked} aria-label="Hapus keyframe" onClick={() => removeKeyframe(item.at)}><Trash2 size={14} /></button></li>)}</ul>
        </>}
      </div>}
      {tab === "Efek" && <div className="property-group">
        <h3>Efek visual</h3>
        {!layer || layer.kind === "audio" ? <p className="editor-help">Pilih layer visual untuk menerapkan efek.</p> : <>
          <Choice label="Filter" value={layer.filter} choices={["none", "gray", "sepia"] as const} disabled={locked} change={filter => update({ filter })} />
          <div className="property-grid">
            <Numeric label="Kecerahan (%)" value={layer.brightness} min={0} max={200} disabled={locked} update={brightness => update({ brightness })} />
            <Numeric label="Kontras (%)" value={layer.contrast} min={0} max={200} disabled={locked} update={contrast => update({ contrast })} />
            <Numeric label="Saturasi (%)" value={layer.saturation} min={0} max={250} disabled={locked} update={saturation => update({ saturation })} />
            <Numeric label="Blur (px)" value={layer.blur} min={0} max={16} disabled={locked} update={blur => update({ blur })} />
          </div>
        </>}
      </div>}
      {tab === "Transisi" && <div className="property-group">
        <h3>Transisi masuk</h3>
        {!layer || layer.kind === "audio" ? <p className="editor-help">Pilih layer visual untuk menerapkan transisi.</p> : <>
          <Choice label="Jenis transisi" value={layer.transition} choices={transitions} disabled={locked} change={transition => update({ transition })} />
          <Numeric label="Durasi transisi (dtk)" value={layer.motionTime} min={0.1} max={3} step={0.1} disabled={locked} update={motionTime => update({ motionTime })} />
          <p className="editor-help">Tumpangkan klip dengan layer di bawahnya untuk membuat peralihan antarklip.</p>
        </>}
      </div>}
    </div>
  </section>;
}
