import { createRequire } from "node:module";
import { createLucasKanadeTracker } from "../../bmb/js/point-tracker.js";

const opencvPath = process.argv[2];
if (!opencvPath) {
  console.error("OpenCV.js のパッケージパスを指定してください");
  process.exit(1);
}

const require = createRequire(import.meta.url);
console.log("loading");
const cv = require(opencvPath);
console.log("loaded", typeof cv, Boolean(cv?.Mat));

function whenReady(api) {
  const finish = (resolve) => {
    api.then = undefined;
    resolve(api);
  };
  if (api?.Mat) return new Promise((resolve) => finish(resolve));
  return new Promise((resolve) => {
    const previous = api.onRuntimeInitialized;
    api.onRuntimeInitialized = () => {
      if (typeof previous === "function") previous();
      finish(resolve);
    };
    if (api.calledRun || api.Mat) finish(resolve);
  });
}

function fillRect(data, width, height, x0, y0, rectWidth, rectHeight, color) {
  const xStart = Math.max(0, x0);
  const yStart = Math.max(0, y0);
  const xEnd = Math.min(width, x0 + rectWidth);
  const yEnd = Math.min(height, y0 + rectHeight);
  for (let y = yStart; y < yEnd; y += 1) {
    for (let x = xStart; x < xEnd; x += 1) {
      const index = (y * width + x) * 4;
      data[index] = color[0];
      data[index + 1] = color[1];
      data[index + 2] = color[2];
      data[index + 3] = 255;
    }
  }
}

function makeFrame(width, height, markerX, markerVisible) {
  const data = new Uint8ClampedArray(width * height * 4);
  fillRect(data, width, height, 0, 0, width, height, [0x3a, 0x34, 0x2e]);
  for (let x = 10; x < width; x += 20) {
    fillRect(data, width, height, x, 0, 1, height, [0x51, 0x49, 0x40]);
  }
  if (markerVisible) {
    fillRect(data, width, height, markerX - 10, 80, 20, 20, [0xf4, 0xf1, 0xea]);
    fillRect(data, width, height, markerX - 2, 80, 4, 20, [0x1a, 0x1a, 0x1a]);
    fillRect(data, width, height, markerX - 10, 88, 20, 4, [0x1a, 0x1a, 0x1a]);
  }
  return { data, width, height };
}

function runCheck(api) {
  const width = 320;
  const height = 180;
  const markerY = 90;
  const frame = (markerX, markerVisible) => makeFrame(width, height, markerX, markerVisible);

  function visibleMotion() {
    const tracker = createLucasKanadeTracker(api);
    const startX = 48;
    const step = 4;
    const frameCount = 20;
    try {
      tracker.seed(frame(startX, true));
      tracker.setPoint("mark", startX, markerY, 1);
      let result = null;
      for (let index = 1; index <= frameCount; index += 1) {
        result = tracker.track(frame(startX + index * step, true), 1)[0];
      }
      return {
        lost: result.lost,
        endErrorPx: Math.hypot(result.x - (startX + frameCount * step), result.y - markerY),
        x: result.x,
        y: result.y,
      };
    } finally {
      tracker.reset();
    }
  }

  function hiddenMarker() {
    const tracker = createLucasKanadeTracker(api);
    const startX = 48;
    try {
      tracker.seed(frame(startX, true));
      tracker.setPoint("mark", startX, markerY, 1);
      let result = null;
      for (let index = 1; index <= 5; index += 1) {
        result = tracker.track(frame(startX + index * 4, true), 1)[0];
      }
      for (let index = 0; index < 5; index += 1) {
        result = tracker.track(frame(startX, false), 1)[0];
      }
      return { lost: result.lost, x: result.x, y: result.y };
    } finally {
      tracker.reset();
    }
  }

  function jumpedMarker() {
    const tracker = createLucasKanadeTracker(api);
    const startX = 48;
    try {
      tracker.seed(frame(startX, true));
      tracker.setPoint("mark", startX, markerY, 1);
      tracker.track(frame(startX + 4, true), 1);
      const result = tracker.track(frame(startX + 90, true), 1)[0];
      return { lost: result.lost, x: result.x, y: result.y };
    } finally {
      tracker.reset();
    }
  }

  const visible = visibleMotion();
  return {
    visible,
    hidden: hiddenMarker(),
    jumped: jumpedMarker(),
    hasLucasKanade: typeof api.calcOpticalFlowPyrLK === "function",
    hasTrackerCsrt: typeof api.TrackerCSRT_create === "function" || typeof api.TrackerCSRT === "function",
    hasTrackerMil: typeof api.TrackerMIL_create === "function" || typeof api.TrackerMIL === "function",
    visiblePassed: !visible.lost && visible.endErrorPx < 5,
  };
}

const ready = await whenReady(cv);
console.log("ready", typeof ready.calcOpticalFlowPyrLK);
const result = runCheck(ready);
console.log(JSON.stringify(result, null, 2));
if (!result.visiblePassed) process.exit(1);
