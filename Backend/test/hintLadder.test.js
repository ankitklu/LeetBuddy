const test = require("node:test");
const assert = require("node:assert/strict");
const h = require("../services/hintLadder");

test("score starts at 100 and drops by each level's cost", () => {
  assert.equal(h.computeScore([]), 100);
  assert.equal(h.computeScore([1]), 90);
  assert.equal(h.computeScore([1, 2]), 65);
  assert.equal(h.computeScore([1, 2, 3]), 25);
});

test("score ignores duplicate levels", () => {
  assert.equal(h.computeScore([1, 1, 2, 2]), 65);
});

test("levels unlock in order; revealed levels can be re-read", () => {
  assert.equal(h.validateLevelRequest(1, []), null);
  assert.match(h.validateLevelRequest(2, []), /Reveal level 1/);
  assert.match(h.validateLevelRequest(3, [1]), /Reveal level 2/);
  assert.equal(h.validateLevelRequest(2, [1]), null);
  assert.equal(h.validateLevelRequest(1, [1, 2]), null);
});

test("rejects out-of-range or non-integer levels", () => {
  for (const bad of [0, 4, 1.5, NaN, -1]) {
    assert.ok(h.validateLevelRequest(bad, []), `level ${bad} should be rejected`);
  }
});

test("slug validation", () => {
  assert.ok(h.isValidSlug("two-sum"));
  assert.ok(h.isValidSlug("3sum"));
  for (const bad of ["", "Two-Sum", "two_sum", "../x", "a--b", "-a", null, "x".repeat(121)]) {
    assert.equal(h.isValidSlug(bad), false, `${bad} should be invalid`);
  }
});

test("schema asks for pseudocode only at level 3", () => {
  assert.deepEqual(h.schemaFor(1).required, ["title", "body"]);
  assert.deepEqual(h.schemaFor(3).required, ["title", "body", "pseudocode"]);
  assert.equal(h.schemaFor(3).properties.pseudocode.type, "ARRAY");
});

test("prompt includes level rules, problem, code and earlier hints", () => {
  const p = h.buildPrompt({
    level: 2,
    title: "Two Sum",
    description: "Find two numbers that add up to target.",
    code: "class Solution {}",
    previousHints: [{ level: 1, body: "What have you already seen?" }]
  });
  assert.match(p, /hint level 2 of 3: "Approach"/);
  assert.match(p, /Find two numbers/);
  assert.match(p, /class Solution/);
  assert.match(p, /Level 1 \(Nudge\): What have you already seen\?/);
});

test("prompt truncates very long input", () => {
  const p = h.buildPrompt({ level: 1, title: "x", description: "a".repeat(10000), code: "" });
  assert.match(p, /\[truncated\]/);
  assert.ok(p.length < 9000);
});

test("looksLikeCode spots real code but not prose or pseudocode", () => {
  const code = [
    "```python\nx = 1\n```",
    "def two_sum(nums, target):",
    "function solve(a) {",
    "public int[] twoSum(int[] nums, int target) {",
    "for (int i = 0; i < n; i++) {",
    "int count = 0;",
    "#include <vector>",
    "const f = (x) => { return x }"
  ];
  for (const c of code) assert.ok(h.looksLikeCode(c), `should flag: ${c}`);

  const prose = [
    "What do you need to remember about numbers you've already visited?",
    "Use a hash map from value to index; this gives O(n) time and O(n) space.",
    "FOR EACH index i in nums",
    "IF target - nums[i] is in the map, RETURN both indices",
    "SET seen to an empty map"
  ];
  for (const p of prose) assert.equal(h.looksLikeCode(p), false, `should not flag: ${p}`);
});

test("parseHintResponse accepts valid JSON for each level", () => {
  assert.deepEqual(h.parseHintResponse('{"title":"Think back","body":"What did you see before?"}', 1), {
    hint: { title: "Think back", body: "What did you see before?" }
  });
  const r = h.parseHintResponse(
    JSON.stringify({ title: "Steps", body: "Use a map.", pseudocode: ["SET seen to empty map", "FOR EACH i", "  "] }),
    3
  );
  assert.deepEqual(r.hint.pseudocode, ["SET seen to empty map", "FOR EACH i"]);
});

test("parseHintResponse rejects bad output", () => {
  assert.match(h.parseHintResponse("not json", 1).error, /valid JSON/);
  assert.match(h.parseHintResponse('{"title":"","body":"x"}', 1).error, /missing/);
  assert.match(h.parseHintResponse('{"title":"t","body":"def f(x):\\n  return x"}', 1).error, /contained code/);
  assert.match(h.parseHintResponse('{"title":"t","body":"b"}', 3).error, /no steps/);
  assert.match(
    h.parseHintResponse('{"title":"t","body":"b","pseudocode":["for (int i = 0; i < n; i++) {"]}', 3).error,
    /real code/
  );
});
