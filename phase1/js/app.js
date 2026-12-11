import { collectCapabilities, selectRecorderMimeType } from "../../bmb/js/capability.js";
import { drawAnnotations } from "../../bmb/js/overlay.js";
import { createPointDelta, resolveCameraSideLeg } from "../../bmb/js/pose-side.js";
import { detectPoseOnImage, detectPoseOnVideo } from "../../bmb/js/pose-runner.js";
import {
  TRACK_FB_LIMIT,
  TRACK_JUMP_LIMIT,
  TRACK_MAX_EDGE,
  createLucasKanadeTracker,
  loadOpenCv,
  runSyntheticTrackingCheck,
} from "../../bmb/js/point-tracker.js";
import { recordCanvasClip } from "./recording.js";
import { estimateBridgeHeightMm } from "./scale.js";

const video = document.querySelector("#preview");
const overlay = document.querySelector("#overlay");
const stageEmpty = document.querySelector("#stage-empty");
const capabilityList = document.querySelector("#capability-list");
const capabilityStatus = document.querySelector("#capability-status");
const videoStatus = document.querySelector("#video-status");
const poseStatus = document.querySelector("#pose-status");
const poseLog = document.querySelector("#pose-log");
const trackStatus = document.querySelector("#track-status");
const scaleResult = document.querySelector("#scale-result");
const sampleCanvas = document.querySelector("#sample-canvas");
const fileInput = document.querySelector("#video-file");
const benchHeightInput = document.querySelector("#bench-height");
const positionInput = document.querySelector("#playback-position");
const playbackControls = document.querySelector("#playback-controls");
const playButton = document.querySelector("#play-toggle");
const cameraButton = document.querySelector("#start-camera");
const recordButton = document.querySelector("#record-toggle");
const syntheticRecordButton = document.querySelector("#synthetic-record");
const samplePoseButton = document.querySelector("#sample-pose");
const framePoseButton = document.querySelector("#frame-pose");
const poseRecordButton = document.querySelector("#pose-record-toggle");
const sideSelect = document.querySelector("#camera-side");
const trackButton = document.querySelector("#track-toggle");
const syntheticTrackButton = document.querySelector("#synthetic-track");
const pointButtons = [...document.querySelectorAll("[data-point]")];

const overlayContext = overlay.getContext("2d");
const workCanvas = document.createElement("canvas");
const workContext = workCanvas.getContext("2d", { willReadFrequently: true });

const markedPoints = { bar: null, chest: null, floor: null, benchTop: null };
const trackState = {
  bar: { lost: false, trail: [] },
  chest: { lost: false, trail: [] },
};
let mediaStream = null;
let mediaRecorder = null;
let objectUrl = null;
let sourceKind = "none";
let tracker = null;
let openCvApi = null;
let isPointTracking = false;
let isPoseRecording = false;
let selectedPointMode = "";
let poseSamples = [];
let poseClock = 0;
let lastMediaTime = -1;
let currentLeg = null;
let frameLoop = null;
let didLockOrientation = false;

function setStatus(element, message, tone = "") {
  element.textContent = message;
  element.classList.toggle("is-error", tone === "error");
  element.classList.toggle("is-success", tone === "success");
}

function browserEnv() {
  return {
    isSecureContext: window.isSecureContext,
    userAgent: navigator.userAgent,
    hasGetUserMedia: Boolean(navigator.mediaDevices?.getUserMedia),
    hasMediaRecorder: typeof MediaRecorder === "function",
    isTypeSupported: typeof MediaRecorder?.isTypeSupported === "function"
      ? (type) => MediaRecorder.isTypeSupported(type)
      : null,
    hasVideoFrameCallback: typeof video.requestVideoFrameCallback === "function",
    hasOrientationLock: typeof screen.orientation?.lock === "function",
    hardwareConcurrency: navigator.hardwareConcurrency ?? null,
  };
}

