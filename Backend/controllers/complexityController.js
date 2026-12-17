const gemini = require("../services/gemini");
const {
  validateRequest,
  buildPrompt,
  parseAnalysis,
  checkAgainstRuntime,
  RESPONSE_SCHEMA
} = require("../services/complexityCheck");

const MAX_ATTEMPTS = 2;

// POST /api/analyze-complexity
// { code, lang?, description?, runtimeMs?, runtimePercentile? }
// -> { timeComplexity, spaceComplexity, justification, inputSizes[], check: { status, message, ... } }
const analyzeComplexity = async (req, res) => {
  const invalid = validateRequest(req.body);
  if (invalid) return res.status(400).json({ error: invalid });

  const { code, lang, runtimeMs, runtimePercentile } = req.body;
  const description = typeof req.body.description === "string" ? req.body.description.trim() : "";
  const prompt = buildPrompt({ code, lang, description });

  try {
    let lastError = "";
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const raw = await gemini.generateJson(prompt, RESPONSE_SCHEMA);
      const parsed = parseAnalysis(raw, { description });
      if (parsed.result) {
        const check = checkAgainstRuntime(parsed.result, { lang, runtimeMs, runtimePercentile });
        return res.json({ ...parsed.result, check });
      }
      lastError = parsed.error;
      console.warn(`Complexity answer rejected (attempt ${attempt}): ${parsed.error}`);
    }
    console.warn(`Complexity analysis gave up: ${lastError}`);
    return res.status(502).json({ error: "The AI's answer didn't match the required format twice. Try again." });
  } catch (error) {
    if (error.code === "NO_API_KEY") {
      return res.status(503).json({ error: "AI is not configured on the server (GEMINI_API_KEY missing)" });
    }
    if (error.code === "UPSTREAM" || error.name === "TimeoutError") {
      console.error("Gemini error:", error.message);
      return res.status(502).json({ error: "The AI service failed. Try again." });
    }
    console.error("Complexity analysis error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

module.exports = { analyzeComplexity };
