import { selectRecorderMimeType } from "./capability.js";
import { drawAnnotations } from "./overlay.js";
import { TRACK_MAX_EDGE, createLucasKanadeTracker, loadOpenCv } from "./point-tracker.js";
import { detectPoseOnVideo } from "./pose-runner.js";
import { resolveCameraSideLeg } from "./pose-side.js";
import { chestPointStaysNearMark, millimetersPerPixelFromCamera } from "./bench-scale.js";
import { contentBounds, mapLandmarkFromCrop } from "./frame-content.js";
import { estimateBenchPress } from "./estimate.js";
import { detectReps, meanAscentVelocityMps, phaseBounds } from "./reps.js";

const video = document.querySelector("#preview");
const overlay = document.querySelector("#overlay");
const overlayContext = overlay.getContext("2d");
const stage = document.querySelector("#stage");
const benchHeightInput = document.querySelector("#bench-height");
const liftWeightInput = document.querySelector("#lift-weight");
const cameraDistanceInput = document.querySelector("#camera-distance");
const startCameraButton = document.querySelector("#start-camera");
const recordButton = document.querySelector("#record-toggle");
const fileInput = document.querySelector("#video-file");
const playButton = document.querySelector("#play-toggle");
const positionInput = document.querySelector("#playback-position");
const playbackControls = document.querySelector("#playback-controls");
const videoStatus = document.querySelector("#video-status");
const markPanel = document.querySelector("#mark-panel");
const markStatus = document.querySelector("#mark-status");
const pointButtons = [...document.querySelectorAll("[data-point]")];
const analyzeButton = document.querySelector("#analyze-button");
const progressPanel = document.querySelector("#progress-panel");
const progressElement = document.querySelector("#analyze-progress");
const progressStatus = document.querySelector("#progress-status");
const resultPanel = document.querySelector("#result-panel");
const repList = document.querySelector("#rep-list");
const phaseList = document.querySelector("#phase-list");
const phaseButtons = [...document.querySelectorAll("[data-phase]")];
const legChoice = document.querySelector("#leg-choice");
const legStatus = document.querySelector("#leg-status");
const chart = document.querySelector("#bridge-chart");
const chartContext = chart.getContext("2d");
const estimateSummary = document.querySelector("#estimate-summary");

const workCanvas = document.createElement("canvas");
const workContext = workCanvas.getContext("2d", { willReadFrequently: true });
const poseCanvas = document.createElement("canvas");
const poseContext = poseCanvas.getContext("2d", { willReadFrequently: true });
let poseCrop = null;
let poseTimestamp = 0;

const markedPoints = { bar: null, chest: null };
let selectedPointMode = "";
let mediaStream = null;
let mediaRecorder = null;
let objectUrl = "";
let didLockOrientation = false;
let analysis = null;
let selectedRepIndex = 0;
let selectedPhase = "descent";
let analyzing = false;
let analysisRequestId = 0;
let markedFrameTime = 0;

function setStatus(element, message, kind) {
  element.textContent = message;
  element.classList.toggle("is-error", kind === "error");
  element.classList.toggle("is-success", kind === "success");
}

function readNumber(input) {
  const value = Number(input.value);
  return Number.isFinite(value) ? value : null;
}

function videoPointFromEvent(event) {
  const rect = overlay.getBoundingClientRect();
  if (!rect.width || !rect.height || !video.videoWidth || !video.videoHeight) return null;
  return {
    x: ((event.clientX - rect.left) / rect.width) * video.videoWidth,
    y: ((event.clientY - rect.top) / rect.height) * video.videoHeight,
  };
}

function syncOverlaySize() {
  overlay.width = video.videoWidth || 0;
  overlay.height = video.videoHeight || 0;
  const hasVideo = Boolean(video.videoWidth && video.videoHeight);
  stage.classList.toggle("has-video", hasVideo);
  if (hasVideo) stage.style.setProperty("--video-aspect", `${video.videoWidth} / ${video.videoHeight}`);
  else stage.style.removeProperty("--video-aspect");
}

