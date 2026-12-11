const VMAX_LIMIT = 1;

function roundTo(value, digits) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function estimateBenchPress(weightKg, velocitiesMps) {
  const velocities = Array.isArray(velocitiesMps) ? velocitiesMps : [];
  const base = {
    applicable: false,
    reason: "",
    e1rmKg: null,
    eRpe: null,
    roundedRpe: null,
    eRir: null,
    intensityPercent: null,
    velocityLossPercent: null,
    rpeExtrapolated: false,
    velocitiesMps: velocities,
  };

  if (!Number.isFinite(weightKg) || weightKg < 20) {
    return { ...base, reason: "weight" };
  }
  if (velocities.length < 1 || velocities.length > 4) {
    return { ...base, reason: "rep-count" };
  }
  if (!velocities.every((velocity) => Number.isFinite(velocity) && velocity > 0)) {
    return { ...base, reason: "velocity" };
  }

  const vMax = Math.max(...velocities);
  const vLast = velocities[velocities.length - 1];
  const intensity = 113.02 - 75.865 * vMax + 7.5786 * vMax * vMax;
  const e1rmKg = intensity > 0 && intensity <= 100 && vMax <= VMAX_LIMIT
    ? roundTo((100 * weightKg) / intensity, 1)
    : null;
  const eRir = Math.max(0, (vLast - 0.18) / 0.045);
  const eRpe = Math.max(0, Math.min(10, 10 - eRir));
  const roundedRpe = Math.floor(eRpe * 2 + 0.5) / 2;
  const velocityLossPercent = roundTo(100 * (1 - vLast / vMax), 2);

  return {
    applicable: e1rmKg != null,
    reason: e1rmKg == null ? "range" : "",
    e1rmKg,
    eRpe: roundTo(eRpe, 2),
    roundedRpe,
    eRir: roundTo(eRir, 2),
    intensityPercent: roundTo(intensity, 2),
    velocityLossPercent,
    rpeExtrapolated: vLast < 0.27 || vLast > 0.36,
    velocitiesMps: velocities,
  };
}
