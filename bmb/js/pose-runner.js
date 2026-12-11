const VISION_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/vision_bundle.mjs";
const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm";
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

let landmarkerPromise = null;
let runningMode = "IMAGE";

function copyLandmark(landmark) {
  if (!landmark) return null;
  return {
    x: landmark.x,
    y: landmark.y,
    z: landmark.z,
    visibility: landmark.visibility ?? 0,
  };
}

function plainPose(result) {
  const landmarks = result?.landmarks?.[0];
  if (!landmarks) return null;
  return {
    landmarks: landmarks.map(copyLandmark),
    worldLandmarks: (result.worldLandmarks?.[0] ?? []).map(copyLandmark),
  };
}

async function createLandmarker() {
  const vision = await import(VISION_URL);
  const fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL);
  const options = (delegate) => ({
    baseOptions: {
      modelAssetPath: MODEL_URL,
      delegate,
    },
    runningMode: "IMAGE",
    numPoses: 1,
  });

  try {
    const landmarker = await vision.PoseLandmarker.createFromOptions(fileset, options("GPU"));
    return { landmarker, delegate: "GPU" };
  } catch (gpuError) {
    const landmarker = await vision.PoseLandmarker.createFromOptions(fileset, options("CPU"));
    return { landmarker, delegate: "CPU", gpuError };
  }
}

export function loadPoseLandmarker() {
  if (!landmarkerPromise) {
    landmarkerPromise = createLandmarker().catch((error) => {
      landmarkerPromise = null;
      throw error;
    });
  }
  return landmarkerPromise;
}

async function ensureMode(landmarker, mode) {
  if (runningMode === mode) return;
  await landmarker.setOptions({ runningMode: mode });
  runningMode = mode;
}

export async function detectPoseOnImage(imageSource) {
  const loaded = await loadPoseLandmarker();
  await ensureMode(loaded.landmarker, "IMAGE");
  return {
    pose: plainPose(loaded.landmarker.detect(imageSource)),
    delegate: loaded.delegate,
  };
}

export async function detectPoseOnVideo(video, timestampMs) {
  const loaded = await loadPoseLandmarker();
  await ensureMode(loaded.landmarker, "VIDEO");
  return {
    pose: plainPose(loaded.landmarker.detectForVideo(video, timestampMs)),
    delegate: loaded.delegate,
  };
}