function millimetersPerPixel() {
  return millimetersPerPixelFromCamera({
    distanceMm: readNumber(cameraDistanceInput),
    frameHeightPx: video.videoHeight,
  });
}

function marksReady() {
  const benchHeight = readNumber(benchHeightInput);
  return Boolean(millimetersPerPixel() && benchHeight > 0 && markedPoints.bar && markedPoints.chest);
}

function updateMarkState() {
  pointButtons.forEach((button) => {
    const selected = button.dataset.point === selectedPointMode;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  overlay.classList.toggle("is-targeting", Boolean(selectedPointMode));
  analyzeButton.disabled = analyzing || !marksReady();
  const missing = [
    ["バーの端", markedPoints.bar],
    ["胸のトップ", markedPoints.chest],
  ].filter(([, point]) => !point).map(([label]) => label);
  if (!(readNumber(cameraDistanceInput) > 0)) missing.push("カメラ距離");
  if (!(readNumber(benchHeightInput) > 0)) missing.push("台の高さ");
  setStatus(markStatus, missing.length ? `未入力: ${missing.join("、")}` : "バーと胸の指定が揃いました。解析はこの位置から動画の終わりまでを見ます。");
}

function sampleAt(time) {
  if (!analysis) return null;
  let nearest = analysis.samples[0] ?? null;
  analysis.samples.forEach((sample) => {
    if (Math.abs(sample.time - time) < Math.abs(nearest.time - time)) nearest = sample;
  });
  return nearest;
}

function poseAt(time) {
  if (!analysis?.poses.length) return null;
  let nearest = analysis.poses[0];
  analysis.poses.forEach((pose) => {
    if (Math.abs(pose.time - time) < Math.abs(nearest.time - time)) nearest = pose;
  });
  return nearest;
}

function selectedRep() {
  return analysis?.reps[selectedRepIndex] ?? null;
}

function kneeArrowFor(rep, phase, origin) {
  if (!analysis || !rep) return null;
  if (analysis.unstableDepth && legChoice.value === "auto") return null;
  const bounds = phaseBounds(rep, phase, analysis.barSeries);
  const poses = analysis.poses.filter((pose) => pose.time >= bounds.start && pose.time <= bounds.end);
  const points = poses
    .map((pose) => resolveCameraSideLeg(pose.landmarks, legChoice.value)?.knee)
    .filter(Boolean);
  if (points.length < 2) return null;
  const start = pixelJoint(points[0]);
  const end = pixelJoint(points[points.length - 1]);
  const from = origin || start;
  return {
    from,
    to: { x: from.x + (end.x - start.x), y: from.y + (end.y - start.y) },
  };
}

function pixelJoint(landmark) {
  return {
    x: landmark.x * video.videoWidth,
    y: landmark.y * video.videoHeight,
  };
}

function drawFrame() {
  syncOverlaySize();
  overlayContext.clearRect(0, 0, overlay.width, overlay.height);
  if (!overlay.width) return;
  const rep = selectedRep();
  const bounds = rep ? phaseBounds(rep, selectedPhase, analysis?.barSeries ?? []) : null;
  const trailOf = (key) => (analysis?.samples ?? [])
    .filter((sample) => sample[key] && (!bounds || (sample.time >= bounds.start && sample.time <= bounds.end)))
    .map((sample) => sample[key]);
  const now = sampleAt(video.currentTime);
  const pose = poseAt(video.currentTime);
  const leg = pose ? resolveCameraSideLeg(pose.landmarks, legChoice.value) : null;
  const pixelLeg = leg?.hip && leg.knee && leg.ankle ? {
    hip: pixelJoint(leg.hip),
    knee: pixelJoint(leg.knee),
    ankle: pixelJoint(leg.ankle),
  } : null;
  drawAnnotations(overlayContext, {
    width: overlay.width,
    height: overlay.height,
    points: {
      bar: now?.bar || markedPoints.bar,
      chest: now?.chest || markedPoints.chest,
    },
    trails: { bar: trailOf("bar"), chest: [] },
    leg: pixelLeg,
    kneeArrow: kneeArrowFor(rep, selectedPhase, pixelLeg?.knee),
  });
  drawChart();
  updateLegStatus();
}

function drawChart() {
  const width = chart.width;
  const height = chart.height;
  chartContext.clearRect(0, 0, width, height);
  chartContext.fillStyle = "#ffffff";
  chartContext.fillRect(0, 0, width, height);
  const rep = selectedRep();
  const series = analysis && rep
    ? analysis.samples.filter((sample) => (
      sample.chestHeightMm != null && sample.time >= rep.descentStart && sample.time <= rep.ascentEnd
    ))
    : [];
  chartContext.strokeStyle = "#ddd1c6";
  chartContext.strokeRect(48, 16, width - 64, height - 48);
  if (series.length < 2) return;
  const heights = series.map((sample) => sample.chestHeightMm);
  const base = Math.min(...heights);
  const maxDelta = Math.max(...heights.map((value) => value - base), 1);
  const plotX = (time) => 48 + ((time - series[0].time) / (series[series.length - 1].time - series[0].time)) * (width - 64);
  const plotY = (value) => 16 + (1 - (value - base) / maxDelta) * (height - 48);
  chartContext.beginPath();
  series.forEach((sample, index) => {
    const x = plotX(sample.time);
    const y = plotY(sample.chestHeightMm);
    if (index === 0) chartContext.moveTo(x, y);
    else chartContext.lineTo(x, y);
  });
  chartContext.strokeStyle = "#548875";
  chartContext.lineWidth = 2;
  chartContext.stroke();
  chartContext.fillStyle = "#292420";
  chartContext.font = "14px sans-serif";
  chartContext.fillText(`${Math.round(maxDelta)} mm`, 4, 28);
  chartContext.fillText("0 mm", 4, height - 36);
}

async function requestSetAnalysis() {
  if (!analysis?.estimate) return;
  const requestId = ++analysisRequestId;
  setStatus(estimateSummary, "セットを分析しています。");
  try {
    const response = await fetch("/api/readout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        weightKg: readNumber(liftWeightInput),
        repCount: analysis.reps.length,
        ...analysis.estimate,
      }),
    });
    const body = await response.json();
    if (requestId !== analysisRequestId) return;
    if (!response.ok || !body?.ok || !body.text) {
      setStatus(estimateSummary, "セットの分析を取得できませんでした。", "error");
      return;
    }
    setStatus(estimateSummary, body.text, "success");
  } catch {
    if (requestId !== analysisRequestId) return;
    setStatus(estimateSummary, "セットの分析を取得できませんでした。", "error");
  }
}

