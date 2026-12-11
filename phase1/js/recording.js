import { selectRecorderMimeType } from "../../bmb/js/capability.js";

export function recordCanvasClip({ drawFrame, durationMs, timesliceMs }) {
  if (typeof MediaRecorder !== "function") {
    return Promise.reject(new Error("このブラウザには MediaRecorder がありません"));
  }
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 180;
  const context = canvas.getContext("2d");
  const stream = canvas.captureStream(15);
  const mimeType = selectRecorderMimeType((type) => MediaRecorder.isTypeSupported(type));
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  const chunks = [];

  const stopped = new Promise((resolve, reject) => {
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onerror = () => reject(new Error("合成動画の録画に失敗しました"));
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: recorder.mimeType || mimeType || "video/mp4" }));
    };
  });

  recorder.start(timesliceMs);
  const startedAt = performance.now();
  return new Promise((resolve) => {
    const tick = () => {
      const elapsed = performance.now() - startedAt;
      drawFrame(context, canvas.width, canvas.height, elapsed);
      if (elapsed < durationMs) {
        requestAnimationFrame(tick);
        return;
      }
      recorder.stop();
      stream.getTracks().forEach((track) => track.stop());
      resolve(stopped);
    };
    tick();
  });
}
