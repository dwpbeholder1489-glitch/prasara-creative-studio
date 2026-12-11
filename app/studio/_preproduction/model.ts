export const productionModes = ["manual", "semi", "automatic"] as const;
export const productionPresets = ["clean", "story", "dynamic"] as const;
export const assetKinds = ["image", "video", "audio"] as const;
export const assetRoles = ["reference", "visual", "character", "environment", "audio"] as const;

export type ProductionMode = typeof productionModes[number];
export type ProductionPreset = typeof productionPresets[number];
export type AssetKind = typeof assetKinds[number];
export type AssetRole = typeof assetRoles[number];
export type AssetRef = { id: string; kind: AssetKind; role: AssetRole; label: string };
export type Shot = { id: string; title: string; framing: string; camera: string; duration: number; notes: string };
export type Brief = { title: string; objective: string; audience: string; message: string; tone: string; notes: string };
export type Scene = {
  id: string; title: string; duration: number; sourceOffset?: number;
  script: string; visual: string; voiceover: string; action: string; notes: string;
  characters: string; expression: string; environment: string; lighting: string;
  camera: string; animation: string; motion: string; effect: string; transition: string;
  text: string; audio?: string; assets: AssetRef[]; shots: Shot[]; manualOverride: boolean;
};
export type Blueprint = { version: 1; mode: ProductionMode; preset: ProductionPreset; brief: Brief; scenes: Scene[] };
export type Issue = { severity: "error" | "warning"; code: string; message: string; sceneId?: string };
export type ValidationOptions = { sceneId?: string; assetIds?: ReadonlySet<string> };
export const blueprintLimits = { scenes: 60, assetsPerScene: 18, shotsPerScene: 30, duration: 120, minimumScene: 0.5 } as const;

export const briefFields = ["title", "objective", "audience", "message", "tone", "notes"] as const;
const sceneFields = ["script", "visual", "voiceover", "action", "notes", "characters", "expression", "environment",
  "lighting", "camera", "animation", "motion", "effect", "transition", "text", "audio"] as const;
export const assetIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const idPattern = /^[0-9A-Za-z_-]{1,100}$/;
const emptyBrief: Brief = { title: "", objective: "", audience: "", message: "", tone: "", notes: "" };
const round = (value: number) => Math.round(value * 1000) / 1000;

export function blankBlueprint(): Blueprint {
  return { version: 1, mode: "manual", preset: "clean", brief: { ...emptyBrief }, scenes: [] };
}
export function blankScene(title = "Adegan baru"): Scene {
  return {
    id: crypto.randomUUID(), title, duration: 5, sourceOffset: 0,
    script: "", visual: "", voiceover: "", action: "", notes: "", characters: "",
    expression: "", environment: "", lighting: "", camera: "", animation: "", motion: "",
    effect: "", transition: "", text: "", audio: "", assets: [], shots: [], manualOverride: false,
  };
}
export function blankShot(title = "Shot baru"): Shot {
  return { id: crypto.randomUUID(), title, framing: "", camera: "", duration: 0, notes: "" };
}

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const str = (value: unknown, limit = 1800) => typeof value === "string" ? value.slice(0, limit) : "";
const num = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value) ? round(Math.max(min, Math.min(max, value))) : fallback;
const choice = <T extends string>(value: unknown, values: readonly T[], fallback: T) =>
  typeof value === "string" && (values as readonly string[]).includes(value) ? value as T : fallback;
const uniqueId = (value: unknown, fallback: string, used: Set<string>) => {
  let id = typeof value === "string" && idPattern.test(value) && !used.has(value) ? value : fallback;
  while (used.has(id)) id += "_";
  used.add(id);
  return id;
};