function renderReps() {
  repList.replaceChildren();
  analysis.reps.forEach((_rep, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button button-secondary";
    button.textContent = `REP ${index + 1}`;
    button.setAttribute("aria-pressed", String(index === selectedRepIndex));
    button.classList.toggle("is-selected", index === selectedRepIndex);
    button.addEventListener("click", () => {
      selectedRepIndex = index;
      const rep = selectedRep();
      video.currentTime = rep.descentStart;
      renderReps();
      drawFrame();
    });
    repList.appendChild(button);
  });
  phaseButtons.forEach((button) => {
    const selected = button.dataset.phase === selectedPhase;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
}

function updateLegStatus() {
  if (!analysis) return;
  if (analysis.unstableDepth && legChoice.value === "auto") {
    setStatus(legStatus, "左右の奥行きが近く、カメラ側の脚を判別しにくいです。本人の左か右を選んでください。", "error");
    return;
  }
  legStatus.textContent = "";
  legStatus.classList.remove("is-error", "is-success");
}

function recomputeEstimate() {
  const velocities = analysis.reps.map((rep) => meanAscentVelocityMps(analysis.barSeries, rep.bottom, rep.ascentEnd));
  analysis.estimate = estimateBenchPress(readNumber(liftWeightInput), velocities);
  if (!analysis.reps.length) return;
  requestSetAnalysis();
}

function showResults() {
  resultPanel.hidden = false;
  progressPanel.hidden = true;
  if (!analysis.reps.length) {
    phaseList.hidden = true;
    setStatus(estimateSummary, "レップを検出できませんでした。点の位置と、バーが十分上下しているかを確認してください。", "error");
    return;
  }
  phaseList.hidden = false;
  selectedRepIndex = 0;
  renderReps();
  updateLegStatus();
  video.currentTime = phaseBounds(selectedRep(), selectedPhase, analysis.barSeries).start;
  drawFrame();
}

function seekVideo(time) {
  const next = Math.min(Math.max(time, 0), Math.max(0, (video.duration || time) - 0.001));
  const landed = Math.abs(video.currentTime - next) < 0.001
    ? Promise.resolve()
    : new Promise((resolve) => {
      const timer = setTimeout(() => {
        video.removeEventListener("seeked", onSeeked);
        resolve();
      }, 1500);
      const onSeeked = () => {
        if (Math.abs(video.currentTime - next) > 0.08) return;
        clearTimeout(timer);
        video.removeEventListener("seeked", onSeeked);
        resolve();
      };
      video.addEventListener("seeked", onSeeked);
      video.currentTime = next;
    });
  return landed.then(() => presentReadableFrame(next));
}

function presentReadableFrame(targetTime) {
  return new Promise((resolve) => {
    let settled = false;
    let nudged = false;
    let deadline = 0;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      if (!video.paused) video.pause();
      resolve();
    };
    deadline = setTimeout(finish, 400);
    const frameMatches = (metadata) => {
      const shown = metadata?.mediaTime;
      if (!Number.isFinite(shown)) return true;
      return Math.abs(shown - targetTime) <= 0.08;
    };
    const watch = () => {
      if (settled) return;
      if (typeof video.requestVideoFrameCallback !== "function") {
        requestAnimationFrame(() => finish());
        return;
      }
      video.requestVideoFrameCallback((now, metadata) => {
        if (settled) return;
        if (!frameMatches(metadata)) {
          watch();
          return;
        }
        finish();
      });
    };
    setTimeout(() => {
      if (settled || nudged) return;
      nudged = true;
      const playback = video.play();
      if (playback && typeof playback.then === "function") playback.then(() => watch()).catch(() => finish());
      else watch();
    }, 80);
    watch();
  });
}

function waitForPresentedFrame() {
  return presentReadableFrame(video.currentTime);
}

const POSE_MAX_EDGE = 320;

function rememberPoseCrop() {
  const width = video.videoWidth;
  const height = video.videoHeight;
  const scale = Math.min(1, POSE_MAX_EDGE / Math.max(width, height));
  const sampleWidth = Math.max(1, Math.round(width * scale));
  const sampleHeight = Math.max(1, Math.round(height * scale));
  poseCanvas.width = sampleWidth;
  poseCanvas.height = sampleHeight;
  poseContext.drawImage(video, 0, 0, sampleWidth, sampleHeight);
  const bounds = contentBounds(poseContext.getImageData(0, 0, sampleWidth, sampleHeight));
  const crop = {
    x: Math.min(width - 1, Math.round(bounds.x / scale)),
    y: Math.min(height - 1, Math.round(bounds.y / scale)),
    width: Math.max(1, Math.round(bounds.width / scale)),
    height: Math.max(1, Math.round(bounds.height / scale)),
  };
  crop.width = Math.min(crop.width, width - crop.x);
  crop.height = Math.min(crop.height, height - crop.y);
  const poseScale = Math.min(1, POSE_MAX_EDGE / Math.max(crop.width, crop.height));
  poseCanvas.width = Math.max(1, Math.round(crop.width * poseScale));
  poseCanvas.height = Math.max(1, Math.round(crop.height * poseScale));
  poseCrop = crop;
}

async function detectPoseFrame() {
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!poseCrop) rememberPoseCrop();
  poseContext.drawImage(
    video,
    poseCrop.x,
    poseCrop.y,
    poseCrop.width,
    poseCrop.height,
    0,
    0,
    poseCanvas.width,
    poseCanvas.height,
  );
  poseTimestamp += 250;
  const detected = await detectPoseOnVideo(poseCanvas, poseTimestamp);
  const coversFrame = poseCrop.x === 0 && poseCrop.y === 0 && poseCrop.width === width && poseCrop.height === height;
  if (detected.pose?.landmarks && !coversFrame) {
    detected.pose.landmarks = detected.pose.landmarks.map((landmark) => (
      mapLandmarkFromCrop(landmark, poseCrop, width, height)
    ));
  }
  return detected;
}

