function unitOf(width, height) {
  return Math.max(width, height) / 360;
}

function traceSegment(ctx, from, to) {
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
}

function strokeWithOutline(ctx, color, lineWidth) {
  ctx.lineWidth = lineWidth + Math.max(2, lineWidth * 0.8);
  ctx.strokeStyle = "rgba(0, 0, 0, 0.8)";
  ctx.stroke();
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function drawLabel(ctx, text, x, y, unit) {
  ctx.font = `${Math.round(14 * unit)}px sans-serif`;
  ctx.lineWidth = Math.max(3, 3 * unit);
  ctx.strokeStyle = "rgba(0, 0, 0, 0.85)";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(text, x, y);
}

function drawPoint(ctx, point, color, label, unit) {
  if (!point) return;
  const radius = 5 * unit;
  ctx.beginPath();
  ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0, 0, 0, 0.8)";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(point.x, point.y, radius * 0.62, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  if (label) drawLabel(ctx, label, point.x + 8 * unit, point.y - 8 * unit, unit);
}

function drawTrail(ctx, trail, color, unit) {
  if (!trail || trail.length < 2) return;
  ctx.beginPath();
  trail.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  strokeWithOutline(ctx, color, 2.5 * unit);
}

function drawArrow(ctx, from, to, color, unit) {
  if (!from || !to) return;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length < 1) return;
  const ux = dx / length;
  const uy = dy / length;
  const shaft = 48 * unit;
  const head = 16 * unit;
  const tip = { x: from.x + ux * shaft, y: from.y + uy * shaft };
  traceSegment(ctx, from, tip);
  strokeWithOutline(ctx, color, 3 * unit);
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(tip.x - ux * head - uy * head * 0.6, tip.y - uy * head + ux * head * 0.6);
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(tip.x - ux * head + uy * head * 0.6, tip.y - uy * head - ux * head * 0.6);
  strokeWithOutline(ctx, color, 3 * unit);
  drawLabel(ctx, "膝", tip.x + 8 * unit, tip.y - 8 * unit, unit);
}

export function drawAnnotations(ctx, state) {
  const unit = unitOf(state.width, state.height);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  if (state.benchLine?.a && state.benchLine?.b) {
    traceSegment(ctx, state.benchLine.a, state.benchLine.b);
    strokeWithOutline(ctx, "#ffffff", 2 * unit);
    drawPoint(ctx, state.benchLine.a, "#ffffff", "天端", unit);
    drawPoint(ctx, state.benchLine.b, "#ffffff", "天端", unit);
  } else if (state.points.floor && state.points.benchTop) {
    traceSegment(ctx, state.points.floor, state.points.benchTop);
    strokeWithOutline(ctx, "#ffffff", 2 * unit);
  }
  drawPoint(ctx, state.points.floor, "#ffffff", "床", unit);
  drawPoint(ctx, state.points.benchTop, "#ffffff", "天端", unit);

  drawTrail(ctx, state.trails.bar, "#4BA4C2", unit);
  drawTrail(ctx, state.trails.chest, "#548875", unit);
  drawPoint(ctx, state.points.bar, "#4BA4C2", "バー", unit);
  drawPoint(ctx, state.points.chest, "#548875", "胸", unit);

  if (state.leg?.hip && state.leg?.knee && state.leg?.ankle) {
    ctx.beginPath();
    ctx.moveTo(state.leg.hip.x, state.leg.hip.y);
    ctx.lineTo(state.leg.knee.x, state.leg.knee.y);
    ctx.lineTo(state.leg.ankle.x, state.leg.ankle.y);
    strokeWithOutline(ctx, "#FBF8F3", 2.5 * unit);
    drawPoint(ctx, state.leg.hip, "#FBF8F3", "股", unit);
    drawPoint(ctx, state.leg.knee, "#FFC247", "", unit);
    drawPoint(ctx, state.leg.ankle, "#FBF8F3", "足", unit);
  }
  if (state.kneeArrow) {
    drawArrow(ctx, state.kneeArrow.from, state.kneeArrow.to, "#FFC247", unit);
  }
}
