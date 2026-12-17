const test = require("node:test");
const assert = require("node:assert/strict");
const { parseBigO, formatCount } = require("../services/bigO");
const { parseAnalysis, checkAgainstRuntime, numbersIn, parseRuntimeMs, buildPrompt } = require("../services/complexityCheck");

const DESCRIPTION = `Given an array nums ... Constraints: 2 <= nums.length <= 10^4  -10^9 <= nums[i] <= 10^9`;
const good = {
  timeComplexity: "O(n log n)",
  spaceComplexity: "O(n)",
  justification: "Sorting the array dominates; the scan after it is linear.",
  inputSizes: [{ name: "n", max: 10000, constraint: "2 <= nums.length <= 10^4" }]
};

test("parseBigO reads common shapes and evaluates them", () => {
  const cases = [
    ["O(1)", {}, 1],
    ["O(n)", { n: 100 }, 100],
    ["O(n^2)", { n: 100 }, 10000],
    ["O(n²)", { n: 10 }, 100],
    ["O(n log n)", { n: 1024 }, 10240],
    ["O(n * m)", { n: 3, m: 4 }, 12],
    ["O(V + E)", { V: 5, E: 7 }, 12],
    ["O(2^n)", { n: 10 }, 1024],
    ["O(n!)", { n: 5 }, 120],
    ["O(sqrt(n))", { n: 144 }, 12],
    ["O(log n)", { n: 8 }, 3],
    ["O(n·k)", { n: 2, k: 3 }, 6]
  ];
  for (const [text, env, want] of cases) {
    const p = parseBigO(text);
    assert.ok(p.ok, `${text}: ${p.error}`);
    assert.equal(p.evaluate(env), want, text);
  }
  assert.deepEqual(parseBigO("O(n + m log m)").vars.sort(), ["m", "n"]);
});

test("parseBigO rejects prose and broken expressions", () => {
  for (const bad of ["fast", "linear time", "O(n", "O(n where n is size)", "O()", "n^2"]) {
    assert.equal(parseBigO(bad).ok, false, bad);
  }
});

test("numbersIn understands constraint notation", () => {
  assert.deepEqual(numbersIn("1 <= nums.length <= 10^5"), [1, 100000]);
  assert.deepEqual(numbersIn("1 <= n <= 2 * 10^4"), [1, 20000]);
  assert.ok(numbersIn("-2^31 <= x <= 2^31 - 1").includes(2 ** 31));
  assert.deepEqual(numbersIn("1 <= k <= 1,000"), [1, 1000]);
});

test("accepts a well-formed answer and marks input sizes verified", () => {
  const { result, error } = parseAnalysis(JSON.stringify(good), { description: DESCRIPTION });
  assert.equal(error, undefined);
  assert.equal(result.timeComplexity, "O(n log n)");
  assert.equal(result.inputSizes[0].verified, true);
});

test("rejects answers that break the format", () => {
  const broken = [
    [{ ...good, timeComplexity: "Linear-ish" }, /timeComplexity/],
    [{ ...good, spaceComplexity: "O(n" }, /spaceComplexity/],
    [{ ...good, justification: "" }, /justification is missing/],
    [{ ...good, justification: "Line one.\nLine two." }, /more than one line/],
    [{ ...good, justification: "x".repeat(300) }, /longer than/],
    [{ ...good, inputSizes: [] }, /no input size given for n/],
    [{ ...good, inputSizes: [{ name: "n", max: 10000, constraint: "1 <= n <= 10^4" }] }, /not quoted from the problem/],
    [{ ...good, inputSizes: [{ name: "n", max: 100000, constraint: "2 <= nums.length <= 10^4" }] }, /does not appear in its constraint/],
    [{ ...good, timeComplexity: "O(n * m)" }, /no input size given for m/]
  ];
  for (const [answer, why] of broken) {
    const { error } = parseAnalysis(JSON.stringify(answer), { description: DESCRIPTION });
    assert.match(error || "", why, JSON.stringify(answer).slice(0, 80));
  }
  assert.match(parseAnalysis("not json").error, /not valid JSON/);
});

test("without a description, sizes are accepted but unverified", () => {
  const { result } = parseAnalysis(JSON.stringify(good), {});
  assert.equal(result.inputSizes[0].verified, false);
  const check = checkAgainstRuntime(result, { lang: "python3", runtimeMs: 50 });
  assert.equal(check.status, "unchecked");
});

const analysis = (time, max) => ({
  timeComplexity: time,
  spaceComplexity: "O(1)",
  justification: "j",
  inputSizes: [{ name: "n", max, constraint: "c", verified: true }]
});

test("runtime check: consistent", () => {
  const c = checkAgainstRuntime(analysis("O(n log n)", 1e5), { lang: "python3", runtimeMs: "180 ms" });
  assert.equal(c.status, "consistent");
  assert.match(c.message, /n = 100 thousand/);
  assert.match(c.message, /agree/);
});

test("runtime check: claim far slower than the real run", () => {
  const c = checkAgainstRuntime(analysis("O(n^2)", 1e5), { lang: "python3", runtimeMs: 45 });
  assert.equal(c.status, "claim_too_slow");
  assert.match(c.message, /10 billion steps/);
  assert.match(c.message, /45 ms/);
});

test("runtime check: code far slower than the claim", () => {
  const c = checkAgainstRuntime(analysis("O(n)", 1e5), { lang: "cpp", runtimeMs: 2500 });
  assert.equal(c.status, "slower_than_claim");
  assert.match(c.message, /hidden costs/);
});

test("runtime check: no runtime, and a low percentile note", () => {
  assert.equal(checkAgainstRuntime(analysis("O(n)", 1e5), {}).status, "unchecked");
  const c = checkAgainstRuntime(analysis("O(n log n)", 1e5), { lang: "java", runtimeMs: 20, runtimePercentile: 9.5 });
  assert.match(c.message, /beat only 10%/);
});

test("helpers", () => {
  assert.equal(parseRuntimeMs("52 ms"), 52);
  assert.equal(parseRuntimeMs("1.2 s"), 1200);
  assert.equal(parseRuntimeMs(""), undefined);
  assert.equal(formatCount(1.66e6), "1.7 million");
  assert.match(buildPrompt({ code: "x", lang: "go", description: "d" }), /<problem>\nd\n<\/problem>[\s\S]*<code language="go">/);
});