function captureWorkFrame() {
  const scale = Math.min(1, TRACK_MAX_EDGE / Math.max(video.videoWidth, video.videoHeight));
  const width = Math.max(1, Math.round(video.videoWidth * scale));
  const height = Math.max(1, Math.round(video.videoHeight * scale));
  if (workCanvas.width !== width || workCanvas.height !== height) {
    workCanvas.width = width;
    workCanvas.height = height;
  }
  workContext.drawImage(video, 0, 0, workCanvas.width, workCanvas.height);
  return {
    imageData: workContext.getImageData(0, 0, workCanvas.width, workCanvas.height),
    scale,
  };
}

async function analyzeVideo() {
  if (analyzing || !marksReady()) return;
  const mmPerPixel = millimetersPerPixel();
  const benchHeightMm = readNumber(benchHeightInput);
  analyzing = true;
  analyzeButton.disabled = true;
  progressPanel.hidden = false;
  resultPanel.hidden = true;
  phaseList.hidden = true;
  video.muted = true;
  await video.play();
  await waitForPresentedFrame();
  video.pause();
  await seekVideo(markedFrameTime);
  if (Math.abs(video.currentTime - markedFrameTime) > 0.25) {
    throw new Error("この動画は指定した位置へ移動できません。再生の先頭で点を指定してから解析してください。");
  }
  setStatus(progressStatus, "OpenCV.js を読み込んでいます。");
  const cv = await loadOpenCv();
  const tracker = createLucasKanadeTracker(cv);
  const duration = video.duration;
  const step = 0.125;
  const times = [];
  for (let time = video.currentTime; time < duration; time += step) times.push(time);
  if (!times.length) throw new Error("動画の長さを取得できません");
  await seekVideo(times[0]);
  const first = captureWorkFrame();
  tracker.seed(first.imageData);
  tracker.setPoint("bar", markedPoints.bar.x, markedPoints.bar.y, first.scale);
  tracker.setPoint("chest", markedPoints.chest.x, markedPoints.chest.y, first.scale);
  let chestHold = { x: markedPoints.chest.x, y: markedPoints.chest.y };
  const samples = [];
  const poses = [];
  let unstableDepth = false;
  poseCrop = null;

  let lastSampleTime = -1;
  for (let index = 0; index < times.length; index += 1) {
    if (index > 0) await seekVideo(times[index]);
    const time = video.currentTime;
    if (time - lastSampleTime < 0.04) continue;
    lastSampleTime = time;
    const frame = captureWorkFrame();
    const tracks = index === 0
      ? [
        { id: "bar", x: markedPoints.bar.x, y: markedPoints.bar.y, lost: false },
        { id: "chest", x: markedPoints.chest.x, y: markedPoints.chest.y, lost: false },
      ]
      : tracker.track(frame.imageData, frame.scale);
    const bar = tracks.find((track) => track.id === "bar");
    const chest = tracks.find((track) => track.id === "chest");
    if (index > 0 && chest && !chest.lost) {
      const stays = chestPointStaysNearMark({
        seed: markedPoints.chest,
        point: chest,
        millimetersPerPixel: mmPerPixel,
      });
      if (stays) chestHold = { x: chest.x, y: chest.y };
      else {
        tracker.setPoint("chest", chestHold.x, chestHold.y, frame.scale);
        chest.x = chestHold.x;
        chest.y = chestHold.y;
      }
    }
    const sample = {
      time,
      bar: bar && !bar.lost ? { x: bar.x, y: bar.y } : null,
      chest: chest && !chest.lost ? { x: chest.x, y: chest.y } : null,
      barTracked: Boolean(bar && !bar.lost),
      chestTracked: Boolean(chest && !chest.lost),
      barHeightMm: bar && !bar.lost ? -bar.y * mmPerPixel : null,
      chestHeightMm: chest && !chest.lost ? benchHeightMm + (markedPoints.chest.y - chest.y) * mmPerPixel : null,
    };
    samples.push(sample);
    if (index % 2 === 0) {
      const detected = await detectPoseFrame();
      if (detected.pose?.landmarks) {
        const leg = resolveCameraSideLeg(detected.pose.landmarks, "auto");
        if (leg?.unstableDepth) unstableDepth = true;
        poses.push({ time, landmarks: detected.pose.landmarks });
      }
    }
    const percent = Math.round(((index + 1) / times.length) * 100);
    progressElement.value = percent;
    progressStatus.textContent = `${percent}%`;
  }

  const barSeries = samples
    .filter((sample) => sample.barTracked && sample.barHeightMm != null)
    .map((sample) => ({ time: sample.time, heightMm: sample.barHeightMm, tracked: true }));
  const reps = detectReps(barSeries, 100);
  analysis = { samples, poses, reps, barSeries, unstableDepth, estimate: null };
  recomputeEstimate();
  analyzing = false;
  analyzeButton.disabled = false;
  showResults();
}

