const REASONS = new Set(["", "weight", "rep-count", "velocity", "range"]);

function finiteOrNull(value) {
  return Number.isFinite(value) ? value : null;
}

export function sanitizeEstimate(input) {
  const velocities = Array.isArray(input?.velocitiesMps)
    ? input.velocitiesMps.filter((velocity) => Number.isFinite(velocity)).slice(0, 4)
    : [];
  const reason = REASONS.has(input?.reason) ? input.reason : "";
  return {
    weightKg: finiteOrNull(input?.weightKg),
    repCount: Number.isInteger(input?.repCount) ? input.repCount : velocities.length,
    velocitiesMps: velocities,
    e1rmKg: finiteOrNull(input?.e1rmKg),
    eRpe: finiteOrNull(input?.eRpe),
    roundedRpe: finiteOrNull(input?.roundedRpe),
    eRir: finiteOrNull(input?.eRir),
    intensityPercent: finiteOrNull(input?.intensityPercent),
    velocityLossPercent: finiteOrNull(input?.velocityLossPercent),
    rpeExtrapolated: Boolean(input?.rpeExtrapolated),
    applicable: Boolean(input?.applicable),
    reason,
  };
}

export function readoutPrompt(estimate) {
  return [
    "次の計算済み数値だけを根拠に、このベンチプレスのセットを日本語で分析してください。",
    "数値を計算し直さないでください。",
    "映像は渡していません。映像を見たような描写は書かないでください。",
    "推定値であることは文に含めてください。",
    "4文以内にしてください。",
    JSON.stringify(estimate),
  ].join("\n");
}

function readoutFromGemini(payload) {
  const text = payload?.candidates?.[0]?.content?.parts
    ?.map((part) => part?.text ?? "")
    .join("")
    .trim();
  return text || "";
}

export async function createReadout(estimateInput, env) {
  const estimate = sanitizeEstimate(estimateInput);
  if (!env?.apiKey) {
    return { status: 503, body: { ok: false, reason: "key-missing" } };
  }

  const model = env.model || "gemini-3.5-flash-lite";
  const response = await env.fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": env.apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: "あなたはベンチプレスのセットを、渡された計算済み数値だけから短く分析します。数値の再計算や、映像を見たような記述はしません。" }],
        },
        contents: [{ role: "user", parts: [{ text: readoutPrompt(estimate) }] }],
        generationConfig: { temperature: 0 },
      }),
    },
  );

  if (!response.ok) {
    return { status: 502, body: { ok: false, reason: "upstream" } };
  }
  const payload = await response.json();
  const text = readoutFromGemini(payload);
  if (!text) return { status: 502, body: { ok: false, reason: "empty" } };
  return { status: 200, body: { ok: true, text } };
}
