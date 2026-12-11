import assert from "node:assert/strict";
import test from "node:test";
import {
  activeLayer, blank, interpolate, makeLayer, readDocument, snapTime, sourceTime, splitLayer, timelineTime, trimLayer, visualAt,
} from "../app/studio/_editor/document.ts";

test("legacy projects start with an empty editor document", () => {
  assert.deepEqual(readDocument({}), blank());
});

test("splitting a trimmed clip preserves source time and keyframes", () => {
  const clip = makeLayer("text", 15, { start: 2, offset: 3, keyframes: [
    { at: 3, x: 0, y: 0, opacity: 0 },
    { at: 11, x: 1, y: 1, opacity: 1 },
  ] });
  const [left, right] = splitLayer(clip, 6);
  assert.equal(left.end, 6);
  assert.equal(right.start, 6);
  assert.equal(right.offset, 7);
  assert.notEqual(left.id, right.id);
  assert.equal(activeLayer(left, 6), false);
  assert.equal(activeLayer(right, 6), true);
  assert.equal(interpolate(right, 6).opacity, interpolate(clip, 6).opacity);
  assert.equal(interpolate(right, 6).opacity, 0.5);
});

test("the document reader bounds editable values and rejects invalid layer references", () => {
  const text = makeLayer("text", 30);
  const image = makeLayer("image", 30, { asset: "not-an-asset-id" });
  const output = readDocument({ ...blank(), duration: 200, background: "invalid", layers: [
    { ...text, text: null, start: -4, end: 200, opacity: 20, keyframes: [null, { at: 4, x: -3 }] },
    image,
  ] });
  assert.equal(output.layers.length, 1);
  assert.equal(output.duration, 120);
  assert.equal(output.layers[0].text, "");
  assert.equal(output.layers[0].start, 0);
  assert.equal(output.layers[0].end, 120);
  assert.equal(output.layers[0].opacity, 1);
  assert.equal(output.layers[0].keyframes[0].x, 0);
});

test("speed-aware trim, split and keyframe positioning preserve source time", () => {
  const layer = makeLayer("audio", 20, { start: 4, offset: 2, speed: 2, volume: 0.3 });
  assert.equal(sourceTime(layer, 7), 8);
  assert.equal(timelineTime(layer, 8), 7);
  assert.deepEqual(trimLayer(layer, "start", 0, 20), { start: 3, offset: 0 });
  assert.deepEqual(trimLayer(layer, "start", 7, 20), { start: 7, offset: 8 });
  const [, second] = splitLayer(layer, 7);
  assert.equal(second.offset, 8);
  assert.equal(second.volume, 0.3);
  assert.equal(readDocument({ ...blank(), layers: [makeLayer("text", 30, { enter: "slide" })] }).layers[0].enter, "slide");
});

test("snap finds nearby edges without moving a clip outside the threshold", () => {
  assert.equal(snapTime(4.97, [0, 5, 10], 0.08), 5);
  assert.equal(snapTime(4.7, [0, 5, 10], 0.08), 4.7);
});

test("transitions and motion are evaluated from the timeline", () => {
  const layer = makeLayer("shape", 5, { enter: "fade", exit: "zoom", transition: "wipe", motionTime: 1 });
  const opening = visualAt(layer, 0.5);
  const closing = visualAt(layer, 4.5);
  assert.equal(opening.opacity, 0.5);
  assert.equal(opening.wipe, 0.5);
  assert(closing.w < layer.w);
});