async function playBlob(blob) {
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = URL.createObjectURL(blob);
  video.srcObject = null;
  video.src = objectUrl;
  video.muted = true;
  video.playsInline = true;
  await new Promise((resolve, reject) => {
    video.addEventListener("loadedmetadata", resolve, { once: true });
    video.addEventListener("error", () => reject(new Error("この動画を再生できませんでした")), { once: true });
  });
  playbackControls.hidden = false;
  positionInput.disabled = false;
  positionInput.max = String(video.duration || 0);
  markPanel.hidden = false;
  analysis = null;
  resultPanel.hidden = true;
  phaseList.hidden = true;
  syncOverlaySize();
  drawFrame();
  updateMarkState();
}

async function tryLockLandscape() {
  if (typeof screen.orientation?.lock !== "function") return false;
  try {
    await screen.orientation.lock("landscape");
    didLockOrientation = true;
    return true;
  } catch {
    didLockOrientation = false;
    return false;
  }
}

function stopCamera() {
  mediaStream?.getTracks().forEach((track) => track.stop());
  mediaStream = null;
  if (didLockOrientation) {
    didLockOrientation = false;
    try { screen.orientation.unlock(); } catch { /* 向きの解除は失敗しても撮影済み動画は使える */ }
  }
}

async function startCamera() {
  if (!window.isSecureContext) throw new Error("カメラには HTTPS か localhost が必要です");
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("このブラウザはカメラ API に対応していません");
  stopCamera();
  video.pause();
  video.removeAttribute("src");
  const locked = await tryLockLandscape();
  mediaStream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
  });
  video.srcObject = mediaStream;
  video.muted = true;
  video.playsInline = true;
  await video.play();
  syncOverlaySize();
  recordButton.disabled = typeof MediaRecorder !== "function";
  const settings = mediaStream.getVideoTracks()[0]?.getSettings?.() ?? {};
  setStatus(videoStatus, `カメラを起動しました。向きの固定は${locked ? "できました" : "できませんでした"}。${settings.width ?? "?"}×${settings.height ?? "?"}。`, "success");
}

