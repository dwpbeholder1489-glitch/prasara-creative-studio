import { activeLayer, clamp, interpolate, type Document, type Layer } from "./document";

export type MediaElement = HTMLImageElement | HTMLVideoElement | HTMLAudioElement;
export type MediaBank = Map<string, MediaElement>;

export function drawFrame(canvas: HTMLCanvasElement, doc: Document, at: number, bank: MediaBank, selected?: string) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = canvas;
  ctx.fillStyle = doc.background;
  ctx.fillRect(0, 0, width, height);
  for (const item of [...doc.layers].reverse()) {
    if (!activeLayer(item, at) || item.kind === "audio") continue;
    const layer = interpolate(item, at);
    const w = layer.w * width;
    const h = layer.h * height;
    ctx.save();
    ctx.translate(layer.x * width, layer.y * height);
    ctx.rotate(layer.rotation * Math.PI / 180);
    ctx.globalAlpha = clamp(layer.opacity, 0, 1);
    ctx.filter = layer.filter === "gray" ? "grayscale(1)" : layer.filter === "sepia" ? "sepia(0.9)" : "none";
    if (layer.kind === "shape") {
      ctx.fillStyle = layer.color;
      ctx.fillRect(-w / 2, -h / 2, w, h);
    } else if (layer.kind === "text") {
      const font = layer.fontSize * height;
      ctx.font = `700 ${font}px Inter Variable, Arial, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = layer.color;
      const lines = layer.text.split("\n");
      lines.forEach((line, index) => ctx.fillText(line, 0, (index - (lines.length - 1) / 2) * font * 1.2, w));
    } else {
      const element = bank.get(layer.id);
      if (element instanceof HTMLImageElement && element.complete && element.naturalWidth) {
        fit(ctx, element, element.naturalWidth, element.naturalHeight, w, h);
      } else if (element instanceof HTMLVideoElement && element.readyState >= 2) {
        fit(ctx, element, element.videoWidth, element.videoHeight, w, h);
      }
    }
    if (selected === layer.id) {
      ctx.filter = "none";
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "#48e4ad";
      ctx.lineWidth = width * 0.002;
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = "#ecfff7";
      for (const x of [-w / 2, w / 2]) {
        for (const y of [-h / 2, h / 2]) ctx.fillRect(x - 4, y - 4, 8, 8);
      }
    }
    ctx.restore();
  }
}

function fit(ctx: CanvasRenderingContext2D, element: CanvasImageSource, sourceWidth: number, sourceHeight: number, w: number, h: number) {
  if (!sourceWidth || !sourceHeight) return;
  const scale = Math.min(w / sourceWidth, h / sourceHeight);
  const dw = sourceWidth * scale;
  const dh = sourceHeight * scale;
  ctx.drawImage(element, -dw / 2, -dh / 2, dw, dh);
}

export function mediaTime(layer: Layer, at: number, duration: number) {
  const elapsed = Math.max(0, layer.offset + at - layer.start);
  return Number.isFinite(duration) ? Math.min(elapsed, Math.max(0, duration - 0.025)) : elapsed;
}

export function syncMedia(doc: Document, at: number, bank: MediaBank, playing: boolean, muted = false) {
  for (const layer of doc.layers) {
    const media = bank.get(layer.id);
    if (!(media instanceof HTMLMediaElement)) continue;
    const active = activeLayer(layer, at);
    if (!active || !playing) media.pause();
    if (!active || media.readyState === 0) continue;
    const time = mediaTime(layer, at, media.duration);
    const exhausted = Number.isFinite(media.duration) && layer.offset + at - layer.start >= media.duration;
    if (Math.abs(media.currentTime - time) > (playing ? 0.25 : 0.015)) media.currentTime = time;
    if (exhausted) media.pause();
    else if (playing && media.paused) {
      media.muted = muted;
      void media.play().catch(() => {});
    }
  }
}

export function waitForFrame(layer: Layer, at: number, bank: MediaBank) {
  const media = bank.get(layer.id);
  if (!(media instanceof HTMLVideoElement) || !activeLayer(layer, at) || !media.seeking) return Promise.resolve();
  return new Promise<void>(resolve => {
    const done = () => { clearTimeout(timeout); media.removeEventListener("seeked", done); resolve(); };
    const timeout = setTimeout(done, 1200);
    media.addEventListener("seeked", done, { once: true });
  });
}
