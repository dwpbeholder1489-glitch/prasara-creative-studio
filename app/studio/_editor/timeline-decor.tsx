import { sourceTime, type Layer } from "./document";
import type { MediaPreview } from "./media-preview";

export function ClipMedia({ layer, preview }: { layer: Layer; preview?: MediaPreview }) {
  if (layer.kind === "image" && layer.asset) {
    return <span className="clip-image" style={{ backgroundImage: `url(/studio/aset/${layer.asset}?preview)` }} aria-hidden="true" />;
  }
  if (!preview?.duration) return null;
  const start = sourceTime(layer, layer.start);
  const end = sourceTime(layer, layer.end);

  if (preview.frames?.length) {
    const frames = preview.frames;
    const visible = Array.from({ length: Math.max(2, Math.min(8, frames.length)) }, (_, index) => {
      const time = start + (end - start) * (index + 0.5) / frames.length;
      return frames[Math.min(frames.length - 1, Math.floor(time / preview.duration * frames.length))];
    });
    return <span className="clip-filmstrip" aria-hidden="true">{visible.map((url, index) => <img key={index} src={url} alt="" />)}</span>;
  }

  if (preview.peaks?.length) {
    const peaks = preview.peaks;
    return <svg aria-hidden="true" className="clip-waveform" viewBox="0 0 160 32" preserveAspectRatio="none">
      {Array.from({ length: 80 }, (_, i) => {
        const time = start + (end - start) * i / 80;
        const peak = peaks[Math.floor(time / preview.duration * peaks.length)] ?? 0;
        const height = Math.max(1, Math.min(15, peak * 18));
        return <line key={i} x1={i * 2} x2={i * 2} y1={16 - height} y2={16 + height} stroke="currentColor" strokeWidth="1.2" />;
      })}
    </svg>;
  }

  return null;
}
