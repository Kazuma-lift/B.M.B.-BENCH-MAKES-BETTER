import assert from "node:assert/strict";
import test from "node:test";
import { contentBounds, mapLandmarkFromCrop } from "../js/frame-content.js";

function image(width, height, paint) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [red, green, blue] = paint(x, y);
      const index = (y * width + x) * 4;
      data[index] = red;
      data[index + 1] = green;
      data[index + 2] = blue;
      data[index + 3] = 255;
    }
  }
  return { width, height, data };
}

test("crops a black bar under the picture and keeps a dark floor", () => {
  const frame = image(80, 100, (x, y) => (y < 60 ? [40, 40, 40] : [0, 0, 0]));
  const box = contentBounds(frame);
  assert.equal(box.x, 0);
  assert.equal(box.y, 0);
  assert.ok(box.height >= 56 && box.height <= 64);
  assert.equal(box.width, 80);
});

test("leaves a frame alone when there is no empty bar", () => {
  const frame = image(40, 40, () => [30, 30, 30]);
  assert.deepEqual(contentBounds(frame), { x: 0, y: 0, width: 40, height: 40 });
});

test("maps a pose point from the cropped picture back onto the full frame", () => {
  const crop = { x: 0, y: 0, width: 80, height: 60 };
  const mapped = mapLandmarkFromCrop({ x: 0.5, y: 1, z: 0, visibility: 1 }, crop, 80, 100);
  assert.equal(mapped.x, 0.5);
  assert.equal(mapped.y, 0.6);
});
