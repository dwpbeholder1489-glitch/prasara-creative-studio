export const ratios = { "16:9": [1280, 720], "9:16": [720, 1280], "1:1": [1080, 1080] } as const;
export const formats = { video: "Video", photo: "Foto", design: "Desain", content: "Konten", campaign: "Kampanye", custom: "Kustom" } as const;
export type Format = keyof typeof formats;
export type Ratio = keyof typeof ratios;
export type LayerKind = "text" | "shape" | "image" | "video" | "audio";
export type Transform = { x: number; y: number; w: number; h: number; opacity: number; rotation: number };
export type Keyframe = { at: number; x: number; y: number; opacity: number };
export type Layer = Transform & {
  id: string; kind: LayerKind; name: string; asset?: string; text: string;
  color: string; fontSize: number; start: number; end: number; offset: number;
  hidden: boolean; locked: boolean; filter: "none" | "gray" | "sepia";
  keyframes: Keyframe[];
};
export type Document = { version: 1; ratio: Ratio; format: Format; duration: number; background: string; layers: Layer[] };
export const maxDuration = 120;
export const minimumClip = 0.1;
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const layers = new Set<LayerKind>(["text", "shape", "image", "video", "audio"]);

export function blank(format: Format = "custom", ratio: Ratio = "16:9"): Document {
  return { version: 1, ratio, format, duration: 30, background: "#132624", layers: [] };
}

export function readDocument(value: unknown): Document {
  if (!value || typeof value !== "object") return blank();
  const data = value as Partial<Document>;
  if (data.version !== 1 || !data.ratio || !Object.hasOwn(ratios, data.ratio) ||
      !data.format || !Object.hasOwn(formats, data.format) || !Array.isArray(data.layers)) return blank();
  const duration = Number.isFinite(data.duration) ? clamp(data.duration!, 1, maxDuration) : 30;
  return {
    version: 1, ratio: data.ratio, format: data.format, duration,
    background: validColor(data.background) ? data.background : "#132624",
    layers: data.layers.slice(0, 60).flatMap((layer) => cleanLayer(layer, duration) ?? []),
  };
}

function validColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function cleanLayer(layer: Layer, duration: number): Layer | null {
  if (!layer || !layers.has(layer.kind) || typeof layer.id !== "string" || !uuid.test(layer.id)) return null;
  const validAsset = typeof layer.asset === "string" && uuid.test(layer.asset);
  if (["image", "video", "audio"].includes(layer.kind) && !validAsset) return null;

  const number = (value: number, fallback: number, min: number, max: number) =>
    Number.isFinite(value) ? clamp(value, min, max) : fallback;
  const start = number(layer.start, 0, 0, duration - minimumClip);
  const keyframes = (Array.isArray(layer.keyframes) ? layer.keyframes : []).slice(0, 60)
    .filter(frame => frame && Number.isFinite(frame.at))
    .map(frame => ({
      at: number(frame.at, 0, 0, maxDuration * 2),
      x: number(frame.x, 0.5, 0, 1),
      y: number(frame.y, 0.5, 0, 1),
      opacity: number(frame.opacity, 1, 0, 1),
    }));
  return makeLayer(layer.kind, duration, {
    id: layer.id,
    asset: validAsset ? layer.asset : undefined,
    name: typeof layer.name === "string" ? layer.name.slice(0, 180) : layer.kind,
    text: typeof layer.text === "string" ? layer.text.slice(0, 400) : "",
    color: validColor(layer.color) ? layer.color : "#ffffff",
    fontSize: number(layer.fontSize, 0.07, 0.01, 0.35),
    x: number(layer.x, 0.5, 0, 1),
    y: number(layer.y, 0.5, 0, 1),
    w: number(layer.w, 0.65, 0.01, 2),
    h: number(layer.h, 0.26, 0.01, 2),
    rotation: number(layer.rotation, 0, -360, 360),
    opacity: number(layer.opacity, 1, 0, 1),
    start,
    end: number(layer.end, duration, start + minimumClip, duration),
    offset: number(layer.offset, 0, 0, maxDuration),
    hidden: layer.hidden === true,
    locked: layer.locked === true,
    filter: layer.filter === "gray" || layer.filter === "sepia" ? layer.filter : "none",
    keyframes,
  });
}

export function makeLayer(kind: LayerKind, duration: number, options: Partial<Layer> = {}): Layer {
  const base: Layer = {
    id: crypto.randomUUID(), kind, name: kind === "text" ? "Teks" : "Bentuk",
    text: "Judul Anda", color: kind === "shape" ? "#11a775" : "#ffffff", fontSize: 0.07,
    x: 0.5, y: 0.5, w: 0.65, h: 0.26, opacity: 1, rotation: 0,
    start: 0, end: duration, offset: 0, hidden: false, locked: false, filter: "none", keyframes: [],
  };
  return { ...base, ...options };
}

export function interpolate(layer: Layer, time: number) {
  if (!layer.keyframes.length) return layer;
  const frames = [...layer.keyframes].sort((a, b) => a.at - b.at);
  const local = time - layer.start + layer.offset;
  const next = frames.findIndex((frame) => frame.at >= local);
  if (next === 0) return { ...layer, ...frames[0] };
  if (next === -1) return { ...layer, ...frames.at(-1)! };
  const a = frames[next - 1];
  const b = frames[next];
  const t = (local - a.at) / (b.at - a.at);
  return { ...layer, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, opacity: a.opacity + (b.opacity - a.opacity) * t };
}

export function splitLayer(layer: Layer, at: number): [Layer, Layer] {
  return [{ ...layer, end: at }, { ...layer, id: crypto.randomUUID(), start: at, offset: layer.offset + at - layer.start }];
}

export const activeLayer = (layer: Layer, at: number) => !layer.hidden && at >= layer.start && at < layer.end;
export const timecode = (time: number) => `${String(Math.floor(time / 60)).padStart(2, "0")}:${(time % 60).toFixed(2).padStart(5, "0")}`;
