const VISIBILITY_MIN = 0.5;
export const DEPTH_GAP_UNSTABLE = 0.03;

const SIDE_INDEX = {
  left: { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27 },
  right: { shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28 },
};

function hasLandmark(landmark) {
  return Boolean(landmark)
    && Number.isFinite(landmark.x)
    && Number.isFinite(landmark.y)
    && Number.isFinite(landmark.z);
}

function readSide(landmarks, side) {
  const index = SIDE_INDEX[side];
  const joints = { side };
  Object.entries(index).forEach(([name, landmarkIndex]) => {
    joints[name] = landmarks[landmarkIndex];
  });
  return joints;
}

export function isCameraSideUnstable(leftKnee, rightKnee) {
  if (!hasLandmark(leftKnee) || !hasLandmark(rightKnee)) return true;
  return Math.abs(leftKnee.z - rightKnee.z) < DEPTH_GAP_UNSTABLE;
}

// MediaPipeの左右は本人の左右。zが小さいほどカメラに近い。
export function selectCameraSideLeg(landmarks) {
  if (!Array.isArray(landmarks) || landmarks.length < 29) return null;

  const legs = ["left", "right"].map((side) => readSide(landmarks, side)).filter((leg) => hasLandmark(leg.knee));
  if (legs.length === 0) return null;

  const visible = legs.filter((leg) => (leg.knee.visibility ?? 0) >= VISIBILITY_MIN);
  const pool = visible.length > 0 ? visible : legs;
  const selected = pool.reduce((nearest, leg) => (leg.knee.z < nearest.knee.z ? leg : nearest));
  const left = readSide(landmarks, "left");
  const right = readSide(landmarks, "right");

  return {
    ...selected,
    selection: "auto",
    lowConfidence: visible.length === 0,
    unstableDepth: isCameraSideUnstable(left.knee, right.knee),
  };
}

export function resolveCameraSideLeg(landmarks, preference = "auto") {
  if (!Array.isArray(landmarks) || landmarks.length < 29) return null;
  if (preference !== "left" && preference !== "right") return selectCameraSideLeg(landmarks);

  const selected = readSide(landmarks, preference);
  if (!hasLandmark(selected.knee)) return null;
  const left = readSide(landmarks, "left");
  const right = readSide(landmarks, "right");
  return {
    ...selected,
    selection: "manual",
    lowConfidence: (selected.knee.visibility ?? 0) < VISIBILITY_MIN,
    unstableDepth: isCameraSideUnstable(left.knee, right.knee),
  };
}

// 真横のベンチでは脚は横へ伸びる。下の余白へ垂れた推定は人物の脚ではない。
export function sideBenchLeg(leg) {
  const joints = [leg?.hip, leg?.knee, leg?.ankle];
  if (joints.some((joint) => !hasLandmark(joint))) return false;
  if (joints.some((joint) => (joint.visibility ?? 0) < VISIBILITY_MIN)) return false;
  if (joints.some((joint) => joint.x < 0 || joint.x > 1 || joint.y < 0 || joint.y > 1)) return false;
  const spanX = Math.abs(leg.ankle.x - leg.hip.x);
  const spanY = Math.abs(leg.ankle.y - leg.hip.y);
  return spanX > spanY && spanX > 0.05;
}

export function createPointDelta(fromPoint, toPoint) {
  if (!fromPoint || !toPoint) return null;
  if (![fromPoint.x, fromPoint.y, toPoint.x, toPoint.y].every(Number.isFinite)) return null;
  return {
    dx: toPoint.x - fromPoint.x,
    dy: toPoint.y - fromPoint.y,
  };
}
