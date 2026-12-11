"use client";

import { exportSize, videoFormat, type ExportOptions } from "./export";
import type { Ratio } from "./document";

export function ExportMenu({ ratio, options, update, blocked, run }: {
  ratio: Ratio; options: ExportOptions; update: (options: ExportOptions) => void;
  blocked: boolean; run: (format: "png" | "video" | "json") => void;
}) {
  const [w, h] = exportSize(ratio, options.resolution);
  const supportsVideo = Boolean(videoFormat(options.format));

  return <section className="export-menu export-settings" aria-label="Pengaturan ekspor">
    <h2>Pengaturan ekspor</h2>
    <div className="property-grid">
      <label>Resolusi<select aria-label="Resolusi ekspor" className="editor-input" value={options.resolution}
        onChange={event => update({ ...options, resolution: Number(event.target.value) as ExportOptions["resolution"] })}>
        <option value={480}>480p</option><option value={720}>720p</option><option value={1080}>1080p</option>
      </select></label>
      <label>FPS<select aria-label="FPS ekspor" className="editor-input" value={options.fps}
        onChange={event => update({ ...options, fps: Number(event.target.value) as ExportOptions["fps"] })}>
        <option value={24}>24</option><option value={30}>30</option><option value={60}>60</option>
      </select></label>
      <label>Format video<select aria-label="Format video" className="editor-input" value={options.format}
        onChange={event => update({ ...options, format: event.target.value as ExportOptions["format"] })}>
        <option value="webm" disabled={!videoFormat("webm")}>WebM</option>
        <option value="mp4" disabled={!videoFormat("mp4")}>MP4</option>
      </select></label>
      <label>Kualitas video<select aria-label="Kualitas video" className="editor-input" value={options.quality}
        onChange={event => update({ ...options, quality: event.target.value as ExportOptions["quality"] })}>
        <option value="standard">Standar</option><option value="high">Tinggi</option><option value="maximum">Maksimum</option>
      </select></label>
    </div>
    <p>{w} × {h} px · {options.fps} fps</p>
    {!supportsVideo && <p>Format video ini belum didukung browser Anda.</p>}
    <div className="export-settings-actions">
      <button className="studio-secondary" disabled={blocked} onClick={() => run("png")}>Bingkai PNG</button>
      <button className="studio-button" disabled={blocked || !supportsVideo} onClick={() => run("video")}>Video {options.format.toUpperCase()}</button>
      <button className="studio-secondary" onClick={() => run("json")}>Cadangan JSON</button>
    </div>
  </section>;
}