function renderCapabilities() {
  const caps = collectCapabilities(browserEnv());
  const rows = [
    ["安全な接続（HTTPS / localhost）", caps.isSecureContext ? "はい" : "いいえ"],
    ["カメラ API", caps.hasGetUserMedia ? "あり" : "なし"],
    ["MediaRecorder", caps.hasMediaRecorder ? "あり" : "なし"],
    ["選ばれる録画形式", caps.selectedMimeType || "対応形式なし"],
    ["動画フレームコールバック", caps.hasVideoFrameCallback ? "あり" : "なし"],
    ["画面向き固定 API", caps.hasOrientationLock ? "関数はある" : "関数はない"],
    ["CPU コア数", caps.hardwareConcurrency == null ? "不明" : String(caps.hardwareConcurrency)],
  ];
  capabilityList.replaceChildren();
  rows.forEach(([label, value]) => {
    const term = document.createElement("dt");
    const description = document.createElement("dd");
    term.textContent = label;
    description.textContent = value;
    capabilityList.append(term, description);
  });
  const mimeText = caps.mimeSupport
    .map((item) => `${item.supported ? "対応" : "非対応"}  ${item.type}`)
    .join("\n");
  setStatus(
    capabilityStatus,
    `${mimeText}\n\n${caps.userAgent}`,
    caps.isSecureContext && caps.hasGetUserMedia ? "success" : "",
  );
}

function syncStage() {
  const hasFrame = video.videoWidth > 0 && video.videoHeight > 0;
  stageEmpty.hidden = hasFrame;
  playbackControls.hidden = sourceKind !== "playback";
  if (!hasFrame) return;
  overlay.width = video.videoWidth;
  overlay.height = video.videoHeight;
  drawOverlay();
}

function drawOverlay() {
  if (!overlay.width || !overlay.height) return;
  overlayContext.clearRect(0, 0, overlay.width, overlay.height);
  drawAnnotations(overlayContext, {
    width: overlay.width,
    height: overlay.height,
    points: markedPoints,
    trails: {
      bar: trackState.bar.trail,
      chest: trackState.chest.trail,
    },
    lost: {
      bar: trackState.bar.lost,
      chest: trackState.chest.lost,
    },
    leg: currentLeg,
    kneeArrow: kneeArrow(),
  });
}

function kneeArrow() {
  if (poseSamples.length < 2) return null;
  return {
    from: poseSamples[0].knee,
    to: poseSamples[poseSamples.length - 1].knee,
  };
}

function clearAnalysis() {
  markedPoints.bar = null;
  markedPoints.chest = null;
  markedPoints.floor = null;
  markedPoints.benchTop = null;
  trackState.bar = { lost: false, trail: [] };
  trackState.chest = { lost: false, trail: [] };
  poseSamples = [];
  currentLeg = null;
  lastMediaTime = -1;
  if (tracker) tracker.reset();
  isPointTracking = false;
  isPoseRecording = false;
  updateRunButtons();
  poseLog.textContent = "";
  updateScale();
}

function stopCamera() {
  if (mediaStream) {
    mediaStream.getTracks().forEach((track) => track.stop());
    mediaStream = null;
  }
  if (video.srcObject) video.srcObject = null;
}

async function releaseOrientationLock() {
  if (!didLockOrientation) return;
  didLockOrientation = false;
  try {
    screen.orientation.unlock();
  } catch (error) {
    console.error(error);
  }
}

async function tryLockLandscape() {
  if (typeof screen.orientation?.lock !== "function") return false;
  try {
    await screen.orientation.lock("landscape");
    didLockOrientation = true;
    return true;
  } catch (error) {
    didLockOrientation = false;
    return false;
  }
}

