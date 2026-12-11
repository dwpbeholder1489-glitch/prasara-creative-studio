"use client";

import { useRef, useState, type PointerEvent } from "react";
import { Copy, Diamond, Eye, EyeOff, Film, GripVertical, Image, Lock, LockOpen, Magnet, Minus, Music, Plus, Scissors, Shapes, Trash2, Type } from "lucide-react";
import { clamp, minimumClip, snapTime, timecode, timelineTime, trimLayer, type Document, type Layer } from "./document";
import { ClipMedia } from "./timeline-decor";
import type { MediaPreview } from "./media-preview";

const icons = { text: Type, shape: Shapes, image: Image, video: Film, audio: Music };
type DragMode = "move" | "start" | "end" | "order";
type Drag = {
  layer: Layer; mode: DragMode; x: number; y: number; scroll: number; active: boolean;
};

export type LayerPreview = { id: string; patch: Partial<Layer> };

export function Timeline({ doc, time, selected, disabled, previews, preview, seek, select, toggle, edit, reorder, duplicate, split, remove, add, dropAsset }: {
  doc: Document; time: number; selected?: string; disabled: boolean; previews: Map<string, MediaPreview>;
  preview: (patch?: LayerPreview) => void;
  seek: (time: number) => void; select: (id: string) => void; toggle: (layer: Layer, field: "hidden" | "locked") => void;
  edit: (id: string, patch: Partial<Layer>) => void; reorder: (layer: Layer, toId: string) => void;
  duplicate: () => void; split: () => void; remove: () => void; add: () => void;
  dropAsset: (asset: string, time: number) => void;
}) {
  const [zoom, setZoom] = useState(1);
  const [snap, setSnap] = useState(true);
  const [draft, setDraft] = useState<LayerPreview>();
  const [dropRow, setDropRow] = useState<string>();
  const scroll = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const width = Math.max(420, doc.duration * 21) * zoom;
  const step = doc.duration <= 10 ? (zoom >= 2 ? 0.5 : 1) : zoom >= 2 ? 2 : doc.duration <= 40 ? 5 : 10;
  const ticks = Array.from({ length: Math.floor(doc.duration / step) + 1 }, (_, index) => index * step);
  const current = doc.layers.find(layer => layer.id === selected);
  const canSplit = Boolean(current && time - current.start >= minimumClip && current.end - time >= minimumClip);
  const noEdit = disabled || !current || current.locked;

  function anchors(layer: Layer) {
    return [0, time, doc.duration, ...doc.layers.filter(item => item.id !== layer.id).flatMap(item => [item.start, item.end])];
  }

  function patch(layer: Layer, mode: Exclude<DragMode, "order">, delta: number, useSnap: boolean) {
    const point = (target: number) => useSnap && snap ? snapTime(target, anchors(layer), 9 / width * doc.duration) : target;
    const round = (n: number) => Math.round(n * 100) / 100;
    if (mode === "move") {
      const length = layer.end - layer.start;
      const expected = layer.start + delta;
      const a = point(expected);
      const b = point(expected + length) - length;
      const start = clamp(round(Math.abs(a - expected) > 0 ? a : b), 0, doc.duration - length);
      return { start, end: start + length };
    }
    return trimLayer(layer, mode, round(point(layer[mode] + delta)), doc.duration);
  }

  function begin(event: PointerEvent<HTMLButtonElement>, layer: Layer, mode: DragMode) {
    select(layer.id);
    if (disabled || layer.locked || event.button !== 0) return;
    drag.current = { layer, mode, x: event.clientX, y: event.clientY, scroll: scroll.current?.scrollLeft ?? 0, active: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function end(event: PointerEvent<HTMLButtonElement>, cancel = false, moving = false) {
    const action = drag.current;
    if (!action) return;
    const delta = event.clientX - action.x + (scroll.current?.scrollLeft ?? 0) - action.scroll;
    const vertical = event.clientY - action.y;
    if (!action.active && Math.abs(delta) + Math.abs(vertical) >= 4) action.active = true;
    if (!cancel && action.active) {
      if (action.mode === "order") {
        const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-layer-row]")?.dataset.layerRow;
        if (moving) setDropRow(target);
        else if (target) reorder(action.layer, target);
      } else {
        const result = patch(action.layer, action.mode, delta / width * doc.duration, !event.altKey);
        if (moving) {
          const current = { id: action.layer.id, patch: result };
          setDraft(current);
          preview(current);
        } else edit(action.layer.id, result);
      }
    }
    if (!moving) {
      drag.current = null;
      setDraft(undefined);
      setDropRow(undefined);
      preview(undefined);
    }
  }

  function dragEvents(layer: Layer, mode: DragMode) {
    return {
      onPointerDown: (event: PointerEvent<HTMLButtonElement>) => begin(event, layer, mode),
      onPointerMove: (event: PointerEvent<HTMLButtonElement>) => end(event, false, true),
      onPointerUp: (event: PointerEvent<HTMLButtonElement>) => end(event),
      onPointerCancel: (event: PointerEvent<HTMLButtonElement>) => end(event, true),
    };
  }

  return <section className="editor-timeline" aria-label="Timeline multilayer">
    <div className="timeline-toolbar">
      <button className="studio-secondary" disabled={disabled} onClick={add}><Plus size={15} /> Tambah layer</button>
      <button className="timeline-control" title="Split di playhead" aria-label="Split layer" disabled={noEdit || !canSplit} onClick={split}><Scissors size={16} /><span>Bagi</span></button>
      <button className="timeline-control" aria-label="Duplikasi layer" disabled={noEdit} onClick={duplicate}><Copy size={16} /><span>Duplikasi</span></button>
      <button className="timeline-control" aria-label="Hapus layer" disabled={noEdit} onClick={remove}><Trash2 size={16} /><span>Hapus</span></button>
      <button className="timeline-control" aria-label={current?.locked ? "Buka kunci layer terpilih" : "Kunci layer terpilih"}
        disabled={disabled || !current} onClick={() => current && toggle(current, "locked")}>
        {current?.locked ? <LockOpen size={16} /> : <Lock size={16} />}<span>{current?.locked ? "Buka" : "Kunci"}</span>
      </button>
      <button className="timeline-control snap-control" aria-label="Snapping timeline" aria-pressed={snap} onClick={() => setSnap(!snap)}
        title="Snap ke klip, batas proyek dan playhead"><Magnet size={16} /><span>Snap</span></button>
      <div className="timeline-zoom">
        <button className="icon-button" aria-label="Perkecil timeline" disabled={zoom <= 0.5} onClick={() => setZoom(zoom - 0.25)}><Minus size={14} /></button>
        <input type="range" aria-label="Zoom timeline" min={0.5} max={4} step={0.25} value={zoom} onChange={event => setZoom(Number(event.target.value))} />
        <button className="icon-button" aria-label="Perbesar timeline" disabled={zoom >= 4} onClick={() => setZoom(zoom + 0.25)}><Plus size={14} /></button>
      </div>
    </div>
    <div ref={scroll} className="timeline-scroll">
      <div className="timeline-sheet" style={{ "--track-width": `${width}px` } as React.CSSProperties}>
        <div className="track-label timeline-ruler-label">Layer</div>
        <div className="timeline-ruler">
          {ticks.map(tick => <span key={tick} style={{ left: `${tick / doc.duration * 100}%` }}>
            {step < 1 ? timecode(tick) : timecode(tick).slice(0, 5)}
          </span>)}
          <input type="range" aria-label="Posisi playhead timeline" min={0} max={doc.duration} step={0.01} value={time} onChange={event => seek(Number(event.target.value))} />
        </div>
        {doc.layers.map(layer => {
          const rendered = draft?.id === layer.id ? { ...layer, ...draft.patch } : layer;
          const Icon = icons[layer.kind];
          return <div key={layer.id} className="timeline-row">
            <div className={`track-label ${dropRow === layer.id ? "layer-drop-target" : ""}`} data-layer-row={layer.id}>
              <button className="icon-button" aria-label="Ubah urutan layer" title="Seret untuk mengurutkan layer"
                disabled={disabled || layer.locked} {...dragEvents(layer, "order")}><GripVertical size={13} /></button>
              <button className="icon-button" aria-label={layer.hidden ? "Tampilkan layer" : "Sembunyikan layer"} disabled={disabled}
                onClick={() => toggle(layer, "hidden")}>{layer.hidden ? <EyeOff size={13} /> : <Eye size={13} />}</button>
              <button className="icon-button" aria-label={layer.locked ? "Buka kunci layer" : "Kunci layer"} disabled={disabled}
                onClick={() => toggle(layer, "locked")}>{layer.locked ? <Lock size={13} /> : <LockOpen size={13} />}</button>
              <button className="track-title" onClick={() => select(layer.id)}><Icon size={14} /><span>{layer.name}</span></button>
            </div>
            <div className={`track-lane ${dropRow === layer.id ? "layer-drop-target" : ""}`} data-layer-row={layer.id}
              onDragOver={event => { if (!disabled && event.dataTransfer.types.includes("application/x-prasara-asset")) event.preventDefault(); }}
              onDrop={event => {
                const asset = event.dataTransfer.getData("application/x-prasara-asset");
                if (!disabled && asset) {
                  event.preventDefault();
                  const rect = event.currentTarget.getBoundingClientRect();
                  const at = (event.clientX - rect.left) / rect.width * doc.duration;
                  dropAsset(asset, clamp(at, 0, doc.duration - minimumClip));
                }
              }}
              onDoubleClick={event => {
                const bounds = event.currentTarget.getBoundingClientRect();
                seek(clamp((event.clientX - bounds.left) / bounds.width * doc.duration, 0, doc.duration));
              }}>
              <button className={`timeline-clip ${layer.kind} ${layer.hidden ? "clip-hidden" : ""}`} aria-pressed={selected === layer.id}
                onClick={() => select(layer.id)} {...dragEvents(layer, "move")}
                onKeyDown={event => {
                  if (!disabled && !layer.locked && ["ArrowLeft","ArrowRight"].includes(event.key)) {
                    event.preventDefault();
                    edit(layer.id, patch(layer, "move", event.key === "ArrowLeft" ? -0.1 : 0.1, false));
                  }
                }}
                style={{ left: `${rendered.start / doc.duration * 100}%`, width: `${(rendered.end - rendered.start) / doc.duration * 100}%` }}>
                <ClipMedia layer={rendered} preview={layer.asset ? previews.get(layer.asset) : undefined} />
                <Icon size={13} /><span className="clip-name">{layer.name}</span>
                {(layer.transition !== "none" || layer.enter !== "none" || layer.exit !== "none" || layer.loop !== "none") && <Diamond size={10} className="clip-motion" />}
                {layer.keyframes.map(k => timelineTime(rendered, k.at)).filter(at => at >= rendered.start && at < rendered.end)
                  .map(at => <i key={at} style={{ left: `${(at - rendered.start) / (rendered.end - rendered.start) * 100}%` }} />)}
              </button>
              {!disabled && !layer.locked && selected === layer.id && (["start", "end"] as const).map(edge =>
                <button className={`trim-handle ${edge}`} key={edge} type="button"
                  aria-label={edge === "start" ? "Trim sisi awal" : "Trim sisi akhir"}
                  style={{ left: `${rendered[edge] / doc.duration * 100}%` }} {...dragEvents(layer, edge)}
                  onKeyDown={event => {
                    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                    event.preventDefault();
                    edit(layer.id, patch(layer, edge, event.key === "ArrowLeft" ? -0.1 : 0.1, false));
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
