export function detectReps(samples, minRangeMm = 100) {
  const reps = [];
  if (!Array.isArray(samples) || samples.length < 2) return reps;
  const holdMm = Math.min(30, minRangeMm * 0.3);

  let stage = "ready";
  let peak = null;
  let topTime = 0;
  let bottom = null;
  let ascentPeak = null;

  function finish(endSample) {
    if (!peak || !bottom || !endSample) return;
    const drop = peak.heightMm - bottom.heightMm;
    const rise = endSample.heightMm - bottom.heightMm;
    if (drop < minRangeMm || rise < minRangeMm) return;
    if (!(peak.time < bottom.time && bottom.time < endSample.time)) return;
    reps.push({
      descentStart: peak.time,
      bottom: bottom.time,
      ascentEnd: endSample.time,
      bottomHeightMm: bottom.heightMm,
    });
  }

  samples.forEach((sample) => {
    if (!Number.isFinite(sample?.time) || !Number.isFinite(sample?.heightMm)) return;
    if (stage === "ready") {
      peak = sample;
      topTime = sample.time;
      stage = "watch-high";
      return;
    }
    if (stage === "watch-high") {
      if (sample.heightMm >= peak.heightMm - holdMm) {
        if (sample.heightMm >= peak.heightMm) peak = sample;
        topTime = sample.time;
        return;
      }
      if (peak.heightMm - sample.heightMm >= minRangeMm) {
        peak = { ...peak, time: topTime };
        bottom = sample;
        stage = "descending";
      }
      return;
    }
    if (stage === "descending") {
      if (sample.heightMm < bottom.heightMm) bottom = sample;
      else if (sample.heightMm - bottom.heightMm >= minRangeMm) {
        ascentPeak = sample;
        stage = "ascending";
      }
      return;
    }
    if (sample.heightMm > ascentPeak.heightMm) {
      ascentPeak = sample;
      return;
    }
    const dropFromPeak = ascentPeak.heightMm - sample.heightMm;
    finish(ascentPeak);
    if (dropFromPeak <= holdMm) {
      peak = ascentPeak;
      topTime = sample.time;
      stage = "watch-high";
      return;
    }
    peak = { ...ascentPeak };
    topTime = ascentPeak.time;
    if (dropFromPeak >= minRangeMm) {
      bottom = sample;
      stage = "descending";
      return;
    }
    stage = "watch-high";
  });

  if (stage === "ascending") finish(ascentPeak);
  return reps;
}

export function meanAscentVelocityMps(samples, startTime, endTime) {
  const inRange = samples.filter((sample) => (
    sample.tracked
    && sample.time >= startTime
    && sample.time <= endTime
    && Number.isFinite(sample.heightMm)
  ));
  if (inRange.length < 2) return null;
  const first = inRange[0];
  const last = inRange[inRange.length - 1];
  const seconds = last.time - first.time;
  const meters = (last.heightMm - first.heightMm) / 1000;
  if (seconds <= 0 || meters <= 0) return null;
  return meters / seconds;
}

export function phaseBounds(rep, phase, samples) {
  if (phase === "descent") return { start: rep.descentStart, end: rep.bottom };
  if (phase === "ascent") return { start: rep.bottom, end: rep.ascentEnd };
  const near = samples.filter((sample) => (
    sample.time >= rep.descentStart
    && sample.time <= rep.ascentEnd
    && Math.abs(sample.heightMm - rep.bottomHeightMm) <= 30
  ));
  if (near.length >= 2) return { start: near[0].time, end: near[near.length - 1].time };
  return { start: rep.bottom, end: rep.bottom };
}
