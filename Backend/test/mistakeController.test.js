// Mistake memory controller and store, with Mongo and Gemini stubbed out.
const test = require("node:test");
const assert = require("node:assert/strict");
const gemini = require("../services/gemini");
const Mistake = require("../models/Mistake");
const store = require("../services/mistakeStore");
const realStore = { ...store }; // the real functions, before any test stubs them
const { recordMistake, getMistakeProfile } = require("../controllers/mistakeController");
const { explainFailure } = require("../controllers/explainController");
const { mistakeSectionHtml } = require("../services/emailService");
const { runTool } = require("../services/coachTools");

const respond = (fn, req) =>
  new Promise((resolve) => {
    const res = {
      statusCode: 200,
      status(c) { this.statusCode = c; return this; },
      json(b) { resolve({ status: this.statusCode, body: b }); }
    };
    fn(req, res);
  });

const body = {
  username: "ankit", slug: "two-sum", title: "Two Sum", verdict: "Wrong Answer", lang: "python3",
  code: "def f(nums):\n    return nums[0]",
  details: { input: "[]", expected: "0", output: "error" }
};
const good = JSON.stringify({ category: "edge_case", trigger: "empty_input", reason: "Reads the first element of an empty list." });

// Captures what the controller saves instead of touching Mongo.
function fakeStore({ existing = null } = {}) {
  const saved = [];
  store.findMistake = async () => existing;
  store.saveMistake = async (m) => { saved.push(m); return { username: m.username, ...m.classification, classifiedBy: m.classifiedBy }; };
  store.filedView = async (doc) => ({ category: doc.category, trigger: doc.trigger, classifiedBy: doc.classifiedBy, categoryCount: 1 });
  return saved;
}

test("classifies and files a failed submit", async () => {
  const saved = fakeStore();
  let prompt;
  gemini.generateJson = async (p) => { prompt = p; return good; };
  const r = await respond(recordMistake, { body });
  assert.equal(r.status, 201);
  assert.deepEqual(r.body.filed, { category: "edge_case", trigger: "empty_input", classifiedBy: "auto", categoryCount: 1 });
  assert.equal(saved[0].slug, "two-sum");
  assert.match(prompt, /<failing_input>\n\[\]/);
});

test("an already filed failure makes no AI call", async () => {
  fakeStore({ existing: { category: "off_by_one", trigger: "none", classifiedBy: "explain" } });
  gemini.generateJson = async () => assert.fail("should not call the model");
  const r = await respond(recordMistake, { body });
  assert.equal(r.status, 200);
  assert.equal(r.body.cached, true);
  assert.equal(r.body.filed.category, "off_by_one");
});

test("retries a label that doesn't fit the verdict, then files the verdict fallback", async () => {
  const saved = fakeStore();
  let calls = 0;
  gemini.generateJson = async () => { calls++; return JSON.stringify({ category: "misread_problem", trigger: "none", reason: "x" }); };
  const r = await respond(recordMistake, { body: { ...body, verdict: "Time Limit Exceeded" } });
  assert.equal(calls, 2);
  assert.equal(r.status, 201);
  assert.equal(saved[0].classifiedBy, "fallback");
  assert.equal(saved[0].classification.category, "too_slow");
});

test("a trigger the input contradicts is filed as none", async () => {
  const saved = fakeStore();
  gemini.generateJson = async () => good;
  await respond(recordMistake, { body: { ...body, details: { input: "[1,2,3]" } } });
  assert.equal(saved[0].classification.trigger, "none");
  assert.equal(saved[0].classification.category, "edge_case");
});

test("bad requests and a missing API key", async () => {
  fakeStore();
  assert.equal((await respond(recordMistake, { body: { ...body, verdict: "Accepted" } })).status, 400);
  assert.equal((await respond(recordMistake, { body: { ...body, username: "" } })).status, 400);
  gemini.generateJson = async () => { const e = new Error("no key"); e.code = "NO_API_KEY"; throw e; };
  assert.equal((await respond(recordMistake, { body })).status, 503);
  assert.equal((await respond(getMistakeProfile, { params: { username: "../x" }, query: {} })).status, 400);
});

test("profile endpoint clamps the range", async () => {
  let opts;
  store.getProfile = async (u, o) => { opts = o; return { total: 0 }; };
  await respond(getMistakeProfile, { params: { username: "ankit" }, query: { days: "5000" } });
  assert.equal(opts.days, 365);
  await respond(getMistakeProfile, { params: { username: "ankit" }, query: {} });
  assert.equal(opts.days, 90);
});

