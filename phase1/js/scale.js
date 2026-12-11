function isPoint(point) {
  return Boolean(point) && Number.isFinite(point.x) && Number.isFinite(point.y);
}

export function estimateMillimetersPerPixel(realLengthMm, pixelDistance) {
  if (!Number.isFinite(realLengthMm) || realLengthMm <= 0) return null;
  if (!Number.isFinite(pixelDistance) || pixelDistance <= 0) return null;
  return realLengthMm / pixelDistance;
}

export function referenceTiltDegrees(floorPoint, benchTopPoint) {
  if (!isPoint(floorPoint) || !isPoint(benchTopPoint)) return null;
  const dx = benchTopPoint.x - floorPoint.x;
  const dy = floorPoint.y - benchTopPoint.y;
  if (dx === 0 && dy === 0) return null;
  return (Math.atan2(dx, dy) * 180) / Math.PI;
}

// 床面とベンチ天端を結ぶ線分を、その画像上だけの実寸方向とみなす。
// 遠近法、胸と基準線の奥行き差、レンズ歪み、カメラ距離は補正しない。
export function estimateBridgeHeightMm({ chestPoint, floorPoint, benchTopPoint, benchHeightMm }) {
  if (!isPoint(chestPoint) || !isPoint(floorPoint) || !isPoint(benchTopPoint)) return null;

  const axisX = benchTopPoint.x - floorPoint.x;
  const axisY = benchTopPoint.y - floorPoint.y;
  const pixelDistance = Math.hypot(axisX, axisY);
  const millimetersPerPixel = estimateMillimetersPerPixel(benchHeightMm, pixelDistance);
  const tiltDegrees = referenceTiltDegrees(floorPoint, benchTopPoint);
  if (millimetersPerPixel == null || tiltDegrees == null) return null;

  const unitX = axisX / pixelDistance;
  const unitY = axisY / pixelDistance;
  const offsetX = chestPoint.x - benchTopPoint.x;
  const offsetY = chestPoint.y - benchTopPoint.y;
  const pixelsAboveBench = offsetX * unitX + offsetY * unitY;

  return {
    estimatedHeightMm: pixelsAboveBench * millimetersPerPixel,
    millimetersPerPixel,
    tiltDegrees,
    benchTopIsAboveFloor: benchTopPoint.y < floorPoint.y,
  };
}
