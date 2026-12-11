import { ratios, type Document } from "./document";
import { drawFrame, syncMedia, waitForFrame, type MediaBank } from "./render";

export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name.replace(/[\\/:*?"<>|]/g, "-");
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function makeCanvas(doc: Document) {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = ratios[doc.ratio];
  return canvas;
}

export async function exportImage(doc: Document, time: number, bank: MediaBank, name: string) {
  const canvas = makeCanvas(doc);
  syncMedia(doc, time, bank, false);
  await Promise.all(doc.layers.map(layer => waitForFrame(layer, time, bank)));
  drawFrame(canvas, doc, time, bank);
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("PNG gagal dibuat.");
  saveFile(blob, `${name}.png`);
}

export function videoFormat() {
  if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) return null;
  return ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"]
    .find(type => MediaRecorder.isTypeSupported(type)) ?? null;
}

export async function exportVideo(doc: Document, bank: MediaBank, name: string, mimeType: string, signal: AbortSignal, onProgress: (n: number) => void) {
  const canvas = makeCanvas(doc);
  const stream = canvas.captureStream(30);
  const audio = doc.layers.some(layer => !layer.hidden && (layer.kind === "audio" || layer.kind === "video")) ? new AudioContext() : null;
  const exports: MediaBank = new Map();
  let recorder: MediaRecorder | undefined;
  let frame = 0;
  try {
    const destination = audio?.createMediaStreamDestination();
    if (audio && destination) {
      for (const track of destination.stream.getAudioTracks()) stream.addTrack(track);
      await audio.resume();
    }
    const tasks: Promise<void>[] = [];
    for (const [id, element] of bank) {
      if (!(element instanceof HTMLMediaElement)) {
        exports.set(id, element);
        continue;
      }
      const clone = element.cloneNode(true) as HTMLMediaElement;
      clone.volume = element.volume;
      clone.preload = "auto";
      if (clone instanceof HTMLVideoElement) clone.playsInline = true;
      if (audio && destination) audio.createMediaElementSource(clone).connect(destination);
      exports.set(id, clone);
      if (clone.readyState < 2) tasks.push(new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Media ekspor gagal dimuat.")), 8000);
        clone.addEventListener("loadeddata", () => { clearTimeout(timer); resolve(); }, { once: true });
        clone.addEventListener("error", () => { clearTimeout(timer); reject(new Error("Format media tidak dapat diputar.")); }, { once: true });
        clone.load();
      }));
    }
    await Promise.all(tasks);
    if (signal.aborted) return;
    syncMedia(doc, 0, exports, false);
    await Promise.all(doc.layers.map(layer => waitForFrame(layer, 0, exports)));
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5_000_000 });
    const chunks: BlobPart[] = [];
    const result = new Promise<Blob>((resolve, reject) => {
      recorder!.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder!.onerror = () => reject(new Error("Browser gagal merekam video."));
      recorder!.onstop = () => resolve(new Blob(chunks, { type: recorder!.mimeType }));
    });

    drawFrame(canvas, doc, 0, exports);
    recorder.start(1000);
    const start = performance.now();
    const tick = (now: number) => {
      const time = Math.min(doc.duration, (now - start) / 1000);
      if (signal.aborted || time >= doc.duration) {
        if (recorder?.state === "recording") recorder.stop();
        return;
      }
      syncMedia(doc, time, exports, true);
      drawFrame(canvas, doc, time, exports);
      onProgress(Math.floor(time / doc.duration * 100));
      frame = requestAnimationFrame(tick);
    };
    syncMedia(doc, 0, exports, true);
    frame = requestAnimationFrame(tick);
    const blob = await result;
    if (!signal.aborted) {
      if (!blob.size) throw new Error("Enkoder browser tidak menghasilkan video. Coba ekspor menggunakan browser lain.");
      saveFile(blob, `${name}.${mimeType.includes("mp4") ? "mp4" : "webm"}`);
    }
  } finally {
    cancelAnimationFrame(frame);
    if (recorder?.state === "recording") recorder.stop();
    for (const element of exports.values()) if (element instanceof HTMLMediaElement) element.pause();
    for (const track of stream.getTracks()) track.stop();
    if (audio) await audio.close();
  }
}
