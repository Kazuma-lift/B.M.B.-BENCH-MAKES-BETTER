export const TRACK_MAX_EDGE = 640;
export const TRACK_JUMP_LIMIT = 40;
// 図形では往復誤差はほぼ0。実写では模様の繰り返しで大きくなることがあり、そのフレームだけは採用しない。
export const TRACK_FB_LIMIT = 16;

const OPENCV_URL = "https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.10.0-release.1/dist/opencv.js";

let openCvLoading = null;

export function loadOpenCv() {
  if (globalThis.cv?.Mat) return Promise.resolve(globalThis.cv);
  if (openCvLoading) return openCvLoading;

  openCvLoading = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = OPENCV_URL;
    script.async = true;
    script.onload = () => {
      const cv = globalThis.cv;
      if (!cv) {
        reject(new Error("OpenCV.js の初期化に失敗しました"));
        return;
      }
      // 初期化後の cv.then は cv 自身を返す。Promise の解決値に渡すと再帰して終わらない。
      const finish = () => {
        cv.then = undefined;
        resolve(cv);
      };
      if (cv.Mat) {
        finish();
        return;
      }
      const previous = cv.onRuntimeInitialized;
      cv.onRuntimeInitialized = () => {
        if (typeof previous === "function") previous();
        finish();
      };
      if (cv.calledRun || cv.Mat) finish();
    };
    script.onerror = () => reject(new Error("OpenCV.js を読み込めませんでした"));
    document.head.appendChild(script);
  }).catch((error) => {
    openCvLoading = null;
    throw error;
  });

  return openCvLoading;
}

function grayFromImageData(cv, imageData) {
  const rgba = cv.matFromImageData(imageData);
  const gray = new cv.Mat();
  cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY);
  rgba.delete();
  return gray;
}

function readStatusAt(mat, index) {
  if (mat?.data && mat.data.length > index) return mat.data[index];
  if (typeof mat?.intPtr === "function") return mat.intPtr(index, 0)[0];
  return 0;
}

function readPoint(mat, index) {
  if (mat?.data32F && mat.data32F.length >= (index + 1) * 2) {
    return [mat.data32F[index * 2], mat.data32F[index * 2 + 1]];
  }
  const ptr = mat.floatPtr(index, 0);
  return [ptr[0], ptr[1]];
}

