// Turns text into an embedding: a list of numbers where similar meanings end up close together.
// Gemini REST: POST models/<model>:embedContent  { content: { parts: [{ text }] }, outputDimensionality }
const DEFAULT_MODEL = "gemini-embedding-2";
const DIMENSIONS = 768;

function embeddingModel() {
  return process.env.EMBEDDING_MODEL || DEFAULT_MODEL;
}

// gemini-embedding-2 takes the task as a text prefix (no task_type field). We compare problems with
// problems, a symmetric task, and want problems that share a technique grouped: that is clustering.
function prepare(text, model = embeddingModel()) {
  return /embedding-001/.test(model) ? text : `task: clustering | query: ${text}`;
}

// Scales a vector to length 1, so cosine similarity becomes a plain dot product.
function normalize(values) {
  const norm = Math.sqrt(values.reduce((s, v) => s + v * v, 0));
  return norm > 0 ? values.map((v) => v / norm) : values;
}

function cosine(a, b) {
  if (!a || !b || a.length !== b.length) return NaN;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : NaN;
}

async function embedText(text) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error("GEMINI_API_KEY is not configured");
    err.code = "NO_API_KEY";
    throw err;
  }
  const model = embeddingModel();
  const body = {
    content: { parts: [{ text: prepare(text, model) }] },
    outputDimensionality: DIMENSIONS
  };
  if (/embedding-001/.test(model)) body.taskType = "CLUSTERING";

  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000)
  });
  const json = await res.json().catch(() => null);
  const values = json?.embedding?.values;
  if (!res.ok || !Array.isArray(values) || values.length !== DIMENSIONS) {
    const err = new Error(json?.error?.message || `Embedding request failed (${res.status})`);
    err.code = "UPSTREAM";
    throw err;
  }
  // gemini-embedding-001 does not normalize truncated vectors; doing it always is harmless.
  return { model, values: normalize(values) };
}

module.exports = { embedText, embeddingModel, normalize, cosine, prepare, DIMENSIONS };
