import { blank, makeLayer, maxDuration, minimumClip, type Document, type Layer } from "../_editor/document";
import {
  assetIdPattern, blueprintLimits, validateBlueprint, type AssetKind, type AssetRef, type AssetRole, type Blueprint,
  type Issue, type ProductionPreset, type Scene, type Shot,
} from "./model";

export type BuildAsset = { id: string; name: string; mime_type: string };
export type BuildEntry = { sceneId: string; baseline: Layer };
export type BuildManifest = { version: 1; duration: number; entries: Record<string, BuildEntry> };
export type BuildOptions = { sceneId?: string; assets?: readonly BuildAsset[]; manifest?: unknown };
export type BuildResult = { document: Document; manifest: BuildManifest; issues: Issue[]; built: number; preserved: number; assigned: number };
export type TimedScene = { scene: Scene; start: number; end: number };
export type TimedShot = Shot & { sceneId: string; sceneTitle: string; number: number; start: number; end: number };
export const buildCapabilities = {
  ready: ["Media aset", "Teks dan grafis 2D", "Keyframe posisi/opasitas", "Transisi, gerak dan efek bawaan editor"],
  planned: ["Rig/ekspresi karakter 3D", "Kamera dan lighting 3D", "Pembuatan aset atau voice-over otomatis"],
} as const;

const safeDuration = (n: number) => Number.isFinite(n) ? Math.max(0, n) : 0;
const round = (n: number) => Math.round(n * 1000) / 1000;
const fold = (text: string) => text.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const stop = new Set(["audio", "music", "musik", "visual", "gambar", "video", "foto", "adegan", "scene", "shot", "untuk", "dengan", "yang", "the", "for", "dan", "and", "media", "file", "stock", "jpg", "jpeg", "png", "webp", "mp4", "mp3", "wav", "webm"]);
const tokens = (value: string) => fold(value).split(" ").filter(word => word.length >= 3 && !stop.has(word) && !/^\d+$/.test(word));
const type = (asset: BuildAsset): AssetKind | undefined => {
  const mime = asset.mime_type.toLowerCase();
  return mime.startsWith("image/") ? "image" : mime.startsWith("video/") ? "video" : mime.startsWith("audio/") ? "audio" : undefined;
};

export function sceneTimeline(blueprint: Blueprint): TimedScene[] {
  let at = 0;
  return blueprint.scenes.map(scene => {
    const start = at;
    at = round(at + safeDuration(scene.duration));
    return { scene, start, end: at };
  });
}

export function createShotList(blueprint: Blueprint): TimedShot[] {
  return sceneTimeline(blueprint).flatMap(({ scene, start, end }) => {
    const shots: Shot[] = scene.shots.length ? scene.shots : [{
      id: scene.id + "-overview", title: scene.title, framing: "", camera: scene.camera, duration: scene.duration,
      notes: scene.visual || scene.action || scene.notes,
    }];
    let at = start;
    const declared = shots.reduce((sum, shot) => sum + safeDuration(shot.duration), 0);
    const unassigned = shots.filter(shot => shot.duration <= 0).length;
    return shots.map((shot, i): TimedShot => {
      const from = at;
      const duration = shot.duration > 0 ? shot.duration : Math.max(0, end - start - declared) / Math.max(unassigned, 1);
      at = Math.min(end, round(at + duration));
      return { ...shot, camera: shot.camera || scene.camera, sceneId: scene.id, sceneTitle: scene.title, number: i + 1,
        start: from, end: at, duration: round(at - from) };
    });
  });
}

function rankedAsset(assets: readonly BuildAsset[], value: string, role: AssetRole, used: ReadonlySet<string>): BuildAsset | undefined {
  const target = new Set(tokens(value));
  if (!target.size) return;
  const scored = assets.flatMap(asset => {
    const kind = type(asset);
    if (!kind || !assetIdPattern.test(asset.id) || used.has(asset.id) || (role === "audio" ? kind !== "audio" : kind === "audio")) return [];
    const words = [...new Set(tokens(asset.name))];
    if (!words.length) return [];
    const matches = words.filter(word => target.has(word)).length;
    if (!matches) return [];
    const score = matches * 100 + Math.round(matches / words.length * 25);
    return [{ asset, score }];
  });
  scored.sort((a, b) => b.score - a.score || (a.asset.id < b.asset.id ? -1 : a.asset.id === b.asset.id ? 0 : 1));
  // Explicit ambiguity threshold: if two assets score equally, leave selection to the user.
  return scored.length && scored[0].score !== scored[1]?.score ? scored[0].asset : undefined;
}

