export const RECORDER_MIME_CANDIDATES = [
  "video/mp4;codecs=avc1.640028",
  "video/mp4;codecs=avc1.4D401E",
  "video/mp4;codecs=avc1.42E01E",
  "video/mp4",
  "video/webm;codecs=vp8,opus",
  "video/webm;codecs=vp9,opus",
  "video/webm",
];

export function selectRecorderMimeType(isTypeSupported, candidates = RECORDER_MIME_CANDIDATES) {
  if (typeof isTypeSupported !== "function") return "";
  return candidates.find((type) => isTypeSupported(type)) ?? "";
}

export function collectCapabilities(env) {
  const isTypeSupported = env.isTypeSupported;
  const mimeSupport = RECORDER_MIME_CANDIDATES.map((type) => ({
    type,
    supported: typeof isTypeSupported === "function" ? Boolean(isTypeSupported(type)) : false,
  }));

  return {
    isSecureContext: Boolean(env.isSecureContext),
    userAgent: env.userAgent ?? "",
    hasGetUserMedia: Boolean(env.hasGetUserMedia),
    hasMediaRecorder: Boolean(env.hasMediaRecorder),
    selectedMimeType: selectRecorderMimeType(isTypeSupported),
    mimeSupport,
    hasVideoFrameCallback: Boolean(env.hasVideoFrameCallback),
    hasOrientationLock: Boolean(env.hasOrientationLock),
    hardwareConcurrency: env.hardwareConcurrency ?? null,
  };
}
