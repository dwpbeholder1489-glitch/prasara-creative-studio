export type MediaPreview = { duration: number; peaks?: number[]; frames?: string[] };

function waitForVideo(media: HTMLVideoElement, event: "loadeddata" | "seeked", signal: AbortSignal) {
  return new Promise<boolean>(resolve => {
    const finish = (ok: boolean) => {
      clearTimeout(timer);
      media.removeEventListener(event, ready);
      media.removeEventListener("error", fail);
      signal.removeEventListener("abort", fail);
      resolve(ok);
    };
    const ready = () => finish(true);
    const fail = () => finish(false);
    const timer = setTimeout(fail, 2500);
    if (signal.aborted) { fail(); return; }
    media.addEventListener(event, ready, { once: true });
    media.addEventListener("error", fail, { once: true });
    signal.addEventListener("abort", fail, { once: true });
  });
}

async function framesForVideo(url: string, signal: AbortSignal): Promise<MediaPreview | undefined> {
  const media = document.createElement("video");
  media.preload = "auto";
  media.muted = true;
  media.playsInline = true;
  media.src = url;
  try {
    if (!await waitForVideo(media, "loadeddata", signal) || !Number.isFinite(media.duration) || media.duration <= 0) return;
    const canvas = document.createElement("canvas");
    canvas.width = 112;
    canvas.height = 63;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const frames: string[] = [];
    for (let i = 0; i < 8 && !signal.aborted; i++) {
      media.currentTime = Math.min(media.duration - 0.001, (i + 0.4) / 8 * media.duration);
      if (media.seeking && !await waitForVideo(media, "seeked", signal)) break;
      const scale = Math.max(canvas.width / media.videoWidth, canvas.height / media.videoHeight);
      const w = media.videoWidth * scale;
      const h = media.videoHeight * scale;
      ctx.drawImage(media, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      frames.push(canvas.toDataURL("image/jpeg", 0.62));
    }
    return { duration: media.duration, frames };
  } finally {
    media.removeAttribute("src");
    media.load();
  }
}

async function peaksForAudio(blob: Blob, signal: AbortSignal): Promise<MediaPreview | undefined> {
  if (typeof OfflineAudioContext === "undefined" || signal.aborted) return;
  const context = new OfflineAudioContext(1, 1, 22050);
  const audio = await context.decodeAudioData(await blob.arrayBuffer());
  if (signal.aborted) return;
  const samples = audio.getChannelData(0);
  const bars = Math.min(220, samples.length);
  const stride = Math.max(1, Math.floor(samples.length / bars));
  const peaks = Array.from({ length: bars }, (_, index) => {
    let peak = 0;
    const end = Math.min(samples.length, (index + 1) * stride);
    for (let cursor = index * stride; cursor < end; cursor++) peak = Math.max(peak, Math.abs(samples[cursor]));
    return peak;
  });
  return { duration: audio.duration, peaks };
}

export function buildMediaPreview(kind: string, url: string, blob: Blob, signal: AbortSignal) {
  if (kind === "video") return framesForVideo(url, signal);
  if (kind === "audio") return peaksForAudio(blob, signal);
  return Promise.resolve(undefined);
}