export function autoAssignAssets(blueprint: Blueprint, assets: readonly BuildAsset[], sceneId?: string): Blueprint {
  let changed = false;
  const scenes = blueprint.scenes.map(scene => {
    if (scene.manualOverride || (sceneId && scene.id !== sceneId)) return scene;
    const references = [...scene.assets];
    const used = new Set(scene.assets.map(asset => asset.id));
    const requests: [AssetRole, string][] = [
      ["environment", scene.environment], ["character", scene.characters], ["audio", scene.audio || scene.voiceover],
      ["visual", [scene.title, scene.visual, scene.action].join(" ")],
    ];
    for (const [role, value] of requests) {
      if (references.length >= blueprintLimits.assetsPerScene || references.some(ref => ref.role === role)) continue;
      const match = rankedAsset(assets, value, role, used);
      if (!match) continue;
      references.push({ id: match.id, kind: type(match)!, role, label: match.name.slice(0, 180) });
      used.add(match.id);
    }
    if (references.length === scene.assets.length) return scene;
    changed = true;
    return { ...scene, assets: references };
  });
  return changed ? { ...blueprint, scenes } : blueprint;
}

// Stable editor UUIDs: serialize renderer-independent scene/slot keys to four
// independently seeded FNV-style words; mark UUID version/variant. No randomness.
function stableId(scene: string, slot: string): string {
  const name = "prasara-phase04:" + JSON.stringify([scene, slot]);
  const words = [0x811c9dc5, 0x9e3779b1, 0x85ebca77, 0xc2b2ae3d].map((seed, i) => {
    let hash = seed;
    for (let p = 0; p < name.length; p++) hash = Math.imul(hash ^ (name.charCodeAt(p) + i * 29), 0x01000193);
    return (hash >>> 0).toString(16).padStart(8, "0");
  }).join("");
  return words.slice(0, 8) + "-" + words.slice(8, 12) + "-5" + words.slice(13, 16) + "-8" +
    words.slice(17, 20) + "-" + words.slice(20, 32);
}

