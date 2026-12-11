import { activeLayer, clamp, sourceTime, visualAt, type Document, type Layer } from "./document";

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
    const layer = visualAt(item, at);
    const w = layer.w * width;
    const h = layer.h * height;
    ctx.save();
    ctx.translate(layer.x * width, layer.y * height);
    ctx.rotate(layer.rotation * Math.PI / 180);
    ctx.globalAlpha = clamp(layer.opacity, 0, 1);
    const filters = [];
    if (layer.filter === "gray") filters.push("grayscale(1)");
    if (layer.filter === "sepia") filters.push("sepia(0.9)");
    if (layer.brightness !== 100) filters.push(`brightness(${layer.brightness}%)`);
    if (layer.contrast !== 100) filters.push(`contrast(${layer.contrast}%)`);
    if (layer.saturation !== 100) filters.push(`saturate(${layer.saturation}%)`);
    if (layer.blur) filters.push(`blur(${layer.blur * height / 720}px)`);
    ctx.filter = filters.join(" ") || "none";
    if (layer.wipe < 1) {
      ctx.beginPath();
      ctx.rect(-w / 2, -h / 2, w * layer.wipe, h);
      ctx.clip();
    }
    if (layer.kind === "shape") {
      ctx.fillStyle = layer.color;
      ctx.beginPath();
      switch (layer.shape) {
        case "ellipse": ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2); break;
        case "diamond":
          ctx.moveTo(0, -h / 2); ctx.lineTo(w / 2, 0); ctx.lineTo(0, h / 2); ctx.lineTo(-w / 2, 0); ctx.closePath();
          break;
        case "line": ctx.rect(-w / 2, -h / 20, w, h / 10); break;
        default: ctx.rect(-w / 2, -h / 2, w, h);
      }
      ctx.fill();
    } else if (layer.kind === "text") {
      const font = layer.fontSize * height;
      const family = layer.font === "Inter" ? '"Inter Variable", Arial, sans-serif' : layer.font === "Courier" ? '"Courier New", monospace' : layer.font;
      ctx.font = `${layer.weight} ${font}px ${family}`;
      ctx.textAlign = layer.align;
      if ("letterSpacing" in ctx) ctx.letterSpacing = `${layer.tracking * height / 720}px`;
      ctx.textBaseline = "middle";
      ctx.fillStyle = layer.color;
      const lines = layer.text.split("\n");
      lines.forEach((line, index) => ctx.fillText(line, layer.align === "left" ? -w / 2 : layer.align === "right" ? w / 2 : 0, (index - (lines.length - 1) / 2) * font * 1.2, w));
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
  const elapsed = Math.max(0, sourceTime(layer, at));
  return Number.isFinite(duration) ? Math.min(elapsed, Math.max(0, duration - 0.025)) : elapsed;
}

export function syncMedia(doc: Document, at: number, bank: MediaBank, playing: boolean, muted = false) {
  for (const layer of doc.layers) {
    const media = bank.get(layer.id);
    if (!(media instanceof HTMLMediaElement)) continue;
    const active = activeLayer(layer, at);
    if (media.playbackRate !== layer.speed) media.playbackRate = layer.speed;
    if (media.volume !== layer.volume) media.volume = layer.volume;
    if (!active || !playing) media.pause();
    if (!active || media.readyState === 0) continue;
    const time = mediaTime(layer, at, media.duration);
    const exhausted = Number.isFinite(media.duration) && sourceTime(layer, at) >= media.duration;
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
