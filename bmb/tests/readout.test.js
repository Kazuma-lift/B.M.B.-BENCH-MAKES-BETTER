import assert from "node:assert/strict";
import test from "node:test";
import { createReadout, sanitizeEstimate } from "../js/readout.js";

test("drops fields that are not part of the estimate", () => {
  const clean = sanitizeEstimate({
    weightKg: 100,
    velocitiesMps: [0.3],
    note: "ignore",
    reason: "not-a-reason",
  });
  assert.equal(clean.weightKg, 100);
  assert.deepEqual(clean.velocitiesMps, [0.3]);
  assert.equal(clean.reason, "");
  assert.equal("note" in clean, false);
});

test("reports a missing key without calling the network", async () => {
  let called = false;
  const result = await createReadout({ weightKg: 20, velocitiesMps: [0.4] }, {
    apiKey: "",
    fetch() {
      called = true;
    },
  });
  assert.equal(called, false);
  assert.equal(result.status, 503);
  assert.equal(result.body.reason, "key-missing");
  assert.equal(JSON.stringify(result.body).includes("secret"), false);
});

test("returns readout text and does not echo the key", async () => {
  const secret = "test-key-value";
  const result = await createReadout({
    weightKg: 100,
    repCount: 1,
    velocitiesMps: [0.4],
    e1rmKg: 120,
    applicable: true,
  }, {
    apiKey: secret,
    async fetch(_url, options) {
      assert.equal(options.headers["x-goog-api-key"], secret);
      return {
        ok: true,
        async json() {
          return { candidates: [{ content: { parts: [{ text: "推定1RMは120kgです。" }] } }] };
        },
      };
    },
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.text, "推定1RMは120kgです。");
  assert.equal(JSON.stringify(result.body).includes(secret), false);
});
