// Feeds LeetCode-shaped request/response sequences through the page hook's state machine.
const test = require("node:test")
const assert = require("node:assert/strict")
const { createTracker } = require("../inject-fetch.js")

function setup() {
  const events = []
  const t = createTracker((e) => events.push(e))
  return { events, done: (url, req, res) => t.onRequestDone(url, req && JSON.stringify(req), JSON.stringify(res)) }
}

const CODE = "class Solution:\n    def twoSum(self, nums, target):\n        return []"

test("submit -> pending polls -> final Wrong Answer carries code and failing case", () => {
  const { events, done } = setup()
  done("https://leetcode.com/problems/two-sum/submit/", { lang: "python3", typed_code: CODE, question_id: "1" }, { submission_id: 987 })
  done("/submissions/detail/987/check/", null, { state: "PENDING" })
  done("/submissions/detail/987/check/", null, { state: "STARTED" })
  assert.equal(events.length, 0, "no event until judging finishes")

  done("/submissions/detail/987/check/", null, {
    state: "SUCCESS", status_msg: "Wrong Answer", lang: "python3",
    last_testcase: "[3,2,4]\n6", expected_output: "[1,2]", code_output: "[]", std_output: "",
    total_correct: 12, total_testcases: 63
  })
  assert.equal(events.length, 1)
  assert.deepEqual(events[0], {
    id: "987", source: "submit", verdict: "Wrong Answer", slug: "two-sum", code: CODE, lang: "python3", attempts: 1,
    details: { input: "[3,2,4]\n6", expected: "[1,2]", output: "[]", stdout: "", error: "", totalCorrect: 12, totalTestcases: 63 }
  })
})

test("attempts count per problem", () => {
  const { events, done } = setup()
  for (const id of [1, 2]) {
    done("/problems/two-sum/submit/", { typed_code: "x" }, { submission_id: id })
    done(`/submissions/detail/${id}/check/`, null, { state: "SUCCESS", status_msg: "Accepted" })
  }
  done("/problems/3sum/submit/", { typed_code: "y" }, { submission_id: 3 })
  done("/submissions/detail/3/check/", null, { state: "SUCCESS", status_msg: "Accepted" })
  assert.deepEqual(events.map((e) => [e.slug, e.attempts]), [["two-sum", 1], ["two-sum", 2], ["3sum", 1]])
})

test("Run: 'Accepted' with a wrong answer is reported as Wrong Answer with the custom input", () => {
  const { events, done } = setup()
  done("/problems/two-sum/interpret_solution/", { typed_code: CODE, lang: "python3", data_input: "[2,7,11,15]\n9" }, { interpret_id: "runcode_1_abc" })
  done("/submissions/detail/runcode_1_abc/check/", null, {
    state: "SUCCESS", status_msg: "Accepted", correct_answer: false,
    code_answer: ["[]"], expected_code_answer: ["[0,1]"], std_output_list: ["", ""]
  })
  assert.equal(events[0].source, "run")
  assert.equal(events[0].verdict, "Wrong Answer")
  assert.equal(events[0].details.input, "[2,7,11,15]\n9")
  assert.equal(events[0].details.expected, "[0,1]")
  assert.equal(events[0].code, CODE)
})

test("TLE and runtime errors keep the error text", () => {
  const { events, done } = setup()
  done("/problems/a/submit/", { typed_code: "x" }, { submission_id: 5 })
  done("/submissions/detail/5/check/", null, {
    state: "SUCCESS", status_msg: "Runtime Error", runtime_error: "IndexError", full_runtime_error: "IndexError: list index out of range\nLine 3", last_testcase: "[]"
  })
  assert.equal(events[0].details.error, "IndexError: list index out of range\nLine 3")
  assert.equal(events[0].details.input, "[]")
})

test("a result whose submit we never saw still reports, without code", () => {
  const { events, done } = setup()
  done("/submissions/detail/42/check/", null, { state: "SUCCESS", status_msg: "Time Limit Exceeded", last_testcase: "big" })
  assert.equal(events[0].source, "submit")
  assert.equal(events[0].code, "")
  assert.equal(events[0].verdict, "Time Limit Exceeded")
})

test("ignores unrelated and malformed responses; long fields are truncated", () => {
  const { events, done } = setup()
  done("/graphql", { q: 1 }, { data: {} })
  done("/problems/x/submit/", { typed_code: "x" }, "not-an-object")
  done("/submissions/detail/9/check/", null, { state: "SUCCESS", status_msg: "Wrong Answer", last_testcase: "x".repeat(10000) })
  assert.equal(events.length, 1)
  assert.ok(events[0].details.input.length < 4100)
  assert.match(events[0].details.input, /\[truncated\]$/)
})

test("Accepted submit carries LeetCode's runtime, percentile and memory", () => {
  const { events, done } = setup()
  done("/problems/two-sum/submit/", { typed_code: CODE, lang: "python3" }, { submission_id: 55 })
  done("/submissions/detail/55/check/", null, {
    state: "SUCCESS", status_msg: "Accepted", status_runtime: "52 ms", runtime_percentile: 81.37,
    status_memory: "17.9 MB", total_correct: 63, total_testcases: 63
  })
  assert.equal(events[0].details.runtimeMs, 52)
  assert.equal(events[0].details.runtimePercentile, 81.37)
  assert.equal(events[0].details.memory, "17.9 MB")
})

test("a runtime of N/A is left out", () => {
  const { events, done } = setup()
  done("/problems/two-sum/submit/", { typed_code: CODE }, { submission_id: 56 })
  done("/submissions/detail/56/check/", null, { state: "SUCCESS", status_msg: "Time Limit Exceeded", status_runtime: "N/A" })
  assert.equal("runtimeMs" in events[0].details, false)
})