export function createLucasKanadeTracker(cv) {
  const tracks = new Map();
  let previousGray = null;
  const winSize = new cv.Size(21, 21);
  const criteria = new cv.TermCriteria(cv.TERM_CRITERIA_COUNT | cv.TERM_CRITERIA_EPS, 12, 0.03);

  function seed(imageData) {
    const gray = grayFromImageData(cv, imageData);
    if (previousGray) previousGray.delete();
    previousGray = gray;
  }

  function setPoint(id, sourceX, sourceY, frameScale) {
    if (!Number.isFinite(frameScale) || frameScale <= 0) {
      throw new Error("縮小率が不正です");
    }
    tracks.set(id, {
      x: sourceX * frameScale,
      y: sourceY * frameScale,
      lost: false,
      trail: [{ x: sourceX, y: sourceY }],
    });
  }

  function snapshot(frameScale) {
    return [...tracks.entries()].map(([id, track]) => ({
      id,
      x: track.x / frameScale,
      y: track.y / frameScale,
      lost: track.lost,
      trail: track.trail.map((point) => ({ x: point.x, y: point.y })),
    }));
  }

  function track(imageData, frameScale) {
    if (!Number.isFinite(frameScale) || frameScale <= 0) {
      throw new Error("縮小率が不正です");
    }
    const gray = grayFromImageData(cv, imageData);
    if (!previousGray) {
      previousGray = gray;
      return snapshot(frameScale);
    }

    const active = [...tracks.entries()].filter(([, track]) => !track.lost);
    if (active.length === 0) {
      previousGray.delete();
      previousGray = gray;
      return snapshot(frameScale);
    }

    const coords = [];
    active.forEach(([, track]) => {
      coords.push(track.x, track.y);
    });
    const mats = [];
    const keep = (mat) => {
      mats.push(mat);
      return mat;
    };

    try {
      const previousPts = keep(cv.matFromArray(active.length, 1, cv.CV_32FC2, coords));
      const nextPts = keep(new cv.Mat());
      const status = keep(new cv.Mat());
      const error = keep(new cv.Mat());
      const backPts = keep(new cv.Mat());
      const backStatus = keep(new cv.Mat());
      const backError = keep(new cv.Mat());

      cv.calcOpticalFlowPyrLK(
        previousGray,
        gray,
        previousPts,
        nextPts,
        status,
        error,
        winSize,
        3,
        criteria,
      );
      cv.calcOpticalFlowPyrLK(
        gray,
        previousGray,
        nextPts,
        backPts,
        backStatus,
        backError,
        winSize,
        3,
        criteria,
      );

      active.forEach(([, track], index) => {
        const [nextX, nextY] = readPoint(nextPts, index);
        const [backX, backY] = readPoint(backPts, index);
        const fbError = Math.hypot(backX - track.x, backY - track.y);
        const jump = Math.hypot(nextX - track.x, nextY - track.y);
        const inside = nextX >= 0 && nextY >= 0 && nextX < gray.cols && nextY < gray.rows;
        const forwardOk = readStatusAt(status, index) === 1;
        const backwardOk = readStatusAt(backStatus, index) === 1;
        if (!forwardOk || !backwardOk || !inside) {
          track.lost = true;
          return;
        }
        if (jump > TRACK_JUMP_LIMIT && fbError <= TRACK_FB_LIMIT) {
          track.lost = true;
          return;
        }
        if (fbError > TRACK_FB_LIMIT || jump > TRACK_JUMP_LIMIT) return;
        track.x = nextX;
        track.y = nextY;
        track.trail.push({ x: nextX / frameScale, y: nextY / frameScale });
      });
    } finally {
      mats.forEach((mat) => mat.delete());
      previousGray.delete();
      previousGray = gray;
    }

    return snapshot(frameScale);
  }

  function reset() {
    if (previousGray) previousGray.delete();
    previousGray = null;
    tracks.clear();
  }

  return { seed, setPoint, track, reset };
}

function drawSyntheticFrame(context, width, height, markerX, markerVisible) {
  context.fillStyle = "#3a342e";
  context.fillRect(0, 0, width, height);
  context.strokeStyle = "#514940";
  context.lineWidth = 1;
  for (let x = 10; x < width; x += 20) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, height);
    context.stroke();
  }
  if (!markerVisible) return;
  context.fillStyle = "#f4f1ea";
  context.fillRect(markerX - 10, 80, 20, 20);
  context.fillStyle = "#1a1a1a";
  context.fillRect(markerX - 2, 80, 4, 20);
  context.fillRect(markerX - 10, 88, 20, 4);
}

export function runSyntheticTrackingCheck(cv) {
  const width = 320;
  const height = 180;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const markerY = 90;

  function frame(markerX, markerVisible) {
    drawSyntheticFrame(context, width, height, markerX, markerVisible);
    return context.getImageData(0, 0, width, height);
  }

  function visibleMotion() {
    const tracker = createLucasKanadeTracker(cv);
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
      const expectedX = startX + frameCount * step;
      return {
        lost: result.lost,
        endErrorPx: Math.hypot(result.x - expectedX, result.y - markerY),
        x: result.x,
        y: result.y,
      };
    } finally {
      tracker.reset();
    }
  }

  function hiddenMarker() {
    const tracker = createLucasKanadeTracker(cv);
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
      return {
        lost: result.lost,
        x: result.x,
        y: result.y,
      };
    } finally {
      tracker.reset();
    }
  }

  function jumpedMarker() {
    const tracker = createLucasKanadeTracker(cv);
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
    visiblePassed: !visible.lost && visible.endErrorPx < 5,
  };
}
