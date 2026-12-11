// 生成動画の下端などに入る真っ黒な余白。床の暗い灰色は残す。
const DARK_LEVEL = 16;

export function contentBounds(imageData) {
  const { width, height, data } = imageData;
  if (!width || !height) return { x: 0, y: 0, width: 0, height: 0 };
  const step = 4;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const index = (y * width + x) * 4;
      const bright = data[index] > DARK_LEVEL || data[index + 1] > DARK_LEVEL || data[index + 2] > DARK_LEVEL;
      if (!bright) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  const full = { x: 0, y: 0, width, height };
  if (maxX < 0) return full;
  const box = {
    x: minX,
    y: minY,
    width: Math.min(width - minX, maxX - minX + step),
    height: Math.min(height - minY, maxY - minY + step),
  };
  const marginX = width * 0.04;
  const marginY = height * 0.04;
  const nearFull = box.x <= marginX
    && box.y <= marginY
    && width - (box.x + box.width) <= marginX
    && height - (box.y + box.height) <= marginY;
  if (nearFull || box.width * box.height < width * height * 0.2) return full;
  return box;
}

export function mapLandmarkFromCrop(landmark, crop, frameWidth, frameHeight) {
  if (!landmark || !crop?.width || !crop?.height || !frameWidth || !frameHeight) return landmark;
  return {
    ...landmark,
    x: (crop.x + landmark.x * crop.width) / frameWidth,
    y: (crop.y + landmark.y * crop.height) / frameHeight,
  };
}
