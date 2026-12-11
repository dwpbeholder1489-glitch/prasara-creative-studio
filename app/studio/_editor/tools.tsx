"use client";

import { useState } from "react";
import { Blend, Diamond, Download, Files, Film, Image, Music, Shapes, Sparkles, Type, Upload, X } from "lucide-react";
import type { Asset } from "../model";
import { shapes, type LayerKind, type Layer } from "./document";
import { isVisualMedia } from "./media-import";

export const toolIcons = { Teks: Type, Media: Image, Audio: Music, Elemen: Shapes, Transisi: Blend, Efek: Sparkles, Animasi: Diamond } as const;
export type Tool = keyof typeof toolIcons;
const typeIcons = { image: Image, video: Film, audio: Music, document: Files };
const shapeNames = { rect: "Persegi", ellipse: "Elips", diamond: "Belah ketupat", line: "Garis" };

export function Tools({ assets, tool, disabled, choose, add, detach, inUse, openImport }: {
  assets: Asset[]; tool: Tool; disabled: boolean; choose: (tool: Tool) => void;
  add: (kind: LayerKind, asset?: Asset, options?: Partial<Layer>) => void;
  detach: (asset: Asset) => void; inUse: Set<string>; openImport: () => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const shown = assets.filter(asset => asset.name.toLowerCase().includes(query.toLowerCase()) &&
    asset.mime_type.startsWith(tool === "Audio" ? "audio/" : filter));
  return <div className="editor-tools">
    <div className="editor-toolrail">
      {(["Media", "Teks", "Elemen", "Audio"] as const).map(name => {
        const Icon = toolIcons[name];
        return <button key={name} aria-pressed={tool === name} className={tool === name ? "tool-active" : ""} onClick={() => choose(name)}>
          <Icon size={18} />{name}
        </button>;
      })}
    </div>
    <section className="editor-assets">
      {tool === "Teks" ? <>
        <h2>Tambahkan teks</h2>
        <div className="tool-options">
          <button disabled={disabled} onClick={() => add("text", undefined, { fontSize: 0.09 })}><Type size={18} /> Judul</button>
          <button disabled={disabled} onClick={() => add("text", undefined, { name: "Subjudul", text: "Subjudul", fontSize: 0.045 })}><Type size={16} /> Subjudul</button>
          <button disabled={disabled} onClick={() => add("text", undefined, { name: "Teks isi", text: "Tulis teks Anda", weight: 400, fontSize: 0.032 })}><Type size={14} /> Teks isi</button>
        </div>
      </> : tool === "Elemen" ? <>
        <h2>Grafis dasar</h2>
        <div className="tool-options">{shapes.map(shape => <button disabled={disabled} key={shape}
          onClick={() => add("shape", undefined, { shape, name: shapeNames[shape] })}><Shapes size={17} /> {shapeNames[shape]}</button>)}</div>
      </> : <>
        <h2>{tool === "Audio" ? "Audio proyek" : "Aset proyek"}</h2>
        <input className="editor-input" type="search" aria-label="Cari aset editor" placeholder="Cari aset…" value={query} onChange={event => setQuery(event.target.value)} />
        <button className="studio-button" disabled={disabled} onClick={openImport}><Upload size={14} /> Impor media</button>
        {tool !== "Audio" && <div className="editor-filters">{[["", "Semua"], ["image/", "Gambar"], ["video/", "Video"], ["audio/", "Audio"]].map(([value, label]) =>
          <button key={label} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}</div>}
        <div className="editor-asset-grid">{shown.map(asset => {
          const kind = asset.mime_type.startsWith("video/") ? "video" : asset.mime_type.startsWith("audio/") ? "audio" :
            asset.mime_type.startsWith("image/") ? "image" : "document";
          const Icon = typeIcons[kind];
          return <div className="project-asset-item" key={asset.id}>
            {isVisualMedia(asset) && kind !== "document" ?
              <button disabled={disabled} className="editor-asset" title={asset.name} onClick={() => add(kind, asset)}
                draggable={!disabled} onDragStart={event => event.dataTransfer.setData("application/x-prasara-asset", asset.id)}>
                <span>{kind === "image" ? <img loading="lazy" src={`/studio/aset/${asset.id}?preview`} alt="" /> : <Icon size={25} />}</span>
                <small>{asset.name}</small>
              </button> : <a className="editor-asset" href={`/studio/aset/${asset.id}`} title={asset.name}>
                <span><Files size={25} /></span><small>{asset.name}</small>
              </a>}
            <div className="project-asset-actions"><a className="icon-button" href={`/studio/aset/${asset.id}`} aria-label={`Unduh ${asset.name}`}><Download size={12} /></a>
              <button className="icon-button" title={inUse.has(asset.id) ? "Aset digunakan oleh layer" : "Lepas dari proyek"}
                aria-label={`Lepas ${asset.name} dari proyek`} disabled={disabled || inUse.has(asset.id)} onClick={() => detach(asset)}><X size={13} /></button>
            </div>
          </div>;
        })}</div>
        {!shown.length && <p className="editor-help">{assets.length ? "Tidak ada aset yang cocok." : "Impor dari perangkat atau pilih berkas dari Asset Library."}</p>}
      </>}
    </section>
  </div>;
}

export function BottomTools({ choose, active }: { choose: (tool: Tool) => void; active?: Tool }) {
  return <nav className="editor-bottom-tools" aria-label="Alat penyuntingan">{(Object.keys(toolIcons) as Tool[]).map(tool => {
    const Icon = toolIcons[tool];
    return <button key={tool} aria-pressed={tool === active} onClick={() => choose(tool)}><Icon size={18} /><span>{tool}</span></button>;
  })}</nav>;
}
