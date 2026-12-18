const gemini = require("../services/gemini");
const Submission = require("../models/Submission");
const { searchSimilar } = require("../services/vectorStore");
const { getProblem, indexPending, responseSchema, buildPrompt, parseConnections } = require("../services/similarProblems");
const { isValidSlug } = require("../services/hintLadder");

const CANDIDATES = 5; // how many neighbours the vector search returns
const SHOWN = 3; // how many go to the model and the user
const MAX_ATTEMPTS = 2;

function minSimilarity() {
  const v = Number(process.env.SIMILAR_MIN_SCORE);
  return Number.isFinite(v) ? v : 0.5;
}

// POST /api/similar { username, slug }
// 1. index past solves that have no embedding yet   2. embed the open problem
// 3. vector search the user's solves               4. RAG: Gemini explains the link, checked in code
const findSimilar = async (req, res) => {
  const { username, slug } = req.body || {};
  if (typeof username !== "string" || !username.trim() || username.length > 64) {
    return res.status(400).json({ error: "username is required" });
  }
  if (!isValidSlug(slug)) return res.status(400).json({ error: "A valid problem slug is required" });

  try {
    const indexed = await indexPending(username);
    const current = await getProblem(slug);
    const { mode, matches: found } = await searchSimilar({
      username,
      embeddingModel: current.embeddingModel,
      vector: current.embedding,
      excludeSlug: slug,
      limit: CANDIDATES
    });

    const min = minSimilarity();
    const candidates = found.filter((m) => m.similarity >= min).slice(0, SHOWN);
    const retrieval = { mode, searched: indexed.total, minSimilarity: min, remainingToIndex: indexed.remaining };
    const shape = (m, verdict) => ({
      slug: m.slug,
      title: m.title,
      difficulty: m.difficulty,
      approach: m.approach || [],
      timeComplexity: m.timeComplexity,
      solvedAt: m.solvedAt,
      similarity: Math.round(m.similarity * 1000) / 1000,
      related: verdict?.related ?? null,
      link: verdict?.link,
      carryOver: verdict?.carryOver
    });

    if (!candidates.length) return res.json({ summary: "", matches: [], retrieval });

    // Ground the model in what they actually wrote.
    const codes = await Submission.find({ _id: { $in: candidates.map((m) => m.submissionId).filter(Boolean) } })
      .select("code")
      .lean();
    const codeById = new Map(codes.map((c) => [String(c._id), c.code]));
    const withCode = candidates.map((m) => ({ ...m, code: codeById.get(String(m.submissionId)) }));

    const prompt = buildPrompt(current, withCode);
    const schema = responseSchema(candidates.map((m) => m.slug));
    let lastError = "";
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const parsed = parseConnections(await gemini.generateJson(prompt, schema), candidates);
      if (parsed.result) {
        const matches = candidates
          .map((m) => shape(m, parsed.result.verdicts[m.slug]))
          .sort((a, b) => Number(b.related) - Number(a.related) || b.similarity - a.similarity);
        return res.json({ summary: parsed.result.summary, matches, retrieval });
      }
      lastError = parsed.error;
      console.warn(`Similar-problems answer rejected (attempt ${attempt}): ${parsed.error}`);
    }
    // Retrieval still worked; show the neighbours without the AI's explanation.
    console.warn(`Similar-problems explanation gave up: ${lastError}`);
    return res.json({
      summary: "",
      matches: candidates.map((m) => shape(m)),
      retrieval,
      note: "Found similar problems, but the AI's explanation broke the rules twice, so only the matches are shown."
    });
  } catch (error) {
    if (error.code === "NO_API_KEY") {
      return res.status(503).json({ error: "AI is not configured on the server (GEMINI_API_KEY missing)" });
    }
    if (error.code === "NOT_FOUND") return res.status(404).json({ error: "LeetCode doesn't know this problem" });
    if (error.code === "UPSTREAM" || error.name === "TimeoutError") {
      console.error("Similar problems upstream error:", error.message);
      return res.status(502).json({ error: "The AI service failed. Try again." });
    }
    console.error("Similar problems error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

module.exports = { findSimilar };
