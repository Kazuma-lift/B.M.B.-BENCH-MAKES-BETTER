import assert from "node:assert/strict";
import test from "node:test";
import { chestPointStaysNearMark, millimetersPerPixelFromCamera } from "../js/bench-scale.js";

test("estimates millimeters per pixel from camera distance and a vertical field of view", () => {
  const millimetersPerPixel = millimetersPerPixelFromCamera({
    distanceMm: 1000,
    frameHeightPx: 100,
    verticalFovDegrees: 90,
  });
  assert.ok(Math.abs(millimetersPerPixel - 20) < 1e-9);
});

test("keeps a chest point near the mark and drops one that has moved onto the bar", () => {
  const seed = { x: 100, y: 200 };
  assert.equal(chestPointStaysNearMark({
    seed,
    point: { x: 104, y: 190 },
    millimetersPerPixel: 1.25,
  }), true);
  assert.equal(chestPointStaysNearMark({
    seed,
    point: { x: 110, y: 40 },
    millimetersPerPixel: 1.25,
  }), false);
});

test("returns null without a camera distance", () => {
  assert.equal(millimetersPerPixelFromCamera({
    distanceMm: 0,
    frameHeightPx: 360,
  }), null);
});