test("explain files the explainer's category for submits only", async () => {
  const saved = fakeStore();
  gemini.generateJson = async () =>
    JSON.stringify({ category: "off_by_one", where: "Line 2", quotedLine: "", explanation: "The empty list has no first element.", checkYourself: "What is nums[0] for []?" });
  const r = await respond(explainFailure, { body: { ...body, source: "submit", description: "d" } });
  assert.equal(r.status, 200);
  assert.equal(r.body.filed.category, "off_by_one");
  assert.equal(saved[0].classifiedBy, "explain");

  const run = await respond(explainFailure, { body: { ...body, source: "run", description: "d" } });
  assert.equal(run.body.filed, undefined);
  assert.equal(saved.length, 1);
});

test("explain still answers when filing fails", async () => {
  fakeStore();
  store.saveMistake = async () => { throw new Error("db down"); };
  gemini.generateJson = async () =>
    JSON.stringify({ category: "off_by_one", where: "Line 2", quotedLine: "", explanation: "e", checkYourself: "q" });
  const r = await respond(explainFailure, { body: { ...body, source: "submit", description: "d" } });
  assert.equal(r.status, 200);
  assert.ok(r.body.explanation);
  assert.equal(r.body.filed, undefined);
});

test("saveMistake: auto never overwrites, explain replaces the category but keeps trigger and reason", async () => {
  const updates = [];
  Mistake.findOneAndUpdate = async (key, update) => { updates.push({ key, update }); return { _id: 1, username: key.username, category: "x", tags: ["Array"] }; };
  const classification = { category: "edge_case", trigger: "empty_input", triggerChecked: true, reason: "r" };
  await realStore.saveMistake({ ...body, classification, classifiedBy: "auto" });
  await realStore.saveMistake({ ...body, classification: { category: "off_by_one", reason: "" }, classifiedBy: "explain" });

  const [auto, explain] = updates;
  assert.equal(auto.key.problemSlug, "two-sum");
  assert.equal(auto.update.$set, undefined);
  assert.equal(auto.update.$setOnInsert.category, "edge_case");
  assert.deepEqual(explain.update.$set, { category: "off_by_one", classifiedBy: "explain" });
  assert.equal(explain.update.$setOnInsert.trigger, "none");
  assert.equal(explain.update.$setOnInsert.reason, "");
});

test("saveMistake retries once after losing an insert race", async () => {
  let calls = 0;
  Mistake.findOneAndUpdate = async () => {
    calls++;
    if (calls === 1) { const e = new Error("dup"); e.code = 11000; throw e; }
    return { _id: 1, username: "ankit", category: "edge_case", tags: ["Array"] };
  };
  const doc = await realStore.saveMistake({ ...body, classification: { category: "edge_case" }, classifiedBy: "auto" });
  assert.equal(calls, 2);
  assert.equal(doc.category, "edge_case");
});

test("email section: only with a ready profile, and escaped", () => {
  assert.equal(mistakeSectionHtml(null), "");
  assert.equal(mistakeSectionHtml({ ready: false, headline: "" }), "");
  const html = mistakeSectionHtml({
    ready: true, total: 10, headline: "40% of your failed submits are <b>x</b>.",
    categories: [{ category: "edge_case", label: "Edge case", share: 40 }, { category: "other", label: "Other", share: 10 }],
    tips: ["Run your code on an empty input before you submit."]
  });
  assert.match(html, /40% of your failed submits are &lt;b&gt;x&lt;\/b&gt;\./);
  assert.match(html, /last 10 failed submits/);
  assert.match(html, /Edge case/);
  assert.doesNotMatch(html, /Other/);
  assert.match(html, /empty input before you submit/);
});

test("coach tool returns the profile with clamped days", async () => {
  let opts;
  store.getProfile = async (u, o) => {
    opts = o;
    return {
      days: o.days, total: 6, ready: true, headline: "h",
      categories: [{ category: "edge_case", label: "Edge case", count: 3, share: 50, trend: "up" }],
      triggers: [], topics: [],
      recent: [{ title: "Two Sum", categoryLabel: "Edge case", triggerLabel: "", reason: "", failedAt: new Date("2026-12-01") }]
    };
  };
  const r = await runTool("ankit", "get_mistake_profile", { days: 3 });
  assert.equal(r.ok, true);
  assert.equal(opts.days, 7);
  assert.deepEqual(r.result.categories, [{ label: "Edge case", count: 3, percent: 50, trend: "up" }]);
  assert.deepEqual(r.result.recent, [{ problem: "Two Sum", mistake: "Edge case", trigger: undefined, reason: undefined, date: "2026-12-01" }]);
});