function playBlob(blob) {
  return new Promise((resolve, reject) => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(blob);
    const onReady = () => {
      video.removeEventListener("error", onError);
      if (!video.videoWidth || !video.videoHeight) {
        reject(new Error("動画のサイズを取得できませんでした"));
        return;
      }
      sourceKind = "playback";
      positionInput.disabled = false;
      positionInput.max = String(Number.isFinite(video.duration) ? video.duration : 0);
      syncStage();
      resolve({
        width: video.videoWidth,
        height: video.videoHeight,
        duration: video.duration,
        type: blob.type || "不明",
        size: blob.size,
      });
    };
    const onError = () => {
      video.removeEventListener("loadedmetadata", onReady);
      reject(new Error("この動画を再生できませんでした。形式がブラウザに合っていない可能性があります"));
    };
    video.addEventListener("loadedmetadata", onReady, { once: true });
    video.addEventListener("error", onError, { once: true });
    video.srcObject = null;
    video.src = objectUrl;
    video.muted = true;
    video.playsInline = true;
  });
}

async function startCamera() {
  if (!window.isSecureContext) {
    throw new Error("カメラには HTTPS か localhost が必要です");
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("このブラウザはカメラ API に対応していません");
  }
  stopRecording();
  stopFrameWatch();
  clearAnalysis();
  stopCamera();
  if (objectUrl) {
    URL.revokeObjectURL(objectUrl);
    objectUrl = null;
  }
  video.pause();
  video.removeAttribute("src");
  const locked = await tryLockLandscape();
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: { ideal: "environment" },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
  });
  mediaStream = stream;
  sourceKind = "camera";
  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  await video.play();
  syncStage();
  const settings = stream.getVideoTracks()[0]?.getSettings?.() ?? {};
  const facing = settings.facingMode || "不明";
  recordButton.disabled = typeof MediaRecorder !== "function";
  setStatus(
    videoStatus,
    `カメラを起動しました。向きの固定: ${locked ? "できた" : "できなかった"}。トラック ${settings.width ?? "?"}×${settings.height ?? "?"}、facingMode ${facing}。表示 ${video.videoWidth}×${video.videoHeight}。`,
    "success",
  );
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== "inactive") mediaRecorder.stop();
}

function startRecording() {
  if (!mediaStream) throw new Error("先にカメラを起動してください");
  if (typeof MediaRecorder !== "function") throw new Error("このブラウザは録画に対応していません");
  const mimeType = selectRecorderMimeType((type) => MediaRecorder.isTypeSupported(type));
  const chunks = [];
  mediaRecorder = new MediaRecorder(mediaStream, mimeType ? { mimeType } : undefined);
  mediaRecorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  mediaRecorder.onstop = async () => {
    recordButton.textContent = "録画を開始";
    recordButton.setAttribute("aria-pressed", "false");
    const blob = new Blob(chunks, { type: mediaRecorder.mimeType || mimeType || "video/mp4" });
    stopCamera();
    await releaseOrientationLock();
    try {
      const info = await playBlob(blob);
      setStatus(
        videoStatus,
        `録画を再生しています。${info.width}×${info.height}、${info.duration.toFixed(2)}秒、${info.type}、${info.size}バイト。`,
        "success",
      );
    } catch (error) {
      setStatus(videoStatus, error.message, "error");
    }
  };
  // Safari の MP4 は、区切りなしの長い録画で映像が途中から止まる報告がある。
  mediaRecorder.start(1000);
  recordButton.textContent = "録画を停止";
  recordButton.setAttribute("aria-pressed", "true");
  setStatus(videoStatus, `録画中です。形式: ${mediaRecorder.mimeType || mimeType || "ブラウザ既定"}。`);
}

async function runSyntheticRecording() {
  stopRecording();
  stopFrameWatch();
  clearAnalysis();
  stopCamera();
  await releaseOrientationLock();
  const blob = await recordCanvasClip({
    durationMs: 1000,
    timesliceMs: 200,
    drawFrame(context, width, height, elapsed) {
      context.fillStyle = "#2c2825";
      context.fillRect(0, 0, width, height);
      context.fillStyle = "#f4f1ea";
      context.fillRect(20 + elapsed * 0.12, 70, 28, 28);
    },
  });
  const info = await playBlob(blob);
  await video.play();
  setStatus(
    videoStatus,
    `合成動画を録画して再生しました。${info.width}×${info.height}、${info.type}、${info.size}バイト。`,
    "success",
  );
}

