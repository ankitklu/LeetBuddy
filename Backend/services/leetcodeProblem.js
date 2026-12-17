// Fetches a problem's public statement and tags from LeetCode, so the server embeds the same text for
// a problem whether it is being stored (you solved it) or searched for (you just opened it).
const MAX_TEXT = 4000;

const QUERY = `query questionForEmbedding($titleSlug: String!) {
  question(titleSlug: $titleSlug) { title difficulty content isPaidOnly topicTags { name } }
}`;

// HTML -> readable text. Keeps exponents ("10<sup>5</sup>" -> "10^5") and drops the examples' images.
function htmlToText(html) {
  return String(html || "")
    .replace(/<sup>(.*?)<\/sup>/gi, "^$1")
    .replace(/<(br|\/p|\/li|\/pre|\/div)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

// "1. Two Sum" -> "two-sum"
function slugFromTitle(title) {
  return String(title || "")
    .replace(/^\s*\d+\.\s*/, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

// The text we embed. Problem only (no solution), so a new problem and a solved one are comparable.
function embeddingText({ title, difficulty, tags, text }) {
  return [
    `Problem: ${title}`,
    difficulty ? `Difficulty: ${difficulty}` : "",
    tags?.length ? `Topics: ${tags.join(", ")}` : "",
    text ? text.slice(0, MAX_TEXT) : ""
  ]
    .filter(Boolean)
    .join("\n");
}

async function fetchProblem(slug) {
  const res = await fetch("https://leetcode.com/graphql", {
    method: "POST",
    headers: { "Content-Type": "application/json", Referer: `https://leetcode.com/problems/${slug}/` },
    body: JSON.stringify({ query: QUERY, variables: { titleSlug: slug } }),
    signal: AbortSignal.timeout(15000)
  });
  const json = await res.json().catch(() => null);
  const q = json?.data?.question;
  if (!res.ok || !q) {
    const err = new Error(`LeetCode has no problem "${slug}"`);
    err.code = "NOT_FOUND";
    throw err;
  }
  return {
    slug,
    title: q.title,
    difficulty: q.difficulty || "",
    tags: (q.topicTags || []).map((t) => t.name),
    text: htmlToText(q.content) // empty for premium problems; title + tags still embed
  };
}

module.exports = { fetchProblem, htmlToText, slugFromTitle, embeddingText };
