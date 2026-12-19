const HintUsage = require("../models/HintUsage");
const gemini = require("../services/gemini");
const {
  STARTING_SCORE,
  LEVELS,
  isValidSlug,
  computeScore,
  validateLevelRequest,
  schemaFor,
  buildPrompt,
  parseHintResponse
} = require("../services/hintLadder");
const { hintNote } = require("../services/mistakeMemory");
const mistakeStore = require("../services/mistakeStore");

const MAX_ATTEMPTS = 2; // one retry when the model breaks the rules for a level

function toState(usage) {
  const revealed = (usage?.revealed || [])
    .map(({ level, title, body, pseudocode, revealedAt }) => ({ level, title, body, pseudocode, revealedAt }))
    .sort((a, b) => a.level - b.level);
  return {
    score: computeScore(revealed.map((h) => h.level)),
    startingScore: STARTING_SCORE,
    revealed,
    levels: Object.entries(LEVELS).map(([level, l]) => ({ level: Number(level), key: l.key, label: l.label, cost: l.cost }))
  };
}

// GET /api/hints/:username/:slug
const getHints = async (req, res) => {
  try {
    const { username, slug } = req.params;
    if (!username || !isValidSlug(slug)) {
      return res.status(400).json({ error: "Valid username and problem slug are required" });
    }
    const usage = await HintUsage.findOne({ username, problemSlug: slug }).lean();
    res.json(toState(usage));
  } catch (error) {
    console.error("Error fetching hints:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// POST /api/hints  { username, slug, title, description, code, level }
const requestHint = async (req, res) => {
  try {
    const { username, slug, title, description, code } = req.body || {};
    const level = Number(req.body?.level);

    if (!username || !isValidSlug(slug)) {
      return res.status(400).json({ error: "Valid username and problem slug are required" });
    }

    const existing = await HintUsage.findOne({ username, problemSlug: slug }).lean();
    const revealedLevels = (existing?.revealed || []).map((h) => h.level);

    const invalid = validateLevelRequest(level, revealedLevels);
    if (invalid) return res.status(400).json({ error: invalid });

    // Already revealed: return it again at no extra cost.
    const already = existing?.revealed.find((h) => h.level === level);
    if (already) {
      return res.json({ level, hint: already, cached: true, ...toState(existing) });
    }

    if (!description) {
      return res.status(400).json({ error: "Problem description is required for a new hint" });
    }

    // Tune the hint to the student's own mistake profile when there is enough history.
    const profile = await mistakeStore.getProfile(username).catch((err) => {
      console.warn(`Mistake profile unavailable for hints: ${err.message}`);
      return null;
    });
    const mistakeNote = hintNote(profile);
    const prompt = buildPrompt({ level, title, description, code, previousHints: existing?.revealed || [], mistakeNote });
    let hint = null;
    let lastError = "";
    for (let attempt = 1; attempt <= MAX_ATTEMPTS && !hint; attempt++) {
      const raw = await gemini.generateJson(prompt, schemaFor(level));
      const parsed = parseHintResponse(raw, level);
      if (parsed.hint) hint = parsed.hint;
      else {
        lastError = parsed.error;
        console.warn(`Hint level ${level} for ${slug} rejected (attempt ${attempt}): ${parsed.error}`);
      }
    }
    if (!hint) {
      return res.status(502).json({ error: `Could not generate a valid hint, no points were deducted (${lastError})` });
    }

    // Atomic: only push if this level isn't there yet, so concurrent requests can't double-charge.
    const newLevels = [...revealedLevels, level];
    let usage = await HintUsage.findOneAndUpdate(
      { username, problemSlug: slug, "revealed.level": { $ne: level } },
      {
        $push: { revealed: { level, ...hint } },
        $set: { problemTitle: title, score: computeScore(newLevels) }
      },
      { new: true, upsert: true, lean: true }
    ).catch((err) => {
      if (err?.code === 11000) return null; // lost a race: someone else revealed it first
      throw err;
    });
    if (!usage) usage = await HintUsage.findOne({ username, problemSlug: slug }).lean();

    const stored = usage.revealed.find((h) => h.level === level);
    res.status(201).json({
      level,
      hint: stored,
      cached: false,
      ...(mistakeNote ? { personalizedFor: profile.headline } : {}),
      ...toState(usage)
    });
  } catch (error) {
    if (error.code === "NO_API_KEY") {
      return res.status(503).json({ error: "AI hints are not configured on the server (GEMINI_API_KEY missing)" });
    }
    if (error.code === "UPSTREAM" || error.name === "TimeoutError") {
      console.error("Gemini error:", error.message);
      return res.status(502).json({ error: "The AI service failed, no points were deducted. Try again." });
    }
    console.error("Error requesting hint:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

module.exports = { getHints, requestHint };
