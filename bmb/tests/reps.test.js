import assert from "node:assert/strict";
import test from "node:test";
import { detectReps, meanAscentVelocityMps, phaseBounds } from "../js/reps.js";

function ramp(start, end, fromHeight, toHeight, step = 0.1) {
  const samples = [];
  for (let time = start; time <= end + 0.0001; time += step) {
    const ratio = (time - start) / (end - start);
    samples.push({
      time: Math.round(time * 1000) / 1000,
      heightMm: fromHeight + (toHeight - fromHeight) * ratio,
      tracked: true,
    });
  }
  return samples;
}

test("finds two reps separated by a pause", () => {
  const samples = [
    ...ramp(0, 1, 400, 150),
    ...ramp(1, 2, 150, 400),
    ...ramp(2, 4, 400, 400),
    ...ramp(4, 5, 400, 150),
    ...ramp(5, 6, 150, 420),
  ];
  const reps = detectReps(samples, 100);
  assert.equal(reps.length, 2);
  assert.ok(reps[0].descentStart < 0.2);
  assert.ok(Math.abs(reps[0].bottom - 1) < 0.2);
  assert.ok(reps[0].ascentEnd > 1.8 && reps[0].ascentEnd < 2.3);
  assert.ok(reps[1].descentStart > 3.8);
});

test("finds a second rep when the bar leaves lockout in one sample", () => {
  const samples = [
    ...ramp(0, 1, 400, 150),
    ...ramp(1, 2, 150, 400),
    ...ramp(2.1, 3, 360, 150),
    ...ramp(3, 4, 150, 400),
  ];
  const reps = detectReps(samples, 100);
  assert.equal(reps.length, 2);
  assert.ok(reps[0].ascentEnd > 1.8 && reps[0].ascentEnd < 2.3);
  assert.ok(reps[1].descentStart >= 2);
  assert.ok(reps[1].bottom > 2.8);
});

test("does not turn a long pause into a rep", () => {
  const samples = ramp(0, 8, 300, 300);
  assert.equal(detectReps(samples, 100).length, 0);
});

test("uses ascent displacement over time for mean velocity", () => {
  const samples = [
    { time: 1, heightMm: 100, tracked: true },
    { time: 2, heightMm: 400, tracked: true },
  ];
  assert.equal(meanAscentVelocityMps(samples, 1, 2), 0.3);
  assert.equal(phaseBounds({
    descentStart: 0,
    bottom: 1,
    ascentEnd: 2,
    bottomHeightMm: 100,
  }, "ascent", samples).start, 1);
});
