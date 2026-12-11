import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

// App imports use Next's bundler resolution; native Node test runs add the suffix for these two modules.
registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(["./model", "../_editor/document"].includes(specifier) ? specifier + ".ts" : specifier, context);
  },
});
const {
  blankBlueprint, blankScene, blankShot, duplicateScene, moveScene, splitScene, readBlueprint, validateBlueprint,
} = await import("../app/studio/_preproduction/model.ts");
const { autoAssignAssets, buildProduction, previewProduction, createShotList, readBuildManifest } = await import("../app/studio/_preproduction/engine.ts");
const { blank, makeLayer, readDocument } = await import("../app/studio/_editor/document.ts");
const uuid = n => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const asset = (n, name, mime_type) => ({ id: uuid(n), name, mime_type });
const foto = asset(1, "Latar toko pasar.jpg", "image/jpeg");
const people = asset(2, "Budi tersenyum.png", "image/png");
const video = asset(3, "Rak minuman.mp4", "video/mp4");
const audio = asset(4, "Pengumuman penutupan.wav", "audio/wav");
const ref = (a, kind, role) => ({ id: a.id, label: a.name, kind, role });
const library = [foto, people, video, audio];
const create = (...scenes) => ({ ...blankBlueprint(), brief: { ...blankBlueprint().brief, title: "Uji produksi" }, scenes });
const byKind = (result, kind) => result.document.layers.find(layer => layer.kind === kind);

test("scene edits preserve references, duration and video offsets", () => {
  const scene = { ...blankScene("Buka"), duration: 7.5, sourceOffset: 1,
    assets: [ref(video, "video", "visual")], shots: [{ ...blankShot("Awal"), duration: 4.5 }, { ...blankShot("Akhir"), duration: 3 }] };
  const doc = create(scene, blankScene("Penutup"));
  const doubled = duplicateScene(doc, scene.id);
  assert.equal(doubled.scenes.length, 3);
  assert.notEqual(doubled.scenes[1].id, scene.id);
  assert.deepEqual(doubled.scenes[1].assets, scene.assets);
  assert.notStrictEqual(doubled.scenes[1].assets[0], scene.assets[0]);
  const split = splitScene(doc, scene.id, 3);
  assert.deepEqual(split.scenes.map(s => s.duration), [3, 4.5, 5]);
  assert.equal(split.scenes[1].sourceOffset, 4);
  assert.deepEqual(split.scenes[0].shots.map(s => s.duration), [3]);
  assert.deepEqual(split.scenes[1].shots.map(s => s.duration), [1.5, 3]);
  assert.notEqual(split.scenes[1].shots[0].id, split.scenes[0].shots[0].id);
  assert.strictEqual(splitScene(doc, scene.id, 0.01), doc);
  const reordered = moveScene(split, split.scenes[2].id, 0);
  assert.equal(reordered.scenes[0].title, "Penutup");
  const build = buildProduction(split, blank(), { assets: library });
  assert.deepEqual(build.document.layers.filter(l => l.kind === "video").map(l => l.offset), [1, 4]);
});

test("readBlueprint deterministically normalizes saved JSON and bad shape", () => {
  assert.deepEqual(readBlueprint({ version: 19 }), blankBlueprint());
  const value = create({ ...blankScene(), id: "abc" }, { ...blankScene(), id: "abc", duration: 999,
    assets: [{ id: "404", label: "Malformed", kind: "video", role: "visual" }, ref(video, "video", "visual"), ref(video, "video", "visual")] });
  const parsed = readBlueprint(value);
  assert.deepEqual(parsed, readBlueprint(value));
  assert.equal(parsed.scenes[1].duration, 120);
  assert.equal(parsed.scenes[1].assets.length, 1);
  assert.notEqual(parsed.scenes[0].id, parsed.scenes[1].id);
});

test("shot list has usable absolute times, explicit settings, and fallback only when no shot exists", () => {
  const first = { ...blankScene("A"), duration: 6, camera: "Tilt up",
    shots: [{ ...blankShot("Close-up"), duration: 2, framing: "CU" }, blankShot("Establishing")] };
  const result = createShotList(create(first, { ...blankScene("B"), duration: 3 }));
  assert.deepEqual(result.map(s => [s.title, s.start, s.end, s.duration]), [["Close-up", 0, 2, 2], ["Establishing", 2, 6, 4], ["B", 6, 9, 3]]);
  assert.equal(result[0].framing, "CU");
  assert.equal(result[0].camera, "Tilt up");
});