// Editor JSON passes through Supabase JSONB, where object field order can differ.
function canonical(value: unknown): string {
  if (value === undefined) return "null";
  if (!value || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  const object = value as Record<string, unknown>;
  return "{" + Object.keys(object).filter(key => object[key] !== undefined).sort()
    .map(key => JSON.stringify(key) + ":" + canonical(object[key])).join(",") + "}";
}

export function readBuildManifest(value: unknown): BuildManifest {
  const input = value && typeof value === "object" ? value as Partial<BuildManifest> : {};
  const entries: Record<string, BuildEntry> = {};
  if (input.version === 1 && input.entries && typeof input.entries === "object" && !Array.isArray(input.entries)) {
    for (const [id, entry] of Object.entries(input.entries).slice(0, 3000)) {
      if (!assetIdPattern.test(id) || !entry || typeof entry.sceneId !== "string" || entry.sceneId.length > 100 ||
        !entry.baseline || entry.baseline.id !== id) continue;
      entries[id] = entry;
    }
  }
  return { version: 1, duration: typeof input.duration === "number" && Number.isFinite(input.duration) ? input.duration : 30, entries };
}

const presets: Record<ProductionPreset, { color: string; motion: Layer["enter"]; accent: string }> = {
  clean: { color: "#122321", motion: "none", accent: "#24c18c" },
  story: { color: "#192b26", motion: "fade", accent: "#24c18c" },
  dynamic: { color: "#102d27", motion: "slide", accent: "#24c18c" },
};
function transition(value: string): Layer["transition"] {
  const v = fold(value);
  if (/\b(dissolve|fade|pudar)\b/.test(v)) return "dissolve";
  if (/\b(wipe|sapu)\b/.test(v)) return "wipe";
  return "none";
}
function direction(scene: Scene, preset: ProductionPreset | undefined): Partial<Layer> {
  const animation = fold(scene.animation || "");
  const motion = fold(scene.motion || "");
  const camera = fold(scene.camera || "");
  const effect = fold(scene.effect || "");
  const lighting = fold(scene.lighting || "");
  const allMotion = [animation, motion, camera].join(" ");
  const enter: Layer["enter"] = /\b(slide|geser)\b/.test(allMotion) ? "slide" :
    /\b(zoom|dolly in|push in)\b/.test(allMotion) ? "zoom" : /\b(fade|pudar)\b/.test(allMotion) ? "fade" : preset ? presets[preset].motion : "none";
  const loop: Layer["loop"] = /\b(spin|putar)\b/.test(animation) ? "spin" : /\b(float|melayang)\b/.test(animation) ? "float" :
    /\b(pulse|denyut)\b/.test(animation) ? "pulse" : "none";
  return { enter, loop, transition: transition(scene.transition),
    filter: /\b(sepia|hangat|warm)\b/.test(effect + " " + lighting) ? "sepia" : /\b(gray|grayscale|monokrom|hitam putih)\b/.test(effect) ? "gray" : "none",
    blur: /\b(blur|kabur)\b/.test(effect) ? 4 : 0,
    contrast: /\b(contrast|kontras)\b/.test(effect) ? 120 : 100,
    brightness: /\b(bright|terang)\b/.test(lighting) ? 124 : /\b(dark|redup|gelap)\b/.test(lighting) ? 78 : 100,
  };
}

function generated(timed: TimedScene, blueprint: Blueprint, issues: Issue[], shotList: TimedShot[]): Layer[] {
  const { scene, start, end } = timed;
  const prefix = (scene.title.trim() || "Adegan").slice(0, 110);
  const output: Layer[] = [];
  const style = blueprint.mode === "manual" ? undefined : blueprint.preset;
  const look = direction(scene, style);
  const add = (key: string, kind: Layer["kind"], name: string, options: Partial<Layer>) => {
    const from = options.start ?? start;
    const to = options.end ?? end;
    if (to - from + 1e-7 < minimumClip) return;
    const layer = makeLayer(kind, maxDuration, { name: (prefix + " · " + name).slice(0, 180),
      id: stableId(scene.id, key), start: from, end: to, text: "", ...options });
    const activeShot = shotList.find(shot => shot.sceneId === scene.id && from >= shot.start && from < shot.end);
    const camera = fold(activeShot?.camera || scene.camera);
    const pan = /\b(pan left|pan kiri|geser kiri)\b/.test(camera) ? -0.11 : /\b(pan right|pan kanan|geser kanan)\b/.test(camera) ? 0.11 : 0;
    const tilt = /\b(tilt up|tilt atas)\b/.test(camera) ? -0.1 : /\b(tilt down|tilt bawah)\b/.test(camera) ? 0.1 : 0;
    if (layer.kind === "image" || layer.kind === "video") {
      if (pan || tilt) layer.keyframes = [{ at: layer.offset, x: layer.x, y: layer.y, opacity: layer.opacity },
        { at: round(layer.offset + to - from), x: Math.max(0, Math.min(1, layer.x + pan)), y: Math.max(0, Math.min(1, layer.y + tilt)), opacity: layer.opacity }];
      if (/\b(zoom|dolly in|push in)\b/.test(camera)) layer.enter = "zoom";
    }
    output.push(layer);
  };
  const media = scene.assets.filter(asset => asset.role !== "reference");
  const visuals = media.filter(asset => asset.role === "visual" && asset.kind !== "audio");
  const backgrounds = media.filter(asset => asset.role === "environment" && asset.kind !== "audio");
  const characters = media.filter(asset => asset.role === "character" && asset.kind !== "audio");
  const audio = media.filter(asset => asset.kind === "audio");
  if (style && !visuals.length && !backgrounds.length) {
    add("background", "shape", "Latar 2D", { shape: "rect", w: 1, h: 1, color: presets[style].color, transition: look.transition });
  }
  const addMedia = (asset: AssetRef, from: number, to: number, sequence?: number) => {
    const name = asset.label || (asset.kind === "audio" ? "Audio" : "Media");
    const offset = asset.kind !== "image" ? Math.min(480, scene.sourceOffset || 0) : 0;
    if (asset.kind === "audio") {
      add("asset-" + asset.role + ":" + asset.id, "audio", name, { asset: asset.id, start: from, end: to, offset });
    } else {
      const character = asset.role === "character";
      const secondaryPosition = sequence === undefined ? 0.5 : 0.35 + 0.3 * (sequence % 2);
      add("asset-" + asset.role + ":" + asset.id, asset.kind, name, { ...look, asset: asset.id, start: from, end: to, offset,
        x: character ? secondaryPosition : 0.5, y: character ? 0.56 : 0.5, w: character ? 0.44 : 1, h: character ? 0.7 : 1 });
    }
  };
  for (const asset of backgrounds) addMedia(asset, start, end);
  const sequence = shotList.filter(shot => shot.sceneId === scene.id && shot.duration >= minimumClip);
  if (visuals.length && scene.duration / visuals.length < minimumClip) {
    issues.push({ severity: "error", code: "visual-slot-too-short", sceneId: scene.id, message: "Tambahkan durasi agar setiap frame dapat ditampilkan." });
  }
  for (const [i, asset] of visuals.entries()) {
    const useShots = sequence.length > 0 && sequence.length === visuals.length;
    const from = useShots ? sequence[i].start : round(start + scene.duration * i / visuals.length);
    const to = useShots && i < visuals.length - 1 ? sequence[i].end : round(start + scene.duration * (i + 1) / visuals.length);
    addMedia(asset, from, to);
  }
  for (const [i, asset] of characters.entries()) addMedia(asset, start, end, i);
  for (const asset of audio) addMedia(asset, start, end);
  const onscreen = (scene.text.trim() || (style && (!visuals.length && !backgrounds.length) ? prefix : "")).slice(0, 400);
  if (onscreen) {
    const lowerThird = /\b(lower third|judul bawah|teks bawah)\b/.test(fold(scene.motion || "")) || (style === "dynamic" && !!visuals.length);
    if (lowerThird) add("motion-strip", "shape", "Grafis judul bawah",
      { shape: "rect", x: 0.5, y: 0.83, w: 0.9, h: 0.13, color: presets[blueprint.preset].accent, opacity: 0.8, enter: look.enter });
    const y = lowerThird ? 0.83 : visuals.length || backgrounds.length ? 0.8 : 0.5;
    add("screen-text", "text", "Teks layar", { text: onscreen, y, w: 0.88, h: 0.2, fontSize: 0.055, enter: look.enter, transition: look.transition,
      keyframes: look.enter === "fade" ? [{ at: 0, x: 0.5, y, opacity: 0 }, { at: Math.min(0.45, scene.duration / 2), x: 0.5, y, opacity: 1 }] : [] });
  }
  if (!output.length) issues.push({ severity: "warning", code: "no-editable-content", sceneId: scene.id,
    message: "Mode Manual memerlukan media atau teks layar untuk menghasilkan layer." });
  return output;
}

export function buildProduction(blueprint: Blueprint, current: Document = blank(), options: BuildOptions = {}): BuildResult {
  const originalManifest = readBuildManifest(options.manifest);
  const assetMap = options.assets === undefined ? undefined : new Map(options.assets.map(asset => [asset.id, asset]));
  const selected = blueprint.mode === "automatic" && options.assets ? autoAssignAssets(blueprint, options.assets, options.sceneId) : blueprint;
  const assigned = selected.scenes.reduce((sum, scene, i) => sum + scene.assets.length - blueprint.scenes[i].assets.length, 0);
  const issues = validateBlueprint(selected, { sceneId: options.sceneId, assetIds: assetMap && new Set(assetMap.keys()) });
  const unchanged = (preserved = current.layers.length): BuildResult =>
    ({ document: current, manifest: originalManifest, issues, built: 0, preserved, assigned: 0 });
  if (issues.some(issue => issue.severity === "error")) return unchanged();
  const timeline = sceneTimeline(selected);
  const shots = createShotList(selected);
  const sceneMap = new Map(selected.scenes.map(scene => [scene.id, scene]));
  const inScope = (id: string) => (!options.sceneId || options.sceneId === id) && sceneMap.get(id)?.manualOverride !== true;
  const candidate = new Map<string, { layer: Layer; sceneId: string }>();
  for (const timed of timeline) {
    if (!inScope(timed.scene.id)) {
      if (!options.sceneId || options.sceneId === timed.scene.id) issues.push({ severity: "warning", code: "manual-override", sceneId: timed.scene.id,
        message: "Manual Override aktif. Layer adegan ini tidak dibangun ulang." });
      continue;
    }
    for (const ref of timed.scene.assets) {
      if (!assetIdPattern.test(ref.id) || (assetMap && type(assetMap.get(ref.id)!) !== ref.kind))
        issues.push({ severity: "error", code: "asset-type", sceneId: timed.scene.id, message: "Tipe aset tidak cocok: " + (ref.label || ref.id) });
    }
    for (const layer of generated(timed, selected, issues, shots)) {
      if (candidate.has(layer.id)) issues.push({ severity: "error", code: "duplicate-layer", sceneId: timed.scene.id, message: "Layer ganda terdeteksi." });
      candidate.set(layer.id, { layer, sceneId: timed.scene.id });
    }
  }
  if (issues.some(issue => issue.severity === "error")) return unchanged();
  if (!candidate.size && !Object.values(originalManifest.entries).some(entry => inScope(entry.sceneId))) return unchanged();
  const order = new Map([...candidate.keys()].map((id, index) => [id, index]));
  const entries: Record<string, BuildEntry> = { ...originalManifest.entries };
  const currentIds = new Set(current.layers.map(layer => layer.id));
  const newLayers: Layer[] = [];
  let built = 0;
  let preserved = 0;
  const replaced: Layer[] = [];
  for (const layer of current.layers) {
    const baseline = originalManifest.entries[layer.id];
    const proposal = candidate.get(layer.id);
    candidate.delete(layer.id);
    if (!baseline || !inScope(baseline.sceneId) || layer.locked || canonical(baseline.baseline) !== canonical(layer)) {
      replaced.push(layer);
      preserved++;
      continue;
    }
    if (proposal) {
      replaced.push(proposal.layer);
      entries[layer.id] = { sceneId: proposal.sceneId, baseline: proposal.layer };
      built++;
    } else {
      // Untouched old output no longer specified in the current blueprint.
      delete entries[layer.id];
    }
  }
  for (const { layer, sceneId } of candidate.values()) {
    // An old tracked ID absent from the editor was deleted manually. Retain its
    // baseline (tombstone), so repeat builds don't resurrect the user's deletion.
    if (originalManifest.entries[layer.id] || currentIds.has(layer.id)) {
      preserved++;
      continue;
    }
    newLayers.push(layer);
    entries[layer.id] = { sceneId, baseline: layer };
    built++;
  }
  // Insert new outputs relative to the other generated slots, without changing
  // the relative stacking of any layers already in the editor. For example,
  // adding an onscreen caption to an existing scene places it over its image.
  const layers = [...replaced];
  for (const layer of newLayers) {
    const position = order.get(layer.id)!;
    const after = layers.findIndex(item => (order.get(item.id) ?? -1) > position);
    if (after >= 0) layers.splice(after, 0, layer);
    else {
      const before = layers.findLastIndex(item => {
        const index = order.get(item.id);
        return index !== undefined && index < position;
      });
      layers.splice(before + 1, 0, layer);
    }
  }
  if (layers.length > 60) {
    issues.push({ severity: "error", code: "layer-limit", message: "Maksimal 60 layer. Kurangi aset atau adegan sebelum membangun ulang. Tidak ada layer yang dihapus." });
    return unchanged();
  }
  let timelineEnd = timeline.at(-1)?.end || 0;
  const previousBuilt = Object.keys(originalManifest.entries).length > 0;
  const manualDuration = previousBuilt ? originalManifest.duration !== current.duration : current.layers.length > 0 || current.duration !== 30;
  if (manualDuration || options.sceneId) timelineEnd = Math.max(timelineEnd, current.duration);
  const duration = Math.max(1, timelineEnd, ...layers.map(layer => layer.end));
  const assetIds = [...new Set([...current.assetIds, ...layers.flatMap(layer => layer.asset ? [layer.asset] : [])])];
  if (assetIds.length > 200 || duration > maxDuration) {
    issues.push({ severity: "error", code: "document-limit", message: "Komposisi melebihi batas editor. Tidak ada perubahan yang diterapkan." });
    return unchanged();
  }
  // A selected scene rebuild can overlap other scenes if its new location changes.
  // Never re-time existing user work behind the user's back; surface the caveat.
  if (options.sceneId && layers.some(layer => entries[layer.id] && entries[layer.id].sceneId !== options.sceneId)) {
    issues.push({ severity: "warning", code: "scene-only-timing", sceneId: options.sceneId,
      message: "Layer adegan lain tidak dipindah. Gunakan Build All Scenes setelah mengubah urutan atau durasi." });
  }
  return { document: { ...current, duration, layers, assetIds }, manifest: { version: 1, duration: manualDuration ? originalManifest.duration : duration, entries },
    issues, built, preserved, assigned };
}

export function previewProduction(blueprint: Blueprint, assets?: readonly BuildAsset[], base?: Pick<Document, "ratio" | "format" | "background">): BuildResult {
  return buildProduction(blueprint, base ? { ...blank(base.format, base.ratio), background: base.background } : blank("video"), { assets });
}

