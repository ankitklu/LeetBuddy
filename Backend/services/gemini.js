// Minimal Gemini REST client: structured (JSON) output and streaming text.
const { parseSSE } = require("./sse");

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

// Streaming URL: GEMINI_STREAM_URL, or GEMINI_URL with :generateContent swapped for :streamGenerateContent.
function streamUrl() {
  if (process.env.GEMINI_STREAM_URL) return process.env.GEMINI_STREAM_URL;
  const base = (process.env.GEMINI_URL || DEFAULT_URL).replace(/:generateContent\b/, ":streamGenerateContent");
  return base.includes("alt=sse") ? base : `${base}${base.includes("?") ? "&" : "?"}alt=sse`;
}

// Pulls the visible text out of one streamed event. Handles both the classic
// GenerateContentResponse chunks and the newer delta events; skips "thought" parts.
function textFromEvent(json) {
  if (!json || typeof json !== "object") return "";
  const parts = json.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    return parts.filter((p) => !p.thought).map((p) => p.text || "").join("");
  }
  if (json.delta?.type === "text" && typeof json.delta.text === "string") return json.delta.text;
  return "";
}

// Yields text chunks as Gemini produces them. Pass an AbortSignal to stop early.
async function* streamText(contents, { signal } = {}) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error("GEMINI_API_KEY is not configured");
    err.code = "NO_API_KEY";
    throw err;
  }

  const res = await fetch(streamUrl(), {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({ contents, generationConfig: { temperature: 0.6 } }),
    signal
  });

  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => null);
    const err = new Error(body?.error?.message || body?.[0]?.error?.message || `Gemini request failed (${res.status})`);
    err.code = "UPSTREAM";
    throw err;
  }

  for await (const { data } of parseSSE(res.body)) {
    let json;
    try {
      json = JSON.parse(data);
    } catch {
      continue;
    }
    if (json.error) {
      const err = new Error(json.error.message || "Gemini stream error");
      err.code = "UPSTREAM";
      throw err;
    }
    const text = textFromEvent(json);
    if (text) yield text;
    const reason = json.candidates?.[0]?.finishReason;
    if (reason && reason !== "STOP" && reason !== "MAX_TOKENS") {
      const err = new Error(`Response stopped early (${reason})`);
      err.code = "BLOCKED";
      throw err;
    }
  }
}

module.exports = { generateJson, streamText, textFromEvent, streamUrl };
