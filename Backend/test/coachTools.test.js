const test = require("node:test");
const assert = require("node:assert/strict");
const practiceData = require("../services/practiceData");
const Submission = require("../models/Submission");
const User = require("../models/User");

let buckets = [];
practiceData.heatmapBuckets = async (username, start, end) => { practiceData.lastRange = { username, start, end }; return buckets; };
practiceData.submissionStats = async (username, opts) => ({ totalSubmissions: 4, totalTime: 3600, avgTime: 900, avgAttempts: 1.75, topicCounts: { Array: 3 }, _opts: opts });
const { runTool, TOOLS } = require("../services/coachTools");

const now = new Date("2026-12-18T15:00:00Z");

test("every tool has a declaration Gemini accepts", () => {
  for (const t of TOOLS) {
    assert.match(t.declaration.name, /^[a-z_]+$/);
    assert.ok(t.declaration.description.length > 20);
    assert.equal(t.declaration.parameters.type, "OBJECT");
  }
});

test("get_stats converts to minutes and validates the month", async () => {
  const r = await runTool("ankit", "get_stats", { month: "2026-12" });
  assert.equal(r.ok, true);
  assert.deepEqual(r.result, { period: "2026-12", problemsSolved: 4, totalMinutes: 60, avgMinutesPerProblem: 15, avgAttempts: 1.8, solvedPerTopic: { Array: 3 } });
  const bad = await runTool("ankit", "get_stats", { month: "December" });
  assert.equal(bad.ok, false);
  assert.match(bad.result.error, /YYYY-MM/);
});

test("get_heatmap: range, streaks and weekdays", async () => {
  buckets = [
    { date: "2026-12-10", count: 1 },
    { date: "2026-12-11", count: 2 },
    { date: "2026-12-12", count: 1 },
    { date: "2026-12-16", count: 1 },
    { date: "2026-12-17", count: 3 }
  ];
  const r = await runTool("ankit", "get_heatmap", { days: 9999 }, { now });
  assert.equal(r.result.days, 365, "clamped");
  const r2 = await runTool("ankit", "get_heatmap", { days: 14 }, { now });
  assert.equal(r2.result.from, "2026-12-05");
  assert.equal(r2.result.to, "2026-12-18");
  assert.equal(r2.result.problemsSolved, 8);
  assert.equal(r2.result.activeDays, 5);
  assert.equal(r2.result.longestStreakDays, 3);
  assert.equal(r2.result.currentStreakDays, 2, "nothing yet today, so it counts from yesterday");
  assert.equal(r2.result.solvesPerWeekday.Thu, 4, "Dec 10 (1) and Dec 17 (3) are Thursdays");
  assert.equal(r2.result.solvesPerWeekday.Fri, 2);
});

test("get_topic_breakdown and get_goals shape the data", async () => {
  Submission.aggregate = async () => [
    { _id: "Dynamic Programming", solved: 3, avgAttempts: 3.33, avgSeconds: 1800, withHints: 2, avgScore: 61.7, lastSolved: new Date("2026-12-01") }
  ];
  const t = await runTool("ankit", "get_topic_breakdown", {});
  assert.deepEqual(t.result.topics[0], { topic: "Dynamic Programming", solved: 3, avgAttempts: 3.3, avgMinutes: 30, hintRatePercent: 67, avgScore: 62, lastSolved: "2026-12-01" });

  User.findOne = () => ({ lean: async () => ({ preferences: { goals: { dailyQuestions: 2, focusTopics: ["Graph"] } }, streak: { current: 4 }, timezone: "Asia/Kolkata" }) });
  const g = await runTool("ankit", "get_goals", {});
  assert.deepEqual(g.result, { found: true, dailyQuestionsGoal: 2, focusTopics: ["Graph"], streakDays: 4, timezone: "Asia/Kolkata" });
});

test("unknown tools and failing data never throw", async () => {
  assert.equal((await runTool("u", "drop_database", {})).ok, false);
  Submission.aggregate = async () => { throw new Error("db down"); };
  const r = await runTool("u", "get_topic_breakdown", {});
  assert.deepEqual(r, { ok: false, result: { error: "This data is unavailable right now." } });
});