export function readBlueprint(value: unknown): Blueprint {
  const input = record(value);
  if (input.version !== 1) return blankBlueprint();
  const briefInput = record(input.brief);
  const brief = { ...emptyBrief };
  for (const key of briefFields) brief[key] = str(briefInput[key], key === "title" ? 180 : 2400);
  const sceneIds = new Set<string>();
  const scenes = (Array.isArray(input.scenes) ? input.scenes : []).slice(0, blueprintLimits.scenes).map((raw, i): Scene => {
    const item = record(raw);
    const shotIds = new Set<string>();
    const shots = (Array.isArray(item.shots) ? item.shots : []).slice(0, blueprintLimits.shotsPerScene).map((value, j): Shot => {
      const shot = record(value);
      return { id: uniqueId(shot.id, "shot-" + (j + 1), shotIds), title: str(shot.title, 180),
        framing: str(shot.framing, 180), camera: str(shot.camera, 240), duration: num(shot.duration, 0, 0, 120), notes: str(shot.notes) };
    });
    const seenRefs = new Set<string>();
    const assets = (Array.isArray(item.assets) ? item.assets : []).slice(0, blueprintLimits.assetsPerScene).flatMap((value): AssetRef[] => {
      const ref = record(value);
      if (typeof ref.id !== "string" || !assetIdPattern.test(ref.id) || typeof ref.kind !== "string" || !(assetKinds as readonly string[]).includes(ref.kind)) return [];
      const role = choice(ref.role, assetRoles, ref.kind === "audio" ? "audio" : "visual");
      const key = ref.id + ":" + role;
      if (seenRefs.has(key)) return [];
      seenRefs.add(key);
      return [{ id: ref.id, kind: ref.kind as AssetKind, role, label: str(ref.label, 180) }];
    });
    const scene: Scene = {
      id: uniqueId(item.id, "scene-" + (i + 1), sceneIds),
      title: str(item.title, 180), duration: num(item.duration, 5, 0, blueprintLimits.duration),
      sourceOffset: num(item.sourceOffset, 0, 0, 480), script: "", visual: "", voiceover: "", action: "",
      notes: "", characters: "", expression: "", environment: "", lighting: "", camera: "", animation: "",
      motion: "", effect: "", transition: "", text: "", audio: "", assets, shots, manualOverride: item.manualOverride === true,
    };
    for (const key of sceneFields) scene[key] = str(item[key], key === "script" ? 12000 : 1800);
    return scene;
  });
  return { version: 1, mode: choice(input.mode, productionModes, "manual"), preset: choice(input.preset, productionPresets, "clean"), brief, scenes };
}

export function validateBlueprint(blueprint: Blueprint, options: ValidationOptions = {}): Issue[] {
  const issues: Issue[] = [];
  const add = (severity: Issue["severity"], code: string, message: string, sceneId?: string) =>
    issues.push({ severity, code, message, ...(sceneId ? { sceneId } : {}) });
  if (!blueprint.scenes.length) add("error", "no-scenes", "Tambahkan minimal satu adegan.");
  if (blueprint.scenes.length > blueprintLimits.scenes) add("error", "too-many-scenes", "Maksimal 60 adegan per blueprint.");
  if (options.sceneId && !blueprint.scenes.some(scene => scene.id === options.sceneId)) add("error", "scene-missing", "Adegan yang dipilih tidak ditemukan.");
  if (!blueprint.brief.title.trim()) add("warning", "no-brief-title", "Judul creative brief belum diisi.");
  const total = blueprint.scenes.reduce((sum, scene) => sum + scene.duration, 0);
  if (!Number.isFinite(total) || round(total) > blueprintLimits.duration) add("error", "duration-limit", "Total komposisi maksimal 120 detik di editor saat ini.");
  const sceneIds = new Set<string>();
  for (const scene of blueprint.scenes) {
    if (sceneIds.has(scene.id)) add("error", "duplicate-id", "ID adegan ganda. Muat ulang blueprint sebelum melanjutkan.", scene.id);
    sceneIds.add(scene.id);
    if (!Number.isFinite(scene.duration) || scene.duration < blueprintLimits.minimumScene || scene.duration > blueprintLimits.duration)
      add("error", "scene-duration", "Durasi adegan minimal 0,5 detik dan maksimal 120 detik.", scene.id);
    if (options.sceneId && scene.id !== options.sceneId) continue;
    if (!scene.title.trim()) add("warning", "no-scene-title", "Judul adegan belum diisi.", scene.id);
    if (scene.assets.length > blueprintLimits.assetsPerScene) add("error", "too-many-assets", "Maksimal 18 aset per adegan.", scene.id);
    if (options.assetIds) {
      for (const ref of scene.assets) if (!options.assetIds.has(ref.id)) {
        add("error", "asset-missing", "Aset tidak tersedia di workspace: " + (ref.label || ref.id), scene.id);
      }
    }
    if (round(scene.shots.reduce((sum, shot) => sum + shot.duration, 0)) > scene.duration)
      add("warning", "shots-too-long", "Durasi shot melebihi adegan; potong shot atau tambah durasi adegan.", scene.id);
    if (!scene.assets.some(ref => ref.role !== "reference") && !scene.text.trim()) {
      add("warning", "scene-empty", "Belum ada media produksi atau teks layar pada adegan ini.", scene.id);
    }
    if (scene.expression.trim() || scene.characters.trim() || scene.environment.trim() || scene.lighting.trim())
      add("warning", "direction-only", "Karakter, ekspresi, lingkungan, dan cahaya tanpa aset/preset yang sesuai disimpan sebagai instruksi; tidak dibuat otomatis.", scene.id);
    if (scene.voiceover.trim() && !scene.assets.some(ref => ref.kind === "audio"))
      add("warning", "voiceover-not-rendered", "Narasi belum memiliki berkas audio. Studio tidak membuat suara sintetis.", scene.id);
  }
  return issues;
}

