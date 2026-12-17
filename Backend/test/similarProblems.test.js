const test = require("node:test");
const assert = require("node:assert/strict");
const { normalize, cosine, prepare } = require("../services/embeddings");
const { htmlToText, slugFromTitle, embeddingText } = require("../services/leetcodeProblem");
const { parseConnections, buildPrompt, responseSchema, slugOf } = require("../services/similarProblems");
const SolvedProblem = require("../models/SolvedProblem");
const vectorStore = require("../services/vectorStore");

test("normalize and cosine", () => {
  const v = normalize([3, 4]);
  assert.deepEqual(v, [0.6, 0.8]);
  assert.equal(cosine([1, 0], [1, 0]), 1);
  assert.equal(cosine([1, 0], [0, 1]), 0);
  assert.ok(Math.abs(cosine([1, 1], [2, 2]) - 1) < 1e-12);
  assert.ok(Number.isNaN(cosine([1], [1, 2])));
  assert.match(prepare("x", "gemini-embedding-2"), /^task: clustering \| query: x$/);
  assert.equal(prepare("x", "gemini-embedding-001"), "x");
});

test("LeetCode HTML becomes clean text with exponents kept", () => {
  const html = "<p>Given <code>nums</code>&nbsp;&amp; target.</p><ul><li><code>2 &lt;= nums.length &lt;= 10<sup>4</sup></code></li></ul>";
  assert.equal(htmlToText(html), "Given nums & target.\n2 <= nums.length <= 10^4");
});

test("slugs from titles and the embedded text", () => {
  assert.equal(slugFromTitle("167. Two Sum II - Input Array Is Sorted"), "two-sum-ii-input-array-is-sorted");
  assert.equal(slugFromTitle("Pow(x, n)"), "powx-n");
  assert.equal(slugOf({ problemSlug: "3sum", questionName: "15. 3Sum" }), "3sum");
  assert.equal(slugOf({ questionName: "1. Two Sum" }), "two-sum");
  const text = embeddingText({ title: "Two Sum", difficulty: "Easy", tags: ["Array", "Hash Table"], text: "Find two numbers" });
  assert.equal(text, "Problem: Two Sum\nDifficulty: Easy\nTopics: Array, Hash Table\nFind two numbers");
});

const matches = [
  { slug: "two-sum-ii-input-array-is-sorted", title: "Two Sum II - Input Array Is Sorted", similarity: 0.83, approach: ["Two Pointers"] },
  { slug: "valid-palindrome", title: "Valid Palindrome", similarity: 0.61, approach: ["Two Pointers", "String"] }
];
const good = {
  connections: [
    { slug: "two-sum-ii-input-array-is-sorted", related: true, link: "Both look for a pair in a sorted array that adds up to a target.", carryOver: "You moved two pointers inward from both ends." },
    { slug: "valid-palindrome", related: false, link: "", carryOver: "" }
  ],
  summary: "This is like Two Sum II - Input Array Is Sorted, which you solved with two pointers."
};

test("accepts an answer grounded in the retrieved problems", () => {
  const { result, error } = parseConnections(JSON.stringify(good), matches);
  assert.equal(error, undefined);
  assert.equal(result.verdicts["two-sum-ii-input-array-is-sorted"].related, true);
  assert.equal(result.verdicts["valid-palindrome"].related, false);
  assert.match(result.summary, /Two Sum II/);
});

test("rejects answers that go beyond what was retrieved", () => {
  const cases = [
    [{ ...good, connections: [...good.connections, { slug: "3sum", related: true, link: "a", carryOver: "b" }] }, /"3sum" was not retrieved/],
    [{ ...good, connections: [good.connections[0]] }, /no verdict for valid-palindrome/],
    [{ ...good, connections: [good.connections[0], good.connections[0]] }, /appears twice/],
    [{ ...good, summary: "This is like Container With Most Water." }, /does not name a related past problem/],
    [{ ...good, summary: "" }, /summary is empty/],
    [{ ...good, connections: [{ ...good.connections[0], carryOver: "Use `while (l < r) { l++; }`" }, good.connections[1]] }, /contains code/],
    [{ ...good, connections: [{ ...good.connections[0], link: "a".repeat(300) }, good.connections[1]] }, /longer than/]
  ];
  for (const [answer, why] of cases) assert.match(parseConnections(JSON.stringify(answer), matches).error || "", why);
  assert.match(parseConnections("{", matches).error, /not valid JSON/);
});

