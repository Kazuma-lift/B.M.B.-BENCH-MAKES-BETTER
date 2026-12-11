import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { estimateBridgeHeightMm, estimateMillimetersPerPixel, referenceTiltDegrees } from "../js/scale.js";

describe("estimateMillimetersPerPixel", () => {
  it("divides a known length by the pixel distance", () => {
    assert.equal(estimateMillimetersPerPixel(450, 90), 5);
  });

  it("rejects lengths that cannot be a scale", () => {
    assert.equal(estimateMillimetersPerPixel(0, 90), null);
    assert.equal(estimateMillimetersPerPixel(-10, 90), null);
    assert.equal(estimateMillimetersPerPixel(450, 0), null);
    assert.equal(estimateMillimetersPerPixel(Number.NaN, 90), null);
  });
});

describe("estimateBridgeHeightMm", () => {
  it("projects the chest onto a vertical bench reference", () => {
    const result = estimateBridgeHeightMm({
      floorPoint: { x: 100, y: 200 },
      benchTopPoint: { x: 100, y: 100 },
      chestPoint: { x: 100, y: 40 },
      benchHeightMm: 450,
    });
    assert.ok(result);
    assert.ok(Math.abs(result.estimatedHeightMm - 270) < 0.001);
    assert.equal(result.millimetersPerPixel, 4.5);
    assert.ok(Math.abs(result.tiltDegrees) < 0.001);
    assert.equal(result.benchTopIsAboveFloor, true);
  });

  it("does not treat a horizontal reference as image-vertical height", () => {
    const result = estimateBridgeHeightMm({
      floorPoint: { x: 0, y: 100 },
      benchTopPoint: { x: 80, y: 100 },
      chestPoint: { x: 80, y: 40 },
      benchHeightMm: 400,
    });
    assert.ok(result);
    assert.ok(Math.abs(result.estimatedHeightMm) < 0.001);
    assert.ok(Math.abs(result.tiltDegrees - 90) < 0.001);
  });

  it("returns a negative estimate when the point lies toward the floor", () => {
    const result = estimateBridgeHeightMm({
      floorPoint: { x: 0, y: 200 },
      benchTopPoint: { x: 0, y: 100 },
      chestPoint: { x: 0, y: 150 },
      benchHeightMm: 400,
    });
    assert.ok(result);
    assert.ok(result.estimatedHeightMm < 0);
  });

  it("returns null when the reference points coincide", () => {
    assert.equal(estimateBridgeHeightMm({
      floorPoint: { x: 10, y: 10 },
      benchTopPoint: { x: 10, y: 10 },
      chestPoint: { x: 10, y: 0 },
      benchHeightMm: 450,
    }), null);
  });
});

describe("referenceTiltDegrees", () => {
  it("measures zero when the bench top is straight above the floor point", () => {
    assert.equal(referenceTiltDegrees({ x: 20, y: 80 }, { x: 20, y: 10 }), 0);
  });
});