function pointerToVideoPoint(event) {
  if (!overlay.width || !overlay.height) return null;
  const rect = overlay.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  return {
    x: (event.clientX - rect.left) * (overlay.width / rect.width),
    y: (event.clientY - rect.top) * (overlay.height / rect.height),
  };
}

function updateScale() {
  const benchHeightMm = Number(benchHeightInput.value);
  const result = estimateBridgeHeightMm({
    chestPoint: markedPoints.chest,
    floorPoint: markedPoints.floor,
    benchTopPoint: markedPoints.benchTop,
    benchHeightMm,
  });
  if (!result) {
    setStatus(scaleResult, "床面、ベンチ天端、胸のトップ、ベンチの高さ（mm）が揃うと推定値を出します。");
    return;
  }
  const lines = [
    `推定高さ: ${result.estimatedHeightMm.toFixed(1)} mm`,
    `換算: 1 px あたり ${result.millimetersPerPixel.toFixed(3)} mm`,
    `基準線の傾き: 画像の垂直から ${result.tiltDegrees.toFixed(1)}°`,
  ];
  if (result.estimatedHeightMm < 0) {
    lines.push("負の値は、指定した点が基準線の床側にあることを示します。");
  }
  if (!result.benchTopIsAboveFloor) {
    lines.push("ベンチ天端が床面より下に見えます。点の指定を確認してください。");
  }
  if (Math.abs(result.tiltDegrees) > 15) {
    lines.push("基準線が画像の垂直から大きく傾いています。カメラの回転か、点の位置を確認してください。");
  }
  lines.push("遠近法、奥行きの差、レンズの歪みは補正していません。この値は推定であり、精度は保証しません。");
  setStatus(scaleResult, lines.join("\n"));
}

function formatJoint(joint) {
  if (!joint) return "なし";
  return `(${joint.x.toFixed(3)}, ${joint.y.toFixed(3)}, z ${joint.z.toFixed(3)}, 可視 ${joint.visibility.toFixed(2)})`;
}

function formatPx(point) {
  if (!point) return "なし";
  return `(${point.x.toFixed(1)}, ${point.y.toFixed(1)})`;
}

function sideLabel(side) {
  if (side === "left") return "本人の左";
  if (side === "right") return "本人の右";
  return "不明";
}

function describeLeg(leg, width, height) {
  if (!leg) return "人が検出されませんでした";
  const knee = { x: leg.knee.x * width, y: leg.knee.y * height };
  const lines = [
    `選択: ${sideLabel(leg.side)}（${leg.selection === "auto" ? "自動" : "手動"}）`,
    `膝の可視性: ${leg.knee.visibility.toFixed(2)}`,
    `カメラに近い側の自動判定: ${leg.unstableDepth ? "奥行き差が小さく不安定" : "奥行き差あり"}`,
    `肩 正規化 ${formatJoint(leg.shoulder)}`,
    `肘 正規化 ${formatJoint(leg.elbow)}`,
    `手首 正規化 ${formatJoint(leg.wrist)}`,
    `股関節 正規化 ${formatJoint(leg.hip)}`,
    `膝 正規化 ${formatJoint(leg.knee)}`,
    `足首 正規化 ${formatJoint(leg.ankle)}`,
    `画像上の膝 ${formatPx(knee)}`,
  ];
  if (leg.lowConfidence) lines.push("可視性が低いため、関節位置は不確かです。");
  return lines.join("\n");
}

function rememberVideoLeg(leg) {
  if (!leg || !video.videoWidth || !video.videoHeight) {
    currentLeg = null;
    return;
  }
  currentLeg = {
    hip: scaleJoint(leg.hip, video.videoWidth, video.videoHeight),
    knee: scaleJoint(leg.knee, video.videoWidth, video.videoHeight),
    ankle: scaleJoint(leg.ankle, video.videoWidth, video.videoHeight),
  };
}