test("nothing related means no summary is required", () => {
  const none = { connections: good.connections.map((c) => ({ ...c, related: false })), summary: "" };
  assert.deepEqual(parseConnections(JSON.stringify(none), matches).result.summary, "");
});

test("prompt carries the retrieved context and the schema limits slugs", () => {
  const prompt = buildPrompt({ title: "3Sum", tags: ["Array"], text: "Find triplets" }, [{ ...matches[0], code: "l, r = 0, len(a) - 1" }]);
  assert.match(prompt, /<new_problem>\nTitle: 3Sum/);
  assert.match(prompt, /<past_solution slug="two-sum-ii-input-array-is-sorted" similarity="0.83">/);
  assert.match(prompt, /Techniques detected in the student's accepted code: Two Pointers/);
  assert.match(prompt, /l, r = 0, len\(a\) - 1/);
  assert.deepEqual(responseSchema(["a", "b"]).properties.connections.items.properties.slug.enum, ["a", "b"]);
});

test("memory search ranks the user's solves by cosine and skips the open problem", async () => {
  const docs = [
    { slug: "a", title: "A", embedding: [1, 0] },
    { slug: "b", title: "B", embedding: [0.8, 0.6] },
    { slug: "c", title: "C", embedding: [0, 1] }
  ];
  let filter;
  const original = SolvedProblem.find;
  SolvedProblem.find = (f) => { filter = f; return { select: () => ({ lean: async () => docs }) }; };
  try {
    const { mode, matches: found } = await vectorStore.searchSimilar({ username: "u", embeddingModel: "m", vector: [1, 0], excludeSlug: "x", limit: 2 });
    assert.equal(mode, "memory");
    assert.deepEqual(found.map((d) => d.slug), ["a", "b"]);
    assert.equal(found[1].similarity, 0.8);
    assert.equal("embedding" in found[0], false);
    assert.deepEqual(filter, { username: "u", embeddingModel: "m", slug: { $ne: "x" } });
  } finally {
    SolvedProblem.find = original;
  }
});

test("Atlas mode: creates the index, then uses $vectorSearch and converts the score", async () => {
  const created = [];
  let listed = 0;
  const fake = {
    createCollection: async () => {},
    collection: {
      listSearchIndexes: () => ({ toArray: async () => (listed++ === 0 ? [] : [{ name: "solved_vector_index", queryable: true }]) }),
      createSearchIndex: async (spec) => created.push(spec)
    }
  };
  assert.equal(await vectorStore.ensureVectorIndex(fake), true);
  assert.equal(created[0].type, "vectorSearch");
  assert.deepEqual(created[0].definition.fields[0], { type: "vector", path: "embedding", numDimensions: 768, similarity: "cosine" });

  let pipeline;
  const original = SolvedProblem.aggregate;
  SolvedProblem.aggregate = async (p) => { pipeline = p; return [{ slug: "a", title: "A", score: 0.9 }]; };
  try {
    const { mode, matches: found } = await vectorStore.searchSimilar({ username: "u", embeddingModel: "m", vector: [1, 0], excludeSlug: "x", limit: 5 });
    assert.equal(mode, "atlas");
    assert.ok(Math.abs(found[0].similarity - 0.8) < 1e-12);
    assert.deepEqual(pipeline[0].$vectorSearch.filter, { username: "u", embeddingModel: "m", slug: { $ne: "x" } });
    assert.equal(pipeline[0].$vectorSearch.numCandidates, 100);
  } finally {
    SolvedProblem.aggregate = original;
  }

  // A server without search indexes (local mongod) falls back to memory mode.
  const local = { createCollection: async () => {}, collection: { listSearchIndexes: () => ({ toArray: async () => { throw new Error("not supported"); } }) } };
  assert.equal(await vectorStore.ensureVectorIndex(local), false);
});
