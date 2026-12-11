import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createPointDelta, resolveCameraSideLeg, selectCameraSideLeg, sideBenchLeg } from "../../bmb/js/pose-side.js";

function landmarksWithKnees(leftZ, rightZ, leftVisibility = 1, rightVisibility = 1) {
  const landmarks = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 1 }));
  landmarks[23] = { x: 0.42, y: 0.55, z: leftZ, visibility: 1 };
  landmarks[24] = { x: 0.58, y: 0.55, z: rightZ, visibility: 1 };
  landmarks[25] = { x: 0.4, y: 0.72, z: leftZ, visibility: leftVisibility };
  landmarks[26] = { x: 0.6, y: 0.72, z: rightZ, visibility: rightVisibility };
  landmarks[27] = { x: 0.4, y: 0.9, z: leftZ, visibility: 1 };
  landmarks[28] = { x: 0.6, y: 0.9, z: rightZ, visibility: 1 };
  return landmarks;
}

describe("selectCameraSideLeg", () => {
  it("selects the knee with the smaller z when both are visible", () => {
    const selected = selectCameraSideLeg(landmarksWithKnees(-0.2, 0.15));
    assert.equal(selected.side, "left");
    assert.equal(selected.selection, "auto");
    assert.equal(selected.lowConfidence, false);
    assert.equal(selected.unstableDepth, false);
  });

  it("skips a closer knee when it is not visible", () => {
    const selected = selectCameraSideLeg(landmarksWithKnees(-0.4, 0.1, 0.1, 0.95));
    assert.equal(selected.side, "right");
  });

  it("keeps the closer knee and marks low confidence when neither knee is visible", () => {
    const selected = selectCameraSideLeg(landmarksWithKnees(-0.3, 0.2, 0.1, 0.2));
    assert.equal(selected.side, "left");
    assert.equal(selected.lowConfidence, true);
  });

  it("marks a tiny depth gap as unstable", () => {
    const selected = selectCameraSideLeg(landmarksWithKnees(0.01, 0.02));
    assert.equal(selected.unstableDepth, true);
  });

  it("returns null when landmarks are missing", () => {
    assert.equal(selectCameraSideLeg(null), null);
    assert.equal(selectCameraSideLeg([]), null);
  });
});

describe("resolveCameraSideLeg", () => {
  it("lets a manual choice override the nearer knee", () => {
    const selected = resolveCameraSideLeg(landmarksWithKnees(-0.4, 0.2), "right");
    assert.equal(selected.side, "right");
    assert.equal(selected.selection, "manual");
  });
});

describe("sideBenchLeg", () => {
  it("accepts a leg that runs sideways along the bench", () => {
    assert.equal(sideBenchLeg({
      hip: { x: 0.45, y: 0.62, z: 0, visibility: 1 },
      knee: { x: 0.62, y: 0.64, z: 0, visibility: 1 },
      ankle: { x: 0.8, y: 0.66, z: 0, visibility: 1 },
    }), true);
  });

  it("rejects a leg that drops into the empty area below the body", () => {
    assert.equal(sideBenchLeg({
      hip: { x: 0.55, y: 0.72, z: 0, visibility: 1 },
      knee: { x: 0.58, y: 0.84, z: 0, visibility: 1 },
      ankle: { x: 0.52, y: 0.96, z: 0, visibility: 1 },
    }), false);
  });
});

describe("createPointDelta", () => {
  it("returns the image-space movement between two knee points", () => {
    assert.deepEqual(createPointDelta({ x: 10, y: 40 }, { x: 16, y: 30 }), { dx: 6, dy: -10 });
  });

  it("returns null when a point is missing", () => {
    assert.equal(createPointDelta(null, { x: 1, y: 1 }), null);
  });
});