function posePreference() {
  return sideSelect.value || "auto";
}

async function runSamplePose() {
  setStatus(poseStatus, "サンプル画像と姿勢推定モデルを読み込んでいます。");
  const image = await loadImage("fixtures/sample-pose.jpg");
  const detected = await detectPoseOnImage(image);
  const context = sampleCanvas.getContext("2d");
  sampleCanvas.width = image.naturalWidth;
  sampleCanvas.height = image.naturalHeight;
  context.drawImage(image, 0, 0);
  const leg = detected.pose
    ? resolveCameraSideLeg(detected.pose.landmarks, posePreference())
    : null;
  const pixelLeg = leg
    ? {
      hip: scaleJoint(leg.hip, image.naturalWidth, image.naturalHeight),
      knee: scaleJoint(leg.knee, image.naturalWidth, image.naturalHeight),
      ankle: scaleJoint(leg.ankle, image.naturalWidth, image.naturalHeight),
    }
    : null;
  drawAnnotations(context, {
    width: image.naturalWidth,
    height: image.naturalHeight,
    points: {},
    trails: {},
    lost: {},
    leg: pixelLeg,
    kneeArrow: null,
  });
  const worldIndex = leg?.side === "right" ? 26 : leg?.side === "left" ? 25 : -1;
  const worldKnee = worldIndex >= 0 ? detected.pose?.worldLandmarks?.[worldIndex] : null;
  poseLog.textContent = [
    `delegate: ${detected.delegate}`,
    describeLeg(leg, image.naturalWidth, image.naturalHeight),
    worldKnee
      ? `腰中心からの相対座標（床面基準ではない） 膝 (${worldKnee.x.toFixed(3)}, ${worldKnee.y.toFixed(3)}, ${worldKnee.z.toFixed(3)}) m`
      : "腰中心からの相対座標は返りませんでした",
  ].join("\n");
  setStatus(
    poseStatus,
    detected.pose ? "サンプル画像から関節点を取得しました。" : "サンプル画像では人を検出できませんでした。",
    detected.pose ? "success" : "error",
  );
}

function scaleJoint(joint, width, height) {
  return { x: joint.x * width, y: joint.y * height, z: joint.z, visibility: joint.visibility };
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("サンプル画像を読み込めませんでした"));
    image.src = src;
  });
}

async function detectCurrentFrame() {
  if (sourceKind === "none" || video.readyState < 2) {
    throw new Error("先に動画を表示してください");
  }
  const detected = await detectPoseOnVideo(video, nextPoseTimestamp());
  const leg = detected.pose
    ? resolveCameraSideLeg(detected.pose.landmarks, posePreference())
    : null;
  rememberVideoLeg(leg);
  poseLog.textContent = [
    `delegate: ${detected.delegate}`,
    `mediaTime: ${video.currentTime.toFixed(3)} 秒`,
    describeLeg(leg, video.videoWidth, video.videoHeight),
  ].join("\n");
  drawOverlay();
  setStatus(
    poseStatus,
    detected.pose ? "表示中のフレームから関節点を取得しました。" : "このフレームでは人を検出できませんでした。",
    detected.pose ? "success" : "error",
  );
}

function nextPoseTimestamp() {
  poseClock = Math.max(poseClock + 1, performance.now());
  return poseClock;
}

function recordPoseSample(pose, mediaTime, elapsedMs, delegate) {
  const leg = pose ? resolveCameraSideLeg(pose.landmarks, posePreference()) : null;
  if (leg) {
    rememberVideoLeg(leg);
    poseSamples.push({ mediaTime, knee: currentLeg.knee });
  }
  const delta = poseSamples.length >= 2
    ? createPointDelta(poseSamples[0].knee, poseSamples[poseSamples.length - 1].knee)
    : null;
  const lines = [
    `delegate: ${delegate}`,
    `記録数: ${poseSamples.length}`,
    `直近処理: ${elapsedMs.toFixed(0)} ms`,
    describeLeg(leg, video.videoWidth, video.videoHeight),
  ];
  if (delta) lines.push(`記録開始からの膝の移動: dx ${delta.dx.toFixed(1)} px, dy ${delta.dy.toFixed(1)} px`);
  poseLog.textContent = lines.join("\n");
}

