export const ratios = { "16:9": [1280, 720], "9:16": [720, 1280], "1:1": [1080, 1080] } as const;
export const formats = { video: "Video", photo: "Foto", design: "Desain", content: "Konten", campaign: "Kampanye", custom: "Kustom" } as const;
export type Format = keyof typeof formats;
export type Ratio = keyof typeof ratios;
export type LayerKind = "text" | "shape" | "image" | "video" | "audio";
export type Transform = { x: number; y: number; w: number; h: number; opacity: number; rotation: number };
export const fonts = ["Inter", "Arial", "Georgia", "Courier"] as const;
export const entrances = ["none", "fade", "slide", "zoom"] as const;
export const loops = ["none", "pulse", "float", "spin"] as const;
export const transitions = ["none", "dissolve", "wipe"] as const;
export const shapes = ["rect", "ellipse", "diamond", "line"] as const;
export const alignments = ["left", "center", "right"] as const;
export type Keyframe = { at: number; x: number; y: number; opacity: number };
export type Layer = Transform & {
  id: string; kind: LayerKind; name: string; asset?: string; text: string;
  color: string; fontSize: number; start: number; end: number; offset: number;
  hidden: boolean; locked: boolean; filter: "none" | "gray" | "sepia";
  keyframes: Keyframe[];
  shape: typeof shapes[number]; font: typeof fonts[number]; weight: 400 | 700;
  align: typeof alignments[number]; tracking: number;
  speed: number; volume: number;
  enter: typeof entrances[number]; exit: typeof entrances[number]; loop: typeof loops[number];
  transition: typeof transitions[number]; motionTime: number;
  brightness: number; contrast: number; saturation: number; blur: number;
};
export type Document = { version: 1; ratio: Ratio; format: Format; duration: number; background: string; layers: Layer[]; assetIds: string[] };
export const maxDuration = 120;
export const minimumClip = 0.1;
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const layers = new Set<LayerKind>(["text", "shape", "image", "video", "audio"]);

export function blank(format: Format = "custom", ratio: Ratio = "16:9"): Document {
  return { version: 1, ratio, format, duration: 30, background: "#132624", layers: [], assetIds: [] };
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
    assetIds: Array.isArray(data.assetIds) ? [...new Set(data.assetIds.filter(id => typeof id === "string" && uuid.test(id)))].slice(0, 200) : [],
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
      at: number(frame.at, 0, 0, maxDuration * 4),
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
    offset: number(layer.offset, 0, 0, maxDuration * 4),
    hidden: layer.hidden === true,
    locked: layer.locked === true,
    filter: layer.filter === "gray" || layer.filter === "sepia" ? layer.filter : "none",
    keyframes,
    shape: shapes.includes(layer.shape) ? layer.shape : "rect",
    font: fonts.includes(layer.font) ? layer.font : "Inter",
    align: alignments.includes(layer.align) ? layer.align : "center",
    weight: layer.weight === 400 ? 400 : 700,
    tracking: number(layer.tracking, 0, 0, 20),
    speed: number(layer.speed, 1, 0.25, 4),
    volume: number(layer.volume, 1, 0, 1),
    enter: entrances.includes(layer.enter) ? layer.enter : "none",
    exit: entrances.includes(layer.exit) ? layer.exit : "none",
    loop: loops.includes(layer.loop) ? layer.loop : "none",
    transition: transitions.includes(layer.transition) ? layer.transition : "none",
    motionTime: number(layer.motionTime, 0.5, 0.1, 3),
    brightness: number(layer.brightness, 100, 0, 200),
    contrast: number(layer.contrast, 100, 0, 200),
    saturation: number(layer.saturation, 100, 0, 250),
    blur: number(layer.blur, 0, 0, 16),
  });
}

