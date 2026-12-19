const gemini = require("../services/gemini");
const { validateRequest, buildPrompt, parseClassification, fallbackClassification, RESPONSE_SCHEMA } = require("../services/mistakeMemory");
const store = require("../services/mistakeStore");
const { isValidSlug } = require("../services/hintLadder");

const MAX_ATTEMPTS = 2;

// POST /api/mistakes
// { username, slug, title, description, verdict, code, lang, details: { input, expected, output, error } }
// Classifies one failed submit and files it in the user's mistake profile.
const recordMistake = async (req, res) => {
  const invalid = validateRequest(req.body);
  if (invalid) return res.status(400).json({ error: invalid });

  const { username, title, description, verdict, code, lang } = req.body;
  const slug = isValidSlug(req.body.slug) ? req.body.slug : "";
  const details = typeof req.body.details === "object" && req.body.details ? req.body.details : {};

  try {
    // Already filed (same code resubmitted, or Explain got there first): no second AI call.
    const existing = await store.findMistake(username, slug, code);
    if (existing) return res.json({ filed: await store.filedView(existing), cached: true });

    const prompt = buildPrompt({ verdict, title, description, code, lang, details });
    let classification = null;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS && !classification; attempt++) {
      const parsed = parseClassification(await gemini.generateJson(prompt, RESPONSE_SCHEMA), { verdict, code, details });
      if (parsed.classification) classification = parsed.classification;
      else console.warn(`Mistake classification rejected (attempt ${attempt}): ${parsed.error}`);
    }
    if (classification?.droppedTrigger) {
      console.warn(`Mistake trigger "${classification.droppedTrigger}" not found in the failing input, filed as "none"`);
    }

    const classifiedBy = classification ? "auto" : "fallback";
    const doc = await store.saveMistake({
      username, slug, title, verdict, lang, code,
      classification: classification || fallbackClassification(verdict),
      classifiedBy
    });
    res.status(201).json({ filed: await store.filedView(doc), cached: false });
  } catch (error) {
    if (error.code === "NO_API_KEY") {
      return res.status(503).json({ error: "AI is not configured on the server (GEMINI_API_KEY missing)" });
    }
    if (error.code === "UPSTREAM" || error.name === "TimeoutError") {
      console.error("Gemini error:", error.message);
      return res.status(502).json({ error: "The AI service failed. This failure was not filed." });
    }
    console.error("Error recording mistake:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// GET /api/mistakes/:username/profile?days=90
const getMistakeProfile = async (req, res) => {
  const { username } = req.params;
  if (!/^[\w-]{1,64}$/.test(username || "")) return res.status(400).json({ error: "A LeetCode username is required" });
  const days = Math.min(365, Math.max(7, parseInt(req.query.days, 10) || 90));
  try {
    res.json(await store.getProfile(username, { days }));
  } catch (error) {
    console.error("Error building mistake profile:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

module.exports = { recordMistake, getMistakeProfile };
