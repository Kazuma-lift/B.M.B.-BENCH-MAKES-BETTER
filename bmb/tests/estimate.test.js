import assert from "node:assert/strict";
import test from "node:test";
import { estimateBenchPress } from "../js/estimate.js";

test("matches the 100kg three-rep example", () => {
  const result = estimateBenchPress(100, [0.35, 0.3, 0.27]);
  assert.equal(result.applicable, true);
  assert.equal(result.e1rmKg, 114.4);
  assert.equal(result.eRpe, 8);
  assert.equal(result.roundedRpe, 8);
  assert.equal(result.eRir, 2);
  assert.equal(result.intensityPercent, 87.4);
  assert.equal(result.velocityLossPercent, 22.86);
  assert.equal(result.rpeExtrapolated, false);
});

test("does not estimate 1RM outside one to four reps", () => {
  const result = estimateBenchPress(100, [0.4, 0.4, 0.4, 0.4, 0.4]);
  assert.equal(result.applicable, false);
  assert.equal(result.reason, "rep-count");
  assert.equal(result.e1rmKg, null);
});

test("rejects a load below the 20kg bar", () => {
  const result = estimateBenchPress(15, [0.4]);
  assert.equal(result.reason, "weight");
});

test("withholds 1RM when the fastest rep is faster than the provisional limit", () => {
  const result = estimateBenchPress(20, [1.2]);
  assert.equal(result.applicable, false);
  assert.equal(result.reason, "range");
  assert.equal(result.e1rmKg, null);
  assert.ok(result.eRpe != null);
});
