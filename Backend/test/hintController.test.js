// Controller tests with Mongo and Gemini stubbed out (no network, no database).
const test = require("node:test");
const assert = require("node:assert/strict");

const HintUsage = require("../models/HintUsage");
const gemini = require("../services/gemini");
const mistakeStore = require("../services/mistakeStore");
const { getHints, requestHint } = require("../controllers/hintController");

// In-memory stand-in for the HintUsage collection.
function useFakeStore({ profile = { ready: false } } = {}) {
  mistakeStore.getProfile = async () => profile;
  const docs = new Map();
  const key = (q) => `${q.username}/${q.problemSlug}`;
  const clone = (d) => (d ? structuredClone(d) : null);
  HintUsage.findOne = (q) => ({ lean: async () => clone(docs.get(key(q))) });
  HintUsage.findOneAndUpdate = async (filter, update) => {
    const k = key(filter);
    let doc = docs.get(k);
    const level = filter["revealed.level"].$ne;
    if (doc && doc.revealed.some((h) => h.level === level)) {
      const err = new Error("dup"); err.code = 11000; throw err;
    }
    if (!doc) doc = { username: filter.username, problemSlug: filter.problemSlug, revealed: [] };
    doc.revealed.push({ ...update.$push.revealed, revealedAt: new Date() });
    Object.assign(doc, update.$set);
    docs.set(k, doc);
    return clone(doc);
  };
  return docs;
}

function call(handler, { body, params } = {}) {
  return new Promise((resolve) => {
    const res = {
      statusCode: 200,
      status(code) { this.statusCode = code; return this; },
      json(payload) { resolve({ status: this.statusCode, body: payload }); }
    };
    handler({ body, params }, res);
  });
}

const base = { username: "alice", slug: "two-sum", title: "Two Sum", description: "Find two numbers.", code: "" };

test("reveals levels in order and deducts score", async () => {
  useFakeStore();
  const replies = [
    '{"title":"Look back","body":"What have you seen so far?"}',
    '{"title":"Hash map","body":"Store each value with its index. O(n) time."}'
  ];
  gemini.generateJson = async () => replies.shift();

  let r = await call(requestHint, { body: { ...base, level: 1 } });
  assert.equal(r.status, 201);
  assert.equal(r.body.score, 90);
  assert.equal(r.body.hint.title, "Look back");

  r = await call(requestHint, { body: { ...base, level: 2 } });
  assert.equal(r.status, 201);
  assert.equal(r.body.score, 65);
  assert.deepEqual(r.body.revealed.map((h) => h.level), [1, 2]);

  r = await call(getHints, { params: { username: "alice", slug: "two-sum" } });
  assert.equal(r.body.score, 65);
  assert.equal(r.body.levels.length, 3);
});

test("re-reading a revealed level is free and does not call the model", async () => {
  useFakeStore();
  let calls = 0;
  gemini.generateJson = async () => { calls++; return '{"title":"t","body":"b"}'; };
  await call(requestHint, { body: { ...base, level: 1 } });
  const r = await call(requestHint, { body: { ...base, level: 1 } });
  assert.equal(r.status, 200);
  assert.equal(r.body.cached, true);
  assert.equal(r.body.score, 90);
  assert.equal(calls, 1);
});

test("cannot skip levels", async () => {
  useFakeStore();
  gemini.generateJson = async () => assert.fail("model should not be called");
  const r = await call(requestHint, { body: { ...base, level: 3 } });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /Reveal level 1/);
});

test("retries once when the model returns code, then succeeds", async () => {
  const docs = useFakeStore();
  const replies = ['{"title":"t","body":"def f(x):\\n  return x"}', '{"title":"t","body":"Think about pairs."}'];
  gemini.generateJson = async () => replies.shift();
  const r = await call(requestHint, { body: { ...base, level: 1 } });
  assert.equal(r.status, 201);
  assert.equal(r.body.hint.body, "Think about pairs.");
  assert.equal(docs.size, 1);
});

test("gives up after two bad replies and charges nothing", async () => {
  const docs = useFakeStore();
  gemini.generateJson = async () => "not json";
  const r = await call(requestHint, { body: { ...base, level: 1 } });
  assert.equal(r.status, 502);
  assert.match(r.body.error, /no points were deducted/);
  assert.equal(docs.size, 0);
});

test("missing API key returns 503", async () => {
  useFakeStore();
  gemini.generateJson = async () => { const e = new Error("x"); e.code = "NO_API_KEY"; throw e; };
  const r = await call(requestHint, { body: { ...base, level: 1 } });
  assert.equal(r.status, 503);
});

test("validates username and slug", async () => {
  useFakeStore();
  let r = await call(requestHint, { body: { ...base, slug: "../etc", level: 1 } });
  assert.equal(r.status, 400);
  r = await call(getHints, { params: { username: "alice", slug: "Bad Slug" } });
  assert.equal(r.status, 400);
});

test("lost race on the same level returns the stored hint without double charge", async () => {
  const docs = useFakeStore();
  gemini.generateJson = async () => '{"title":"t","body":"b"}';
  // Simulate another request storing level 1 between our read and our write.
  const realUpdate = HintUsage.findOneAndUpdate;
  HintUsage.findOneAndUpdate = async (filter, update) => {
    await realUpdate(filter, update);
    return realUpdate(filter, update); // second write hits the duplicate guard
  };
  const r = await call(requestHint, { body: { ...base, level: 1 } });
  assert.equal(r.status, 201);
  assert.equal(r.body.score, 90);
  assert.equal(docs.get("alice/two-sum").revealed.length, 1);
});

test("a new hint is tuned to the mistake profile when there is enough history", async () => {
  useFakeStore({
    profile: {
      ready: true,
      headline: "40% of your failed submits are missed edge cases on empty input.",
      top: { category: "edge_case", trigger: "empty_input" },
      categories: [{ category: "edge_case", share: 40 }, { category: "other", share: 30 }]
    }
  });
  let prompt;
  gemini.generateJson = async (p) => { prompt = p; return '{"title":"t","body":"b. Watch the empty input here."}'; };
  const r = await call(requestHint, { body: { ...base, level: 1 } });
  assert.equal(r.status, 201);
  assert.equal(r.body.personalizedFor, "40% of your failed submits are missed edge cases on empty input.");
  assert.match(prompt, /Student's mistake history:\nFrom this student's past failed submits, their common mistakes are: bugs on empty input, missed edge cases \(40%\)\./);
});

test("hints work without a profile, and when the profile fails to load", async () => {
  useFakeStore();
  let prompt;
  gemini.generateJson = async (p) => { prompt = p; return '{"title":"t","body":"b"}'; };
  let r = await call(requestHint, { body: { ...base, level: 1 } });
  assert.equal(r.body.personalizedFor, undefined);
  assert.doesNotMatch(prompt, /mistake history/);

  useFakeStore();
  mistakeStore.getProfile = async () => { throw new Error("db down"); };
  r = await call(requestHint, { body: { ...base, level: 1 } });
  assert.equal(r.status, 201);
});
