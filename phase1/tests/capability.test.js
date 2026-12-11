import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { RECORDER_MIME_CANDIDATES, collectCapabilities, selectRecorderMimeType } from "../../bmb/js/capability.js";

describe("selectRecorderMimeType", () => {
  it("prefers the first supported mp4 candidate", () => {
    const selected = selectRecorderMimeType((type) => type === "video/mp4" || type.startsWith("video/webm"));
    assert.equal(selected, "video/mp4");
  });

  it("uses the high-profile mp4 candidate when every type is supported", () => {
    assert.equal(selectRecorderMimeType(() => true), RECORDER_MIME_CANDIDATES[0]);
  });

  it("returns an empty string when nothing is supported", () => {
    assert.equal(selectRecorderMimeType(() => false), "");
    assert.equal(selectRecorderMimeType(null), "");
  });
});

describe("collectCapabilities", () => {
  it("records mime support without reading the browser globals", () => {
    const result = collectCapabilities({
      isSecureContext: true,
      userAgent: "test",
      hasGetUserMedia: true,
      hasMediaRecorder: true,
      isTypeSupported: (type) => type === "video/webm",
      hasVideoFrameCallback: false,
      hasOrientationLock: false,
      hardwareConcurrency: 8,
    });
    assert.equal(result.selectedMimeType, "video/webm");
    assert.equal(result.mimeSupport.find((item) => item.type === "video/mp4").supported, false);
    assert.equal(result.hardwareConcurrency, 8);
  });
});
