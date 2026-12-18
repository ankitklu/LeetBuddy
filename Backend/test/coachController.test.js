const test = require("node:test");
const assert = require("node:assert/strict");
const { validate } = require("../controllers/coachController");

test("request validation", () => {
  assert.equal(validate({ username: "ankit", question: "What am I weakest at?" }), null);
  assert.match(validate({ question: "q" }), /username/);
  assert.match(validate({ username: "a/b", question: "q" }), /username/);
  assert.match(validate({ username: "a", question: " " }), /Ask a question/);
  assert.match(validate({ username: "a", question: "x".repeat(1001) }), /too long/);
  assert.match(validate({ username: "a", question: "q", history: [{ role: "system", text: "x" }] }), /history/);
  assert.match(validate({ username: "a", question: "q", history: Array(7).fill({ role: "user", text: "x" }) }), /at most 6/);
});
