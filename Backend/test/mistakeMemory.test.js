const test = require("node:test");
const assert = require("node:assert/strict");
const {
  checkTrigger,
  parseClassification,
  fallbackClassification,
  buildProfile,
  hintNote,
  validateRequest,
  buildPrompt,
  codeHash
} = require("../services/mistakeMemory");

const code = "def f(nums):\n    return nums[0]";
const parse = (obj, verdict = "Wrong Answer", input = "[]") =>
  parseClassification(JSON.stringify(obj), { verdict, code, details: { input } });

test("request validation", () => {
  const ok = { username: "ankit", verdict: "Wrong Answer", code: "x" };
  assert.equal(validateRequest(ok), null);
  assert.match(validateRequest({ ...ok, username: "a b" }), /username/);
  assert.match(validateRequest({ ...ok, verdict: "Accepted" }), /verdict/);
  assert.match(validateRequest({ ...ok, code: " " }), /code/);
});

test("prompt lists only categories that fit the verdict and fences the data", () => {
  const p = buildPrompt({ verdict: "Time Limit Exceeded", title: "T", code, details: { input: "[1]" } });
  assert.match(p, /- too_slow: Too slow/);
  assert.doesNotMatch(p, /- misread_problem/);
  assert.match(p, /<failing_input>\n\[1\]\n<\/failing_input>/);
});

test("trigger checks against the failing input", () => {
  assert.deepEqual(checkTrigger("empty_input", "[]", "Wrong Answer"), { trigger: "empty_input", triggerChecked: true });
  assert.deepEqual(checkTrigger("empty_input", 's = ""', "Wrong Answer").trigger, "empty_input");
  assert.equal(checkTrigger("empty_input", "[1,2]", "Wrong Answer").trigger, "none");
  assert.equal(checkTrigger("empty_input", "[1,2]", "Wrong Answer").droppedTrigger, "empty_input");
  assert.equal(checkTrigger("single_element", "[[5]]", "Wrong Answer").trigger, "single_element");
  assert.equal(checkTrigger("single_element", "[1,2]\n3", "Wrong Answer").trigger, "none");
  assert.equal(checkTrigger("duplicates", "[1,2,2,3]", "Wrong Answer").trigger, "duplicates");
  assert.equal(checkTrigger("duplicates", "[1,2,3]", "Wrong Answer").trigger, "none");
  assert.equal(checkTrigger("negative_numbers", "[3,-1]", "Wrong Answer").trigger, "negative_numbers");
  assert.equal(checkTrigger("negative_numbers", "[3,1]\nk = 2", "Wrong Answer").trigger, "none");
  assert.equal(checkTrigger("zeros", "[0,1]", "Wrong Answer").trigger, "zeros");
  assert.equal(checkTrigger("zeros", "[10,1.5]", "Wrong Answer").trigger, "none");
  assert.equal(checkTrigger("large_numbers", "[2147483647]", "Wrong Answer").trigger, "large_numbers");
  assert.equal(checkTrigger("sorted_input", "[1,2,3,4]", "Wrong Answer").trigger, "sorted_input");
  assert.equal(checkTrigger("sorted_input", "[3,1,2]", "Wrong Answer").trigger, "none");
  assert.equal(checkTrigger("large_input", "[1,2]", "Time Limit Exceeded").trigger, "large_input");
  assert.equal(checkTrigger("large_input", "[1,2]", "Wrong Answer").trigger, "none");
  // No input to check against: kept, but marked unchecked.
  assert.deepEqual(checkTrigger("duplicates", "", "Wrong Answer"), { trigger: "duplicates", triggerChecked: false });
  assert.equal(checkTrigger("made_up", "[]", "Wrong Answer").trigger, "none");
});

test("accepts a valid classification", () => {
  const r = parse({ category: "edge_case", trigger: "empty_input", reason: "Reads the first element without checking the list is empty." });
  assert.deepEqual(r.classification, {
    category: "edge_case",
    trigger: "empty_input",
    triggerChecked: true,
    reason: "Reads the first element without checking the list is empty."
  });
});

test("rejects labels that don't fit, long reasons and code", () => {
  assert.match(parse({ category: "nope", trigger: "none", reason: "x" }).error, /Unknown category/);
  assert.match(parse({ category: "too_slow", trigger: "none", reason: "x" }, "Wrong Answer").error, /does not fit/);
  assert.match(parse({ category: "misread_problem", trigger: "none", reason: "x" }, "Time Limit Exceeded").error, /does not fit/);
  assert.match(parse({ category: "edge_case", trigger: "none", reason: "" }).error, /reason/);
  assert.match(parse({ category: "edge_case", trigger: "none", reason: "x".repeat(241) }).error, /one sentence/);
  assert.match(parse({ category: "edge_case", trigger: "none", reason: "Add `if not nums: return 0` first." }).error, /code/);
  assert.match(parseClassification("not json", { verdict: "Wrong Answer", code }).error, /JSON/);
});

