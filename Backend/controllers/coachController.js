const { runCoach } = require("../services/coachAgent");
const { writeSSE } = require("../services/sse");

const MAX_QUESTION = 1000;
const MAX_HISTORY = 6;
const MAX_HISTORY_TEXT = 2000;

function validate(body) {
  const { username, question, history } = body || {};
  if (typeof username !== "string" || !/^[\w-]{1,64}$/.test(username)) return "A LeetCode username is required";
  if (typeof question !== "string" || !question.trim()) return "Ask a question";
  if (question.length > MAX_QUESTION) return `Question is too long (max ${MAX_QUESTION} characters)`;
  if (history !== undefined) {
    if (!Array.isArray(history) || history.length > MAX_HISTORY) return `history must be at most ${MAX_HISTORY} messages`;
    for (const h of history) {
      if (!h || !["user", "model"].includes(h.role) || typeof h.text !== "string" || h.text.length > MAX_HISTORY_TEXT) {
        return "history entries need role (user or model) and text";
      }
    }
  }
  return null;
}

// POST /api/coach/stream { username, question, history? }
// Server-Sent Events: tool_call, tool_result (as the agent works), then answer, or error.
const streamCoach = async (req, res) => {
  const invalid = validate(req.body);
  if (invalid) return res.status(400).json({ error: invalid });
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({ error: "AI is not configured on the server (GEMINI_API_KEY missing)" });
  }

  const upstream = new AbortController();
  let finished = false;
  res.on("close", () => {
    if (!finished) upstream.abort();
  });

  res.status(200).set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no"
  });
  res.flushHeaders();
  const keepAlive = setInterval(() => res.write(": ping\n\n"), 15000);

  try {
    const { username, question, history = [] } = req.body;
    const result = await runCoach({
      username,
      question: question.trim(),
      history,
      signal: upstream.signal,
      onEvent: (evt) => writeSSE(res, evt.type, evt)
    });
    writeSSE(res, "answer", { text: result.answer, check: result.check, toolCalls: result.toolCalls.length });
  } catch (err) {
    if (!upstream.signal.aborted) {
      console.error("Coach error:", err.message);
      const message =
        err.code === "UPSTREAM" || err.name === "TimeoutError" ? "The AI service failed. Try again." : "The coach hit an error. Try again.";
      writeSSE(res, "error", { error: message });
    }
  } finally {
    finished = true;
    clearInterval(keepAlive);
    res.end();
  }
};

module.exports = { streamCoach, validate };
