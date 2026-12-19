const gemini = require("../services/gemini");
const { validateRequest, buildPrompt, parseExplanation, RESPONSE_SCHEMA } = require("../services/failureExplainer");
const { isValidSlug } = require("../services/hintLadder");
const mistakeStore = require("../services/mistakeStore");

const MAX_ATTEMPTS = 2;

// A failed submit that was explained goes into the mistake profile with the explainer's
// category (a closer look than the background classifier). Never breaks the explanation.
async function fileExplained(body, explanation) {
  if (body.source !== "submit" || typeof body.username !== "string" || !/^[\w-]{1,64}$/.test(body.username)) return null;
  try {
    const doc = await mistakeStore.saveMistake({
      username: body.username,
      slug: isValidSlug(body.slug) ? body.slug : "",
      title: body.title,
      verdict: body.verdict,
      lang: body.lang,
      code: body.code,
      classification: { category: explanation.category, reason: "" },
      classifiedBy: "explain"
    });
    return await mistakeStore.filedView(doc);
  } catch (err) {
    console.warn(`Could not file explained mistake: ${err.message}`);
    return null;
  }
}

// POST /api/explain-failure
// { verdict, source, title, description, code, lang, details: { input, expected, output, stdout, error, totalCorrect, totalTestcases } }
const explainFailure = async (req, res) => {
  const invalid = validateRequest(req.body);
  if (invalid) return res.status(400).json({ error: invalid });

  const { verdict, source, title, description, code, lang } = req.body;
  const details = typeof req.body.details === "object" && req.body.details ? req.body.details : {};
  const prompt = buildPrompt({ verdict, source, title, description, code, lang, details });

  try {
    let lastError = ""; // kept for the server log, not shown to the user
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const raw = await gemini.generateJson(prompt, RESPONSE_SCHEMA);
      const parsed = parseExplanation(raw, code);
      if (parsed.explanation) {
        const filed = await fileExplained(req.body, parsed.explanation);
        return res.json({ explanation: parsed.explanation, ...(filed ? { filed } : {}) });
      }
      lastError = parsed.error;
      console.warn(`Failure explanation rejected (attempt ${attempt}): ${parsed.error}`);
    }
    console.warn(`Failure explanation gave up: ${lastError}`);
    return res.status(502).json({
      error: "The AI's answer broke the \"point, don't fix\" rules twice, so it was thrown away. Try again."
    });
  } catch (error) {
    if (error.code === "NO_API_KEY") {
      return res.status(503).json({ error: "AI is not configured on the server (GEMINI_API_KEY missing)" });
    }
    if (error.code === "UPSTREAM" || error.name === "TimeoutError") {
      console.error("Gemini error:", error.message);
      return res.status(502).json({ error: "The AI service failed. Try again." });
    }
    console.error("Error explaining failure:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

module.exports = { explainFailure };