function captureFrame() {
  const srcWidth = video.videoWidth;
  const srcHeight = video.videoHeight;
  if (!srcWidth || !srcHeight) return null;
  const scale = Math.min(1, TRACK_MAX_EDGE / Math.max(srcWidth, srcHeight));
  workCanvas.width = Math.max(1, Math.round(srcWidth * scale));
  workCanvas.height = Math.max(1, Math.round(srcHeight * scale));
  workContext.drawImage(video, 0, 0, workCanvas.width, workCanvas.height);
  return {
    imageData: workContext.getImageData(0, 0, workCanvas.width, workCanvas.height),
    scale,
  };
}

function applyTracks(tracks) {
  tracks.forEach((track) => {
    if (!trackState[track.id]) return;
    trackState[track.id] = { lost: track.lost, trail: track.trail };
    if (!track.lost) markedPoints[track.id] = { x: track.x, y: track.y };
  });
  updateScale();
}

async function ensureTracker() {
  if (!openCvApi) openCvApi = await loadOpenCv();
  if (!tracker) tracker = createLucasKanadeTracker(openCvApi);
  return tracker;
}

async function startPointTracking() {
  if (sourceKind !== "playback" || video.readyState < 2) {
    throw new Error("追跡するには、再生できる動画が必要です");
  }
  if (!markedPoints.bar && !markedPoints.chest) {
    throw new Error("バーの端か胸のトップを先に指定してください");
  }
  setStatus(trackStatus, "OpenCV.js を読み込んでいます。");
  const activeTracker = await ensureTracker();
  activeTracker.reset();
  const frame = captureFrame();
  if (!frame) throw new Error("映像のフレームを取得できません");
  activeTracker.seed(frame.imageData);
  if (markedPoints.bar) activeTracker.setPoint("bar", markedPoints.bar.x, markedPoints.bar.y, frame.scale);
  if (markedPoints.chest) activeTracker.setPoint("chest", markedPoints.chest.x, markedPoints.chest.y, frame.scale);
  trackState.bar.lost = !markedPoints.bar;
  trackState.chest.lost = !markedPoints.chest;
  isPointTracking = true;
  updateRunButtons();
  if (video.paused) await video.play();
  startFrameWatch();
  setStatus(trackStatus, "指定点を追跡しています。再生位置を動かすと、点が外れたと判定されることがあります。");
}

function stopPointTracking() {
  isPointTracking = false;
  updateRunButtons();
  if (!isPoseRecording) stopFrameWatch();
  setStatus(trackStatus, "追跡を止めました。");
}

async function runSyntheticTracking() {
  setStatus(trackStatus, "OpenCV.js を読み込み、合成映像で追跡しています。");
  const cv = await loadOpenCv();
  const result = runSyntheticTrackingCheck(cv);
  const lines = [
    result.visiblePassed
      ? `動く印の追跡: 成功。終端誤差 ${result.visible.endErrorPx.toFixed(2)} px。`
      : `動く印の追跡: 失敗。外れ ${result.visible.lost ? "はい" : "いいえ"}、終端誤差 ${result.visible.endErrorPx.toFixed(2)} px。`,
    `印を消したあとの判定: 外れ ${result.hidden.lost ? "はい" : "いいえ"}、位置 (${result.hidden.x.toFixed(1)}, ${result.hidden.y.toFixed(1)})。`,
    `印が1フレームで大きく飛んだあとの判定: 外れ ${result.jumped.lost ? "はい" : "いいえ"}、位置 (${result.jumped.x.toFixed(1)}, ${result.jumped.y.toFixed(1)})。`,
    `往復誤差が ${TRACK_FB_LIMIT} pxを超えるフレームは採用しません。往復が合うのに縮小画像上で ${TRACK_JUMP_LIMIT} pxを超えて動いた点は、追跡をやめます。`,
  ];
  setStatus(trackStatus, lines.join("\n"), result.visiblePassed ? "success" : "error");
}