test("rule matching only uses current library, is stable, and preserves references and overrides", () => {
  const explicit = ref(video, "video", "visual");
  const first = { ...blankScene("Rak Minuman"), environment: "latar toko pasar", characters: "Budi tersenyum",
    audio: "pengumuman penutupan", assets: [explicit] };
  const override = { ...blankScene("Rak Minuman"), manualOverride: true };
  const bp = create(first, override);
  const assigned = autoAssignAssets(bp, library);
  assert.deepEqual(assigned.scenes[0].assets.map(a => a.role), ["visual", "environment", "character", "audio"]);
  assert.strictEqual(assigned.scenes[0].assets[0], explicit);
  assert.strictEqual(assigned.scenes[1], override);
  assert.deepEqual(autoAssignAssets(bp, [...library].reverse()), assigned);
  assert.strictEqual(autoAssignAssets(assigned, library), assigned);
  const tied = [asset(5, "Rak minuman.mp4", "video/mp4"), video];
  assert.equal(autoAssignAssets(create({ ...blankScene("Rak minuman"), visual: "rak minuman" }), tied).scenes[0].assets.length, 0);
  assert.equal(autoAssignAssets(create(blankScene("Tidak ada kecocokan")), library).scenes[0].assets.length, 0);
});

test("mode Manual only creates actual requested output; Semi presets; Automatic assigns matching library asset", () => {
  const scene = { ...blankScene("Rak minuman"), duration: 6, text: "Temukan yang kamu perlukan", camera: "Pan left", motion: "Lower third" };
  const blueprint = create(scene);
  const manual = buildProduction(blueprint, blank(), { assets: library });
  assert.equal(manual.assigned, 0);
  assert.equal(manual.document.layers.length, 2);
  assert.equal(byKind(manual, "video"), undefined);
  const semi = buildProduction({ ...blueprint, mode: "semi", preset: "story" }, blank(), { assets: library });
  assert.equal(semi.assigned, 0);
  assert.ok(semi.document.layers.some(layer => layer.name.includes("Latar 2D")));
  assert.equal(byKind(semi, "text").keyframes.length, 2);
  const automatic = buildProduction({ ...blueprint, mode: "automatic", preset: "dynamic" }, blank("video", "9:16"), { assets: library });
  assert.equal(automatic.assigned, 1);
  assert.equal(automatic.document.ratio, "9:16");
  assert.equal(automatic.document.duration, 6);
  assert.equal(byKind(automatic, "video").asset, video.id);
  assert.deepEqual(byKind(automatic, "video").keyframes.map(k => k.x), [0.5, 0.39]);
});

test("storyboard visuals occupy separate tracks in native editor, audio and visual effects round-trip", () => {
  const scene = { ...blankScene("Produksi"), duration: 8, animation: "float", lighting: "redup",
    effect: "sepia", transition: "wipe", shots: [{ ...blankShot(), duration: 3 }, { ...blankShot(), duration: 5 }],
    assets: [ref(foto, "image", "visual"), ref(video, "video", "visual"), ref(audio, "audio", "audio"), ref(people, "image", "reference")] };
  const output = buildProduction(create(scene), blank(), { assets: library });
  const native = readDocument(JSON.parse(JSON.stringify(output.document)));
  assert.deepEqual(native.layers.map(l => [l.kind, l.start, l.end]), [["image", 0, 3], ["video", 3, 8], ["audio", 0, 8]]);
  assert.equal(native.layers[0].brightness, 78);
  assert.equal(native.layers[0].filter, "sepia");
  assert.equal(native.layers[1].transition, "wipe");
  assert.equal(native.layers[1].loop, "float");
  assert.ok(!native.assetIds.includes(people.id));
  const preview = previewProduction(create(scene), library, { format: "video", ratio: "1:1", background: "#ffffff" });
  assert.equal(preview.document.ratio, "1:1");
  assert.deepEqual(preview.document.layers.map(layer => layer.id), native.layers.map(layer => layer.id));
});

