const test = require("node:test");
const assert = require("node:assert/strict");
const f = require("../services/failureExplainer");

const CODE = `class Solution {
public:
    int search(vector<int>& nums, int target) {
        int lo = 0, hi = nums.size();
        while (lo < hi) {
            int mid = (lo + hi) / 2;
            if (nums[mid] == target) return mid;
            if (nums[mid] < target) lo = mid;
            else hi = mid;
        }
        return -1;
    }
};`;

const good = {
  category: "off_by_one",
  where: "Line 8, where lo moves after comparing nums[mid]",
  quotedLine: "if (nums[mid] < target) lo = mid;",
  explanation: "For input [1,2] with target 2, lo stays at 0 because `lo = mid` never moves past mid when hi - lo is 1. The loop never ends.",
  checkYourself: "With lo = 0 and hi = 2, what is mid on each iteration, and does the range ever shrink?",
  complexityNote: ""
};

test("validateRequest", () => {
  assert.match(f.validateRequest({ verdict: "Accepted", code: "x" }), /verdict must be/);
  assert.match(f.validateRequest({ verdict: "Wrong Answer", code: "  " }), /code is required/);
  assert.equal(f.validateRequest({ verdict: "Time Limit Exceeded", code: "x" }), null);
});

test("prompt numbers the code lines and includes the failing case", () => {
  const p = f.buildPrompt({
    verdict: "Wrong Answer", source: "submit", title: "Binary Search", description: "Find target.",
    code: CODE, lang: "cpp",
    details: { input: "[1,2]\n2", expected: "1", output: "-1", totalCorrect: 40, totalTestcases: 47 }
  });
  assert.match(p, /  8\|\s+if \(nums\[mid\] < target\) lo = mid;/);
  assert.match(p, /<failing_input>\n\[1,2\]\n2\n<\/failing_input>/);
  assert.match(p, /<expected_output>\n1\n/);
  assert.match(p, /40 of 47 tests passed/);
  assert.match(p, /NEVER write corrected code/);
  assert.match(p, /Trace the failing input/);
  assert.doesNotMatch(p, /<stdout>/); // empty sections are left out
});

test("TLE prompt focuses on complexity", () => {
  const p = f.buildPrompt({ verdict: "Time Limit Exceeded", code: "x", details: {} });
  assert.match(p, /time complexity/);
  assert.match(p, /complexityNote/);
});

test("accepts a good explanation and quoting the student's own code", () => {
  const r = f.parseExplanation(JSON.stringify(good), CODE);
  assert.ok(r.explanation, r.error);
  assert.equal(r.explanation.categoryLabel, "Off-by-one");
});

test("quotedLine must be copied from the student's code (whitespace-insensitive)", () => {
  assert.ok(f.parseExplanation(JSON.stringify({ ...good, quotedLine: "if(nums[mid]<target) lo=mid;" }), CODE).explanation);
  const r = f.parseExplanation(JSON.stringify({ ...good, quotedLine: "if (nums[mid] < target) lo = mid + 1;" }), CODE);
  assert.match(r.error, /not from the student's code/);
});

test("rejects inline code that is a fix, not a quote", () => {
  const r = f.parseExplanation(JSON.stringify({ ...good, explanation: "Use `lo = mid + 1` instead." }), CODE);
  assert.match(r.error, /not the student's: lo = mid \+ 1/);
});

test("allows big-O and plain identifiers in backticks", () => {
  const r = f.parseExplanation(
    JSON.stringify({ ...good, explanation: "This is `O(n^2)` because `nums` is scanned for every `mid`." }),
    CODE
  );
  assert.ok(r.explanation, r.error);
});

test("rejects code blocks and statements", () => {
  for (const explanation of ["Try:\n```cpp\nlo = mid + 1;\n```", "Write it as\nwhile (lo <= hi) {"]) {
    const r = f.parseExplanation(JSON.stringify({ ...good, explanation }), CODE);
    assert.ok(r.error, `should reject: ${explanation}`);
  }
});

test("unknown categories fall back to other; missing fields are rejected", () => {
  assert.equal(f.parseExplanation(JSON.stringify({ ...good, category: "vibes" }), CODE).explanation.category, "other");
  assert.match(f.parseExplanation(JSON.stringify({ ...good, checkYourself: "" }), CODE).error, /missing/);
  assert.match(f.parseExplanation("nope", CODE).error, /valid JSON/);
});

test("schema uses an enum of categories", () => {
  assert.deepEqual(f.RESPONSE_SCHEMA.properties.category.enum, Object.keys(f.CATEGORIES));
});
