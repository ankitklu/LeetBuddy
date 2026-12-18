const test = require("node:test");
const assert = require("node:assert/strict");
const gemini = require("../services/gemini");
const similar = require("../services/similarProblems");
const vectorStore = require("../services/vectorStore");
const Submission = require("../models/Submission");

// The controller destructures these at load time, so stub them before requiring it.
const stubs = {};
similar.indexPending = async (...a) => stubs.indexPending(...a);
similar.getProblem = async (...a) => stubs.getProblem(...a);
vectorStore.searchSimilar = async (...a) => stubs.searchSimilar(...a);
Submission.find = () => ({ select: () => ({ lean: async () => [{ _id: "s1", code: "l, r = 0, n - 1" }] }) });
const { findSimilar } = require("../controllers/similarController");

const call = (body) =>
  new Promise((resolve) => {
    const res = { statusCode: 200, status(c) { this.statusCode = c; return this; }, json(b) { resolve({ status: this.statusCode, body: b }); } };
    findSimilar({ body }, res);
  });

const neighbours = [
  { slug: "two-sum-ii-input-array-is-sorted", title: "Two Sum II - Input Array Is Sorted", similarity: 0.82, approach: ["Two Pointers"], submissionId: "s1" },
  { slug: "valid-palindrome", title: "Valid Palindrome", similarity: 0.66, approach: ["Two Pointers"], submissionId: "s2" },
  { slug: "climbing-stairs", title: "Climbing Stairs", similarity: 0.31, approach: ["Dynamic Programming"], submissionId: "s3" }
];
const answer = {
  connections: [
    { slug: "valid-palindrome", related: false, link: "", carryOver: "" },
    { slug: "two-sum-ii-input-array-is-sorted", related: true, link: "Both search a sorted array for values that sum to a target.", carryOver: "You moved two pointers inward from both ends." }
  ],
  summary: "This is like Two Sum II - Input Array Is Sorted, which you solved with two pointers."
};

function reset() {
  stubs.indexPending = async () => ({ added: 1, remaining: 0, total: 3 });
  stubs.getProblem = async (slug) => ({ slug, title: "3Sum", tags: ["Array"], text: "t", embedding: [1, 0], embeddingModel: "m" });
  stubs.searchSimilar = async () => ({ mode: "memory", matches: neighbours });
}

test("retrieves, drops weak matches, and returns grounded explanations", async () => {
  reset();
  let prompt, schema, query;
  stubs.searchSimilar = async (q) => { query = q; return { mode: "memory", matches: neighbours }; };
  gemini.generateJson = async (p, s) => { prompt = p; schema = s; return JSON.stringify(answer); };
  const r = await call({ username: "ankit", slug: "3sum" });
  assert.equal(r.status, 200);
  assert.equal(query.excludeSlug, "3sum");
  assert.match(r.body.summary, /Two Sum II/);
  assert.deepEqual(r.body.matches.map((m) => [m.slug, m.related]), [["two-sum-ii-input-array-is-sorted", true], ["valid-palindrome", false]]);
  assert.equal(r.body.retrieval.mode, "memory");
  assert.doesNotMatch(prompt, /Climbing Stairs/, "below the similarity floor, so not sent to the model");
  assert.match(prompt, /l, r = 0, n - 1/, "their own code is in the prompt");
  assert.deepEqual(schema.properties.connections.items.properties.slug.enum, ["two-sum-ii-input-array-is-sorted", "valid-palindrome"]);
});

test("no neighbours above the floor: no model call", async () => {
  reset();
  stubs.searchSimilar = async () => ({ mode: "atlas", matches: [neighbours[2]] });
  let called = false;
  gemini.generateJson = async () => { called = true; return "{}"; };
  const r = await call({ username: "ankit", slug: "3sum" });
  assert.deepEqual(r.body.matches, []);
  assert.equal(called, false);
});

test("an answer that invents a problem is retried, then matches are shown without it", async () => {
  reset();
  let calls = 0;
  gemini.generateJson = async () => { calls++; return JSON.stringify({ ...answer, summary: "This is like 3Sum Closest." }); };
  const r = await call({ username: "ankit", slug: "3sum" });
  assert.equal(calls, 2);
  assert.equal(r.status, 200);
  assert.equal(r.body.summary, "");
  assert.equal(r.body.matches.length, 2);
  assert.equal(r.body.matches[0].related, null);
  assert.match(r.body.note, /broke the rules twice/);
});

test("validation and error mapping", async () => {
  reset();
  assert.equal((await call({ slug: "3sum" })).status, 400);
  assert.equal((await call({ username: "u", slug: "../etc" })).status, 400);
  stubs.getProblem = async () => { const e = new Error("x"); e.code = "NOT_FOUND"; throw e; };
  assert.equal((await call({ username: "u", slug: "nope" })).status, 404);
  stubs.indexPending = async () => { const e = new Error("x"); e.code = "NO_API_KEY"; throw e; };
  assert.equal((await call({ username: "u", slug: "3sum" })).status, 503);
});