test("rebuild protects all user edits including asset deletion, locked content and independent layers", () => {
  const scene = { ...blankScene("Awal"), text: "Judul", assets: [ref(foto, "image", "visual"), ref(audio, "audio", "audio"), ref(people, "image", "character")] };
  const blueprint = create(scene);
  const first = buildProduction(blueprint, blank(), { assets: library });
  const initialLayers = first.document.layers;
  const images = initialLayers.filter(l => l.kind === "image");
  const untouched = byKind(first, "text");
  const independent = makeLayer("shape", 23, { color: "#112233", end: 23 });
  const persisted = readDocument(JSON.parse(JSON.stringify({ ...first.document, duration: 23,
    layers: [{ ...images[0], x: 0.18 }, { ...images[1], locked: true }, untouched, independent] })));
  const nextBlueprint = { ...blueprint, scenes: [{ ...scene, text: "Judul baru", lighting: "terang", duration: 10 }] };
  // Serialize/reorder old entries like JSONB before comparing against editor JSON state.
  const manifest = JSON.parse(JSON.stringify(first.manifest, (_key, value) => value && !Array.isArray(value) && typeof value === "object"
    ? Object.fromEntries(Object.entries(value).reverse()) : value));
  const next = buildProduction(nextBlueprint, persisted, { assets: library, manifest });
  assert.equal(next.document.duration, 23);
  assert.equal(next.document.layers.find(layer => layer.id === images[0].id).x, 0.18);
  assert.equal(next.document.layers.find(layer => layer.id === images[1].id).locked, true);
  assert.equal(next.document.layers.find(layer => layer.id === untouched.id).text, "Judul baru");
  assert.ok(next.document.layers.some(layer => layer.id === independent.id));
  assert.ok(!next.document.layers.some(layer => layer.kind === "audio"));
  assert.ok(next.preserved >= 3);
  const repeated = buildProduction(nextBlueprint, next.document, { assets: library, manifest: next.manifest });
  assert.deepEqual(repeated.document, next.document);
});

test("scope and Manual Override do not rewrite unrelated layer timings or contents", () => {
  const first = { ...blankScene("A"), text: "Isi A" };
  const second = { ...blankScene("B"), text: "Isi B" };
  const starting = create(first, second);
  const initial = buildProduction(starting);
  const changed = create({ ...first, text: "A yang berubah", duration: 7, manualOverride: true }, { ...second, text: "B yang berubah" });
  const ignored = buildProduction(changed, initial.document, { sceneId: first.id, manifest: initial.manifest });
  assert.strictEqual(ignored.document, initial.document);
  assert.ok(ignored.issues.some(issue => issue.code === "manual-override"));
  const scoped = buildProduction(changed, initial.document, { sceneId: second.id, manifest: initial.manifest });
  assert.deepEqual(scoped.document.layers.map(l => [l.text, l.start, l.end]), [["Isi A", 0, 5], ["B yang berubah", 7, 12]]);
  assert.ok(scoped.issues.some(issue => issue.code === "scene-only-timing"));
});

test("missing assets, wrong asset type, duration limit and native layer cap all fail without loss", () => {
  const scene = { ...blankScene("Batas"), assets: [ref(foto, "image", "visual")] };
  const document = { ...blank(), layers: Array.from({ length: 60 }, () => makeLayer("shape", 30)) };
  const missing = buildProduction(create(scene), document, { assets: [] });
  assert.strictEqual(missing.document, document);
  assert.ok(missing.issues.some(issue => issue.code === "asset-missing"));
  const swapped = buildProduction(create({ ...scene, assets: [ref(audio, "image", "visual")] }), document, { assets: library });
  assert.ok(swapped.issues.some(issue => issue.code === "asset-type"));
  const limit = buildProduction(create(scene), document, { assets: library });
  assert.strictEqual(limit.document, document);
  assert.ok(limit.issues.some(issue => issue.code === "layer-limit"));
  assert.ok(validateBlueprint(create({ ...scene, duration: 121 })).some(issue => issue.code === "duration-limit"));
  assert.deepEqual(readBuildManifest({ entries: { layer: false } }), { version: 1, duration: 30, entries: {} });
});

test("new captions and overlays stack above existing generated media without moving manually arranged layers", () => {
  const scene = { ...blankScene("Kanvas"), assets: [ref(foto, "image", "visual")] };
  const base = create(scene);
  const first = buildProduction(base, blank(), { assets: library });
  const overlay = makeLayer("shape", 5, { name: "Overlay manual" });
  const current = { ...first.document, layers: [...first.document.layers, overlay] };
  const changed = create({ ...scene, text: "Judul baru", motion: "Lower third" });
  const result = buildProduction(changed, current, { assets: library, manifest: first.manifest });
  assert.deepEqual(result.document.layers.map(layer => layer.kind), ["image", "shape", "text", "shape"]);
  assert.strictEqual(result.document.layers.at(-1), overlay);
});