function copyScene(scene: Scene): Scene {
  return { ...scene, assets: scene.assets.map(ref => ({ ...ref })), shots: scene.shots.map(shot => ({ ...shot })) };
}
export function duplicateScene(blueprint: Blueprint, sceneId: string): Blueprint {
  const i = blueprint.scenes.findIndex(scene => scene.id === sceneId);
  if (i < 0 || blueprint.scenes.length >= blueprintLimits.scenes) return blueprint;
  const source = copyScene(blueprint.scenes[i]);
  const copy = { ...source, id: crypto.randomUUID(), title: (source.title || "Adegan").slice(0, 170) + " (salinan)",
    shots: source.shots.map(shot => ({ ...shot, id: crypto.randomUUID() })) };
  return { ...blueprint, scenes: [...blueprint.scenes.slice(0, i + 1), copy, ...blueprint.scenes.slice(i + 1)] };
}
export function splitScene(blueprint: Blueprint, sceneId: string, atSeconds: number): Blueprint {
  const i = blueprint.scenes.findIndex(scene => scene.id === sceneId);
  if (i < 0 || blueprint.scenes.length >= blueprintLimits.scenes || !Number.isFinite(atSeconds)) return blueprint;
  const source = blueprint.scenes[i];
  const at = round(atSeconds);
  if (at < blueprintLimits.minimumScene || round(source.duration - at) < blueprintLimits.minimumScene) return blueprint;
  const first: Scene = { ...copyScene(source), duration: at, shots: [] };
  const second: Scene = { ...copyScene(source), id: crypto.randomUUID(), duration: round(source.duration - at),
    title: (source.title || "Adegan").slice(0, 164) + " (lanjutan)", sourceOffset: round((source.sourceOffset || 0) + at), shots: [] };
  let start = 0;
  for (const shot of source.shots) {
    if (shot.duration <= 0) {
      (start < at ? first.shots : second.shots).push({ ...shot });
      continue;
    }
    const end = round(start + shot.duration);
    const left = round(Math.min(end, at) - start);
    const right = round(end - Math.max(start, at));
    if (left > 0) first.shots.push({ ...shot, duration: left });
    if (right > 0) second.shots.push({ ...shot, duration: right, id: left > 0 ? crypto.randomUUID() : shot.id });
    start = end;
  }
  return { ...blueprint, scenes: [...blueprint.scenes.slice(0, i), first, second, ...blueprint.scenes.slice(i + 1)] };
}
export function moveScene(blueprint: Blueprint, sceneId: string, toIndex: number): Blueprint {
  const i = blueprint.scenes.findIndex(scene => scene.id === sceneId);
  if (i < 0 || !Number.isFinite(toIndex)) return blueprint;
  const target = Math.max(0, Math.min(blueprint.scenes.length - 1, Math.trunc(toIndex)));
  if (i === target) return blueprint;
  const scenes = [...blueprint.scenes];
  scenes.splice(target, 0, scenes.splice(i, 1)[0]);
  return { ...blueprint, scenes };
}