export function makeLayer(kind: LayerKind, duration: number, options: Partial<Layer> = {}): Layer {
  const base: Layer = {
    id: crypto.randomUUID(), kind, name: kind === "text" ? "Teks" : "Bentuk",
    text: "Judul Anda", color: kind === "shape" ? "#11a775" : "#ffffff", fontSize: 0.07,
    x: 0.5, y: 0.5, w: 0.65, h: 0.26, opacity: 1, rotation: 0,
    start: 0, end: duration, offset: 0, hidden: false, locked: false, filter: "none", keyframes: [],
    shape: "rect", font: "Inter", weight: 700, align: "center", tracking: 0,
    speed: 1, volume: 1, enter: "none", exit: "none", loop: "none", transition: "none",
    motionTime: 0.5, brightness: 100, contrast: 100, saturation: 100, blur: 0,
  };
  return { ...base, ...options };
}

export function interpolate(layer: Layer, time: number) {
  if (!layer.keyframes.length) return layer;
  const frames = [...layer.keyframes].sort((a, b) => a.at - b.at);
  const local = sourceTime(layer, time);
  const next = frames.findIndex((frame) => frame.at >= local);
  if (next === 0) return { ...layer, ...frames[0] };
  if (next === -1) return { ...layer, ...frames.at(-1)! };
  const a = frames[next - 1];
  const b = frames[next];
  const t = (local - a.at) / (b.at - a.at);
  return { ...layer, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, opacity: a.opacity + (b.opacity - a.opacity) * t };
}

export function splitLayer(layer: Layer, at: number): [Layer, Layer] {
  return [
    { ...layer, end: at, exit: "none" },
    { ...layer, id: crypto.randomUUID(), start: at, offset: sourceTime(layer, at), enter: "none", transition: "none" },
  ];
}

export const activeLayer = (layer: Layer, at: number) => !layer.hidden && at >= layer.start && at < layer.end;
export const timecode = (time: number) => `${String(Math.floor(time / 60)).padStart(2, "0")}:${(time % 60).toFixed(2).padStart(5, "0")}`;

export const sourceTime = (layer: Layer, time: number) => layer.offset + (time - layer.start) * layer.speed;
export const timelineTime = (layer: Layer, source: number) => layer.start + (source - layer.offset) / layer.speed;

export function trimLayer(layer: Layer, edge: "start" | "end", target: number, duration: number): Partial<Layer> {
  if (edge === "end") return { end: clamp(target, layer.start + minimumClip, duration) };
  const hasSourceTime = layer.kind === "video" || layer.kind === "audio";
  const minimum = hasSourceTime ? Math.max(0, layer.start - layer.offset / layer.speed) : 0;
  const start = clamp(target, minimum, layer.end - minimumClip);
  return { start, offset: Math.max(0, sourceTime(layer, start)) };
}

export function snapTime(target: number, anchors: number[], threshold: number) {
  const nearest = anchors.reduce((best, next) => Math.abs(next - target) < Math.abs(best - target) ? next : best, target + threshold * 2);
  return Math.abs(nearest - target) <= threshold ? nearest : target;
}

export function visualAt(item: Layer, at: number) {
  const layer = interpolate(item, at);
  const length = Math.min(layer.motionTime, (layer.end - layer.start) / 2);
  const enter = clamp((at - layer.start) / length, 0, 1);
  const exit = clamp((layer.end - at) / length, 0, 1);
  const phase = sourceTime(layer, at) / layer.motionTime * Math.PI * 2;

  let { x, y, opacity, rotation } = layer;
  let scale = 1;
  if (layer.enter === "fade" || layer.transition === "dissolve") opacity *= enter;
  if (layer.exit === "fade") opacity *= exit;
  if (layer.enter === "slide") x -= (1 - enter) * 0.22;
  if (layer.exit === "slide") x += (1 - exit) * 0.22;
  if (layer.enter === "zoom") scale *= 0.68 + enter * 0.32;
  if (layer.exit === "zoom") scale *= 0.68 + exit * 0.32;
  if (layer.loop === "pulse") scale *= 1 + 0.055 * Math.sin(phase);
  if (layer.loop === "float") y += 0.026 * Math.sin(phase);
  if (layer.loop === "spin") rotation += phase * 180 / Math.PI;
  return { ...layer, x, y, opacity, rotation, w: layer.w * scale, h: layer.h * scale, wipe: layer.transition === "wipe" ? enter : 1 };
}
