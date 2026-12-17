const test = require("node:test");
const assert = require("node:assert/strict");
const gemini = require("../services/gemini");
const { explainFailure } = require("../controllers/explainController");

const call = (body) =>
  new Promise((resolve) => {
    const res = {
      statusCode: 200,
      status(c) { this.statusCode = c; return this; },
      json(b) { resolve({ status: this.statusCode, body: b }); }
    };
    explainFailure({ body }, res);
  });

const body = {
  verdict: "Wrong Answer", source: "submit", title: "Two Sum", description: "d", lang: "python3",
  code: "def f(nums):\n    for i in range(len(nums) - 1):\n        pass",
  details: { input: "[1,2,3]", expected: "3", output: "2" }
};
const reply = {
  category: "off_by_one", where: "Line 2, the loop range",
  quotedLine: "for i in range(len(nums) - 1):",
  explanation: "The last element is never visited, so [1,2,3] misses 3.",
  checkYourself: "Which indices does the loop visit for a list of length 3?"
};

test("returns a validated explanation", async () => {
  let prompt;
  gemini.generateJson = async (p) => { prompt = p; return JSON.stringify(reply); };
  const r = await call(body);
  assert.equal(r.status, 200);
  assert.equal(r.body.explanation.categoryLabel, "Off-by-one");
  assert.match(prompt, /<failing_input>\n\[1,2,3\]/);
});

test("retries once when the model writes a fix, then succeeds", async () => {
  const replies = [JSON.stringify({ ...reply, explanation: "Use `for i in range(len(nums)):`" }), JSON.stringify(reply)];
  let calls = 0;
  gemini.generateJson = async () => { calls++; return replies.shift(); };
  const r = await call(body);
  assert.equal(r.status, 200);
  assert.equal(calls, 2);
});

test("gives up after two rule-breaking replies", async () => {
  gemini.generateJson = async () => JSON.stringify({ ...reply, quotedLine: "for i in range(len(nums)):" });
  const r = await call(body);
  assert.equal(r.status, 502);
  assert.match(r.body.error, /broke the "point, don't fix" rules twice/);
});

test("validates input and maps upstream errors", async () => {
  assert.equal((await call({ ...body, verdict: "Accepted" })).status, 400);
  gemini.generateJson = async () => { const e = new Error("x"); e.code = "NO_API_KEY"; throw e; };
  assert.equal((await call(body)).status, 503);
  gemini.generateJson = async () => { const e = new Error("x"); e.code = "UPSTREAM"; throw e; };
  assert.equal((await call(body)).status, 502);
});