function updateRunButtons() {
  poseRecordButton.textContent = isPoseRecording ? "関節の記録を停止" : "再生しながら関節を記録";
  poseRecordButton.setAttribute("aria-pressed", String(isPoseRecording));
  trackButton.textContent = isPointTracking ? "追跡を停止" : "追跡を開始";
  trackButton.setAttribute("aria-pressed", String(isPointTracking));
  pointButtons.forEach((button) => {
    const selected = button.dataset.point === selectedPointMode;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  overlay.classList.toggle("is-targeting", Boolean(selectedPointMode));
}

function stopFrameWatch() {
  if (!frameLoop) return;
  frameLoop.stopped = true;
  if (frameLoop.kind === "video" && typeof video.cancelVideoFrameCallback === "function") {
    video.cancelVideoFrameCallback(frameLoop.id);
  } else {
    cancelAnimationFrame(frameLoop.id);
  }
  frameLoop = null;
}

function startFrameWatch() {
  stopFrameWatch();
  const loop = { stopped: false, id: 0, kind: "raf" };
  frameLoop = loop;

  const schedule = () => {
    if (loop.stopped) return;
    if (typeof video.requestVideoFrameCallback === "function") {
      loop.kind = "video";
      loop.id = video.requestVideoFrameCallback(() => {
        step();
      });
      return;
    }
    loop.kind = "raf";
    loop.id = requestAnimationFrame(() => {
      step();
    });
  };

  const step = async () => {
    if (loop.stopped) return;
    try {
      await processFrame();
    } catch (error) {
      console.error(error);
      isPoseRecording = false;
      isPointTracking = false;
      updateRunButtons();
      setStatus(poseStatus, error.message, "error");
      return;
    }
    if (!loop.stopped && (isPoseRecording || isPointTracking) && !video.paused && !video.ended) schedule();
  };

  schedule();
}

async function processFrame() {
  if (video.readyState < 2 || video.paused || video.ended) return;
  const mediaTime = video.currentTime;
  if (mediaTime === lastMediaTime) return;
  lastMediaTime = mediaTime;

  if (isPointTracking && tracker) {
    const frame = captureFrame();
    if (frame) applyTracks(tracker.track(frame.imageData, frame.scale));
  }
  if (isPoseRecording) {
    const started = performance.now();
    const detected = await detectPoseOnVideo(video, nextPoseTimestamp());
    recordPoseSample(detected.pose, mediaTime, performance.now() - started, detected.delegate);
  }
  drawOverlay();
}

function selectPointMode(mode) {
  selectedPointMode = selectedPointMode === mode ? "" : mode;
  updateRunButtons();
}

async function onPointSelected(point) {
  if (isPointTracking) {
    stopPointTracking();
    setStatus(trackStatus, "点を指定したので追跡を止めました。もう一度「追跡を開始」を押してください。");
  }
  video.pause();
  const mode = selectedPointMode;
  markedPoints[mode] = point;
  if (mode === "bar" || mode === "chest") {
    trackState[mode] = { lost: false, trail: [point] };
  }
  updateScale();
  drawOverlay();
}

async function togglePoseRecording() {
  if (isPoseRecording) {
    isPoseRecording = false;
    updateRunButtons();
    if (!isPointTracking) stopFrameWatch();
    setStatus(poseStatus, "関節の記録を止めました。", "success");
    return;
  }
  if (sourceKind !== "playback" || video.readyState < 2) {
    throw new Error("記録するには、再生できる動画が必要です");
  }
  setStatus(poseStatus, "姿勢推定モデルを読み込んでいます。");
  await detectPoseOnVideo(video, nextPoseTimestamp());
  poseSamples = [];
  isPoseRecording = true;
  updateRunButtons();
  if (video.paused) await video.play();
  startFrameWatch();
  setStatus(poseStatus, "再生しながら関節を記録しています。処理が追いつかないフレームは飛ばします。");
}

function bindExclusive(button, statusElement, task) {
  button.addEventListener("click", async () => {
    if (button.disabled) return;
    button.disabled = true;
    try {
      await task();
    } catch (error) {
      console.error(error);
      setStatus(statusElement, error instanceof Error ? error.message : "処理に失敗しました", "error");
    } finally {
      button.disabled = false;
    }
  });
}

function updateOrientationClass() {
  document.body.classList.toggle("is-portrait", window.matchMedia("(orientation: portrait)").matches);
}

function init() {
  renderCapabilities();
  updateOrientationClass();
  updateScale();
  updateRunButtons();
  window.matchMedia("(orientation: portrait)").addEventListener("change", updateOrientationClass);

  document.querySelector("#refresh-capability").addEventListener("click", renderCapabilities);
  bindExclusive(cameraButton, videoStatus, startCamera);
  bindExclusive(syntheticRecordButton, videoStatus, runSyntheticRecording);
  bindExclusive(samplePoseButton, poseStatus, runSamplePose);
  bindExclusive(framePoseButton, poseStatus, detectCurrentFrame);
  bindExclusive(syntheticTrackButton, trackStatus, runSyntheticTracking);

  recordButton.addEventListener("click", () => {
    try {
      if (mediaRecorder && mediaRecorder.state === "recording") stopRecording();
      else startRecording();
    } catch (error) {
      setStatus(videoStatus, error.message, "error");
    }
  });

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    stopRecording();
    stopFrameWatch();
    clearAnalysis();
    stopCamera();
    await releaseOrientationLock();
    try {
      const info = await playBlob(file);
      setStatus(
        videoStatus,
        `ファイルを読み込みました。${info.width}×${info.height}、${Number.isFinite(info.duration) ? info.duration.toFixed(2) : "?"}秒、${file.type || info.type}、${file.size}バイト。`,
        "success",
      );
    } catch (error) {
      setStatus(videoStatus, error.message, "error");
    }
  });

  playButton.addEventListener("click", async () => {
    try {
      if (video.paused) {
        await video.play();
        if (isPoseRecording || isPointTracking) startFrameWatch();
      } else {
        video.pause();
      }
    } catch (error) {
      setStatus(videoStatus, error.message, "error");
    }
  });

  video.addEventListener("timeupdate", () => {
    if (!Number.isFinite(video.duration)) return;
    positionInput.max = String(video.duration);
    positionInput.value = String(video.currentTime);
    playButton.textContent = video.paused ? "再生" : "一時停止";
  });

  positionInput.addEventListener("input", () => {
    if (!Number.isFinite(video.duration)) return;
    video.currentTime = Number(positionInput.value);
  });

  pointButtons.forEach((button) => {
    button.addEventListener("click", () => selectPointMode(button.dataset.point));
  });

  overlay.addEventListener("pointerdown", (event) => {
    if (!selectedPointMode) return;
    const point = pointerToVideoPoint(event);
    if (!point) return;
    onPointSelected(point);
  });

  poseRecordButton.addEventListener("click", async () => {
    poseRecordButton.disabled = true;
    try {
      await togglePoseRecording();
    } catch (error) {
      console.error(error);
      setStatus(poseStatus, error.message, "error");
    } finally {
      poseRecordButton.disabled = false;
    }
  });

  trackButton.addEventListener("click", async () => {
    trackButton.disabled = true;
    try {
      if (isPointTracking) stopPointTracking();
      else await startPointTracking();
    } catch (error) {
      console.error(error);
      setStatus(trackStatus, error.message, "error");
    } finally {
      trackButton.disabled = false;
    }
  });

  benchHeightInput.addEventListener("input", updateScale);
  sideSelect.addEventListener("change", () => {
    if (poseSamples.length > 0) {
      setStatus(poseStatus, "カメラ側の選択を変えました。もう一度検出すると、表示へ反映されます。");
    }
  });
}

init();