test("fallback uses the verdict", () => {
  assert.equal(fallbackClassification("Time Limit Exceeded").category, "too_slow");
  assert.equal(fallbackClassification("Runtime Error").category, "runtime_error");
  assert.equal(fallbackClassification("Wrong Answer").category, "other");
});

test("code hash ignores whitespace changes", () => {
  assert.equal(codeHash("a  =\n1"), codeHash("a = 1"));
  assert.notEqual(codeHash("a = 1"), codeHash("a = 2"));
});

const now = new Date("2026-12-20T12:00:00Z");
const ago = (days) => new Date(now.getTime() - days * 86400000);
const m = (category, trigger, daysAgo, tags = []) => ({ category, trigger, failedAt: ago(daysAgo), tags });

test("profile: not ready below 5 failures", () => {
  const p = buildProfile([m("edge_case", "empty_input", 1), m("off_by_one", "none", 2)], { now });
  assert.equal(p.total, 2);
  assert.equal(p.ready, false);
  assert.equal(p.headline, "");
  assert.deepEqual(p.tips, []);
  assert.equal(p.categories[0].share, 50);
  assert.equal(hintNote(p), "");
});

test("profile: headline names the top category and trigger with a real percentage", () => {
  const list = [
    m("edge_case", "empty_input", 1, ["Array"]),
    m("edge_case", "empty_input", 3, ["Array", "Two Pointers"]),
    m("edge_case", "empty_input", 5, ["String"]),
    m("edge_case", "empty_input", 8, ["Array"]),
    m("off_by_one", "none", 10, ["Binary Search"]),
    m("off_by_one", "none", 12),
    m("overflow", "large_numbers", 20),
    m("other", "none", 25),
    m("too_slow", "large_input", 30),
    m("logic_error", "none", 40),
    m("edge_case", "empty_input", 200) // outside the 90-day window
  ];
  const p = buildProfile(list, { now });
  assert.equal(p.total, 10);
  assert.equal(p.ready, true);
  assert.equal(p.headline, "40% of your failed submits are missed edge cases on empty input.");
  assert.deepEqual(p.categories[0], { category: "edge_case", label: "Edge case", count: 4, share: 40 }); // only 1 failure older than 30 days: no trend
  assert.equal(p.triggers[0].trigger, "empty_input");
  assert.deepEqual(p.topics[0], { tag: "Array", count: 3 });
  assert.deepEqual(p.tips, [
    "Run your code on an empty input before you submit.",
    "Before submitting, list the smallest and strangest inputs the constraints allow and run them.",
    "Check the first and last index of every loop and range."
  ]);
  assert.match(hintNote(p), /bugs on empty input, missed edge cases \(40%\), off-by-one errors \(20%\)/);
});

test("profile: without a strong pair the headline is the top category, never 'other'", () => {
  const list = [
    m("other", "none", 1), m("other", "none", 2), m("other", "none", 3),
    m("off_by_one", "none", 4), m("off_by_one", "zeros", 5), m("logic_error", "none", 6)
  ];
  const p = buildProfile(list, { now });
  assert.equal(p.headline, "33% of your failed submits are off-by-one errors.");
});

test("profile: too slow reads naturally", () => {
  const list = Array.from({ length: 5 }, (_, i) => m("too_slow", "large_input", i));
  assert.equal(buildProfile(list, { now }).headline, "100% of your failed submits were too slow on large inputs.");
});

test("profile: trend needs enough data on both sides", () => {
  const p = buildProfile([m("edge_case", "none", 1), m("edge_case", "none", 2), m("edge_case", "none", 3), m("off_by_one", "none", 40), m("off_by_one", "none", 50)], { now });
  assert.equal(p.categories[0].trend, undefined);
});

test("profile: trend compares the last 30 days with the rest of the range", () => {
  const list = [
    m("edge_case", "none", 1), m("edge_case", "none", 2), m("edge_case", "none", 3), // recent: all edge cases
    m("off_by_one", "none", 40), m("off_by_one", "none", 50), m("edge_case", "none", 60) // before: mostly off-by-one
  ];
  const p = buildProfile(list, { now });
  const by = Object.fromEntries(p.categories.map((c) => [c.category, c.trend]));
  assert.deepEqual(by, { edge_case: "up", off_by_one: "down" });
});
