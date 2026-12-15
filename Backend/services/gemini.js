// Minimal Gemini REST client for structured (JSON) output.
const DEFAULT_URL =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent";

async function generateJson(prompt, responseSchema) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error("GEMINI_API_KEY is not configured");
    err.code = "NO_API_KEY";
    throw err;
  }

  const res = await fetch(process.env.GEMINI_URL || DEFAULT_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema,
        temperature: 0.4
      }
    }),
    signal: AbortSignal.timeout(30000)
  });

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(json?.error?.message || `Gemini request failed (${res.status})`);
    err.code = "UPSTREAM";
    throw err;
  }

  const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
  if (!text) {
    const err = new Error(`Gemini returned no content (${json?.candidates?.[0]?.finishReason || "unknown"})`);
    err.code = "UPSTREAM";
    throw err;
  }
  return text;
}

module.exports = { generateJson };
