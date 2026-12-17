const test = require("node:test");
const assert = require("node:assert/strict");
const gemini = require("../services/gemini");
const { analyzeComplexity } = require("../controllers/complexityController");

const call = (body) =>
  new Promise((resolve) => {
    const res = {
      statusCode: 200,
      status(c) { this.statusCode = c; return this; },
      json(b) { resolve({ status: this.statusCode, body: b }); }
    };
    analyzeComplexity({ body }, res);
  });

const description = "Constraints: 1 <= nums.length <= 10^5";
const body = { code: "def f(nums):\n    return sorted(nums)", lang: "python3", description, runtimeMs: "120 ms", runtimePercentile: 60 };
const reply = {
  timeComplexity: "O(n log n)", spaceComplexity: "O(n)",
  justification: "sorted() is the only non-constant step.",
  inputSizes: [{ name: "n", max: 100000, constraint: "1 <= nums.length <= 10^5" }]
};

test("returns the structured answer plus the runtime check", async () => {
  gemini.generateJson = async () => JSON.stringify(reply);
  const r = await call(body);
  assert.equal(r.status, 200);
  assert.equal(r.body.timeComplexity, "O(n log n)");
  assert.equal(r.body.check.status, "consistent");
  assert.equal(r.body.check.actualMs, 120);
});

test("retries once on a malformed answer", async () => {
  const replies = [JSON.stringify({ ...reply, timeComplexity: "n log n time" }), JSON.stringify(reply)];
  let calls = 0;
  gemini.generateJson = async () => { calls++; return replies.shift(); };
  const r = await call(body);
  assert.equal(calls, 2);
  assert.equal(r.status, 200);
});

test("gives up after two malformed answers", async () => {
  gemini.generateJson = async () => JSON.stringify({ ...reply, justification: "" });
  const r = await call(body);
  assert.equal(r.status, 502);
  assert.match(r.body.error, /required format/);
});

test("validates input and maps a missing key to 503", async () => {
  assert.equal((await call({})).status, 400);
  gemini.generateJson = async () => { const e = new Error("x"); e.code = "NO_API_KEY"; throw e; };
  assert.equal((await call(body)).status, 503);
});