function startRecording() {
  if (!mediaStream) throw new Error("先にカメラを起動してください");
  const mimeType = selectRecorderMimeType((type) => MediaRecorder.isTypeSupported(type));
  const chunks = [];
  mediaRecorder = new MediaRecorder(mediaStream, mimeType ? { mimeType } : undefined);
  mediaRecorder.addEventListener("dataavailable", (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  });
  mediaRecorder.addEventListener("stop", async () => {
    recordButton.textContent = "録画を開始";
    recordButton.setAttribute("aria-pressed", "false");
    const blob = new Blob(chunks, { type: mediaRecorder.mimeType || mimeType || "video/mp4" });
    stopCamera();
    recordButton.disabled = true;
    await playBlob(blob);
    setStatus(videoStatus, "録画を再生できます。基準点を指定してください。", "success");
  }, { once: true });
  mediaRecorder.start(1000);
  recordButton.textContent = "録画を停止";
  recordButton.setAttribute("aria-pressed", "true");
}

startCameraButton.addEventListener("click", () => {
  startCamera().catch((error) => setStatus(videoStatus, error.message, "error"));
});

recordButton.addEventListener("click", () => {
  try {
    if (mediaRecorder && mediaRecorder.state === "recording") mediaRecorder.stop();
    else startRecording();
  } catch (error) {
    setStatus(videoStatus, error.message, "error");
  }
});

