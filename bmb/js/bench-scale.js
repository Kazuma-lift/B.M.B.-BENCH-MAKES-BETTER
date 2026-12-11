export const PROVISIONAL_VERTICAL_FOV_DEGREES = 38;

// 胸の点はほとんど動かない。これを超えた更新は、バーなど別の模様へ乗り移ったものとして捨てる。
export const CHEST_TRAVEL_LIMIT_MM = 40;

// 真横・水平の撮影で、バーと胸がカメラから入力距離だけ離れているとみなす。
// 縦画角は端末から取れないため、スマホの横動画としての暫定値を使う。
export function millimetersPerPixelFromCamera({
  distanceMm,
  frameHeightPx,
  verticalFovDegrees = PROVISIONAL_VERTICAL_FOV_DEGREES,
}) {
  if (!Number.isFinite(distanceMm) || distanceMm <= 0) return null;
  if (!Number.isFinite(frameHeightPx) || frameHeightPx <= 0) return null;
  if (!Number.isFinite(verticalFovDegrees) || verticalFovDegrees <= 0 || verticalFovDegrees >= 180) return null;
  const halfAngle = (verticalFovDegrees * Math.PI) / 360;
  return (2 * distanceMm * Math.tan(halfAngle)) / frameHeightPx;
}

export function chestPointStaysNearMark({
  seed,
  point,
  millimetersPerPixel,
  limitMm = CHEST_TRAVEL_LIMIT_MM,
}) {
  if (!seed || !point) return false;
  if (!Number.isFinite(millimetersPerPixel) || millimetersPerPixel <= 0) return false;
  if (!Number.isFinite(limitMm) || limitMm <= 0) return false;
  const travelMm = Math.hypot(point.x - seed.x, point.y - seed.y) * millimetersPerPixel;
  return travelMm <= limitMm;
}