fileInput.addEventListener("change", () => {
  const file = fileInput.files?.[0];
  if (!file) return;
  stopCamera();
  playBlob(file).then(() => {
    setStatus(videoStatus, "動画を読み込みました。基準点を指定してください。", "success");
  }).catch((error) => setStatus(videoStatus, error.message, "error"));
});

playButton.addEventListener("click", () => {
  if (video.paused) video.play();
  else video.pause();
});

video.addEventListener("play", () => { playButton.textContent = "停止"; });
video.addEventListener("pause", () => { playButton.textContent = "再生"; });
video.addEventListener("timeupdate", () => {
  if (!positionInput.matches(":focus")) positionInput.value = String(video.currentTime || 0);
  drawFrame();
});
positionInput.addEventListener("input", () => {
  video.currentTime = Number(positionInput.value);
});

pointButtons.forEach((button) => {
  button.addEventListener("click", () => {
    selectedPointMode = selectedPointMode === button.dataset.point ? "" : button.dataset.point;
    updateMarkState();
  });
});

overlay.addEventListener("click", (event) => {
  if (!selectedPointMode) return;
  const point = videoPointFromEvent(event);
  if (!point) return;
  markedPoints[selectedPointMode] = point;
  markedFrameTime = video.currentTime;
  selectedPointMode = "";
  updateMarkState();
  drawFrame();
});

analyzeButton.addEventListener("click", () => {
  analyzeVideo().catch((error) => {
    analyzing = false;
    analyzeButton.disabled = !marksReady();
    setStatus(progressStatus, error.message || "解析に失敗しました", "error");
  });
});

phaseButtons.forEach((button) => {
  button.addEventListener("click", () => {
    selectedPhase = button.dataset.phase;
    const rep = selectedRep();
    if (rep) {
      video.currentTime = phaseBounds(rep, selectedPhase, analysis.barSeries).start;
    }
    renderReps();
    drawFrame();
  });
});

legChoice.addEventListener("change", () => {
  updateLegStatus();
  drawFrame();
});

liftWeightInput.addEventListener("change", () => {
  updateMarkState();
  if (!analysis?.reps.length) return;
  recomputeEstimate();
});

cameraDistanceInput.addEventListener("change", updateMarkState);
benchHeightInput.addEventListener("change", updateMarkState);

window.addEventListener("resize", drawFrame);
