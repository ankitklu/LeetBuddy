// The AI coach's tools. Each one is a read-only view of the user's own data.
//
// Guardrails:
// - The username comes from the request, never from the model: a tool can't read someone else's data.
// - Every argument is validated and clamped here; the model's arguments are treated as untrusted.
// - Results are compact and capped in size, with times in minutes, so the model can quote them as-is.
const Submission = require("../models/Submission");
const Session = require("../models/Session");
const User = require("../models/User");
const { submissionStats, heatmapBuckets, sessionStats } = require("./practiceData");
const { getComprehensiveUserStats } = require("./leetcodeAPI");
const mistakeStore = require("./mistakeStore");

const MAX_RESULT_CHARS = 6000;
const DAY = 24 * 60 * 60 * 1000;

const round = (n, d = 1) => (Number.isFinite(n) ? Math.round(n * 10 ** d) / 10 ** d : null);
const minutes = (seconds) => round((seconds || 0) / 60);
const ymd = (date) => new Date(date).toISOString().slice(0, 10);

function intArg(value, { min, max, fallback }) {
  const n = Number(value);
  if (value === undefined || value === null || !Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function monthArg(value) {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
    throw new ToolArgError('month must look like "YYYY-MM"');
  }
  return value;
}

class ToolArgError extends Error {}

// ---- tools ----

const getStats = {
  declaration: {
    name: "get_stats",
    description:
      "Totals for problems solved with LeetBuddy (same data as GET /api/submissions/user/:username/stats): problems solved, average minutes per problem, average attempts, and how many solved problems used each algorithm topic. Optionally for one month.",
    parameters: {
      type: "OBJECT",
      properties: { month: { type: "STRING", description: 'Optional month as "YYYY-MM"' } }
    }
  },
  async run(username, args) {
    const month = monthArg(args.month);
    const s = await submissionStats(username, { month });
    return {
      period: month || "all time",
      problemsSolved: s.totalSubmissions || 0,
      totalMinutes: minutes(s.totalTime),
      avgMinutesPerProblem: minutes(s.avgTime),
      avgAttempts: round(s.avgAttempts),
      solvedPerTopic: s.topicCounts || {}
    };
  }
};

const getTopicBreakdown = {
  declaration: {
    name: "get_topic_breakdown",
    description:
      "Per algorithm topic: problems solved, average attempts, average minutes, share of problems where hints were used, average score (100 = no hints) and when it was last practised. Best tool for strengths and weaknesses.",
    parameters: { type: "OBJECT", properties: {} }
  },
  async run(username) {
    const rows = await Submission.aggregate([
      { $match: { username } },
      { $unwind: "$topics" },
      {
        $group: {
          _id: "$topics",
          solved: { $sum: 1 },
          avgAttempts: { $avg: "$attempts" },
          avgSeconds: { $avg: "$timeSpent" },
          withHints: { $sum: { $cond: [{ $gt: [{ $size: { $ifNull: ["$hintsUsed", []] } }, 0] }, 1, 0] } },
          avgScore: { $avg: "$score" },
          lastSolved: { $max: "$submittedAt" }
        }
      },
      { $sort: { solved: 1 } }
    ]);
    return {
      note: "Only problems solved while LeetBuddy was running. Topics come from analysing the accepted code.",
      topics: rows.map((r) => ({
        topic: r._id,
        solved: r.solved,
        avgAttempts: round(r.avgAttempts),
        avgMinutes: minutes(r.avgSeconds),
        hintRatePercent: round((r.withHints / r.solved) * 100, 0),
        avgScore: round(r.avgScore, 0),
        lastSolved: r.lastSolved ? ymd(r.lastSolved) : null
      }))
    };
  }
};

const getHeatmap = {
  declaration: {
    name: "get_heatmap",
    description:
      "Daily activity for the last N days (same data as GET /api/submissions/user/:username/heatmap): problems solved per active day, active days, current and longest streak, and solves per weekday.",
    parameters: {
      type: "OBJECT",
      properties: { days: { type: "INTEGER", description: "How many days back, 7 to 365. Default 30." } }
    }
  },
  async run(username, args, { now = new Date() } = {}) {
    const days = intArg(args.days, { min: 7, max: 365, fallback: 30 });
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) + DAY);
    const start = new Date(end.getTime() - days * DAY);
    const buckets = await heatmapBuckets(username, start, end);
    const byDate = new Map(buckets.map((b) => [b.date, b.count]));

    const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const perWeekday = Object.fromEntries(weekdays.map((d) => [d, 0]));
    let longest = 0;
    let run = 0;
    for (let t = start.getTime(); t < end.getTime(); t += DAY) {
      const date = ymd(t);
      const count = byDate.get(date) || 0;
      perWeekday[weekdays[new Date(t).getUTCDay()]] += count;
      run = count > 0 ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    // Current streak counts back from today (or yesterday, if nothing solved yet today).
    let current = 0;
    let t = end.getTime() - DAY;
    if (!byDate.get(ymd(t))) t -= DAY;
    while (t >= start.getTime() && byDate.get(ymd(t))) {
      current++;
      t -= DAY;
    }

    const total = buckets.reduce((s, b) => s + b.count, 0);
    return {
      from: ymd(start),
      to: ymd(end.getTime() - DAY),
      days,
      problemsSolved: total,
      activeDays: buckets.length,
      currentStreakDays: current,
      longestStreakDays: longest,
      solvesPerWeekday: perWeekday,
      activeDayCounts: buckets.slice(-60)
    };
  }
};

const getSessions = {
  declaration: {
    name: "get_sessions",
    description:
      "Practice sessions (timed sets of questions; same data as GET /api/sessions/user/:username and /stats): overall totals and the most recent sessions with how many questions were finished.",
    parameters: {
      type: "OBJECT",
      properties: { limit: { type: "INTEGER", description: "Recent sessions to include, 1 to 10. Default 5." } }
    }
  },
  async run(username, args) {
    const limit = intArg(args.limit, { min: 1, max: 10, fallback: 5 });
    const [stats, recent] = await Promise.all([
      sessionStats(username),
      Session.find({ username }).sort({ createdAt: -1 }).limit(limit).lean()
    ]);
    const ms = (v) => round((v || 0) / 60000); // sessions store milliseconds
    return {
      totalSessions: stats.totalSessions,
      completedSessions: stats.completedSessions,
      questionsAttempted: stats.totalQuestionsAttempted,
      questionsCompleted: stats.totalQuestionsCompleted,
      totalMinutes: ms(stats.totalTimeSpent),
      avgMinutesPerSession: ms(stats.avgTimePerSession),
      recent: recent.map((s) => ({
        name: s.name,
        date: ymd(s.createdAt),
        questions: s.questions.length,
        completed: s.completedQuestions,
        difficulties: s.questions.reduce((acc, q) => ({ ...acc, [q.difficulty]: (acc[q.difficulty] || 0) + 1 }), {}),
        minutes: ms(s.totalTimeSpent)
      }))
    };
  }
};

const getRecentSubmissions = {
  declaration: {
    name: "get_recent_submissions",
    description: "The most recent solved problems, newest first: title, date, topics, attempts, minutes, hints used, score and time complexity. Optionally only one topic.",
    parameters: {
      type: "OBJECT",
      properties: {
        limit: { type: "INTEGER", description: "1 to 20. Default 10." },
        topic: { type: "STRING", description: 'Optional topic name, e.g. "Dynamic Programming"' }
      }
    }
  },
  async run(username, args) {
    const limit = intArg(args.limit, { min: 1, max: 20, fallback: 10 });
    const filter = { username };
    if (typeof args.topic === "string" && args.topic.trim()) filter.topics = args.topic.trim().slice(0, 60);
    const subs = await Submission.find(filter).sort({ submittedAt: -1 }).limit(limit).lean();
    return {
      submissions: subs.map((s) => ({
        title: s.questionName,
        date: ymd(s.submittedAt),
        topics: s.topics || [],
        attempts: s.attempts,
        minutes: minutes(s.timeSpent),
        hintsUsed: (s.hintsUsed || []).length,
        score: s.score ?? null,
        timeComplexity: s.timeComplexity && s.timeComplexity !== "Unknown" ? s.timeComplexity : null
      }))
    };
  }
};

const getLeetCodeProfile = {
  declaration: {
    name: "get_leetcode_profile",
    description:
      "The user's public LeetCode profile, including problems solved outside LeetBuddy: solved by difficulty, acceptance rate, and solved count per LeetCode tag.",
    parameters: { type: "OBJECT", properties: {} }
  },
  async run(username) {
    const s = await getComprehensiveUserStats(username);
    const tags = ["fundamental", "intermediate", "advanced"].flatMap((level) =>
      (s.topicStats?.[level] || []).map((t) => ({ tag: t.tagName, level, solved: t.problemsSolved }))
    );
    return {
      solved: s.solved,
      acceptanceRatePercent: Number(s.acceptanceRate?.overall) || 0,
      ranking: s.profile?.ranking ?? null,
      tags: tags.sort((a, b) => b.solved - a.solved)
    };
  }
};

const getGoals = {
  declaration: {
    name: "get_goals",
    description: "The user's own goals and settings: problems per day goal, focus topics, current streak, and timezone. Use before planning.",
    parameters: { type: "OBJECT", properties: {} }
  },
  async run(username) {
    const u = await User.findOne({ username }).lean();
    if (!u) return { found: false };
    return {
      found: true,
      dailyQuestionsGoal: u.preferences?.goals?.dailyQuestions ?? 1,
      focusTopics: u.preferences?.goals?.focusTopics || [],
      streakDays: u.streak?.current ?? 0,
      timezone: u.preferences?.practiceReminders?.timezone || u.timezone || "UTC"
    };
  }
};

const getMistakes = {
  declaration: {
    name: "get_mistake_profile",
    description:
      "Why the user's submissions fail: each failed submit is classified (off-by-one, edge case, overflow, too slow...) with the kind of input that broke it. Returns counts and percentages per category and trigger, the topics where failures happen, trends, and the 5 latest mistakes. Use for weaknesses and for what to watch out for.",
    parameters: {
      type: "OBJECT",
      properties: { days: { type: "INTEGER", description: "How many days back, 7-365. Default 90." } }
    }
  },
  async run(username, args) {
    const days = intArg(args.days, { min: 7, max: 365, fallback: 90 });
    const p = await mistakeStore.getProfile(username, { days });
    return {
      days: p.days,
      failedSubmits: p.total,
      enoughData: p.ready,
      headline: p.headline || null,
      categories: p.categories.map(({ label, count, share, trend }) => ({ label, count, percent: share, ...(trend ? { trend } : {}) })),
      triggers: p.triggers.map(({ label, count, share }) => ({ label, count, percent: share })),
      topics: p.topics,
      recent: p.recent.map(({ title, categoryLabel, triggerLabel, reason, failedAt }) => ({
        problem: title, mistake: categoryLabel, trigger: triggerLabel || undefined, reason: reason || undefined,
        date: new Date(failedAt).toISOString().slice(0, 10)
      }))
    };
  }
};

const TOOLS = [getStats, getTopicBreakdown, getHeatmap, getSessions, getRecentSubmissions, getLeetCodeProfile, getGoals, getMistakes];
const BY_NAME = new Map(TOOLS.map((t) => [t.declaration.name, t]));

// Runs one tool call from the model. Never throws: errors go back to the model as data.
async function runTool(username, name, args, context = {}) {
  const tool = BY_NAME.get(name);
  if (!tool) return { ok: false, result: { error: `Unknown tool "${name}"` } };
  try {
    const result = await tool.run(username, args && typeof args === "object" ? args : {}, context);
    const json = JSON.stringify(result);
    if (json.length > MAX_RESULT_CHARS) {
      return { ok: true, result: { truncated: true, partial: json.slice(0, MAX_RESULT_CHARS) } };
    }
    return { ok: true, result };
  } catch (err) {
    if (err instanceof ToolArgError) return { ok: false, result: { error: err.message } };
    console.warn(`Coach tool ${name} failed: ${err.message}`);
    return { ok: false, result: { error: "This data is unavailable right now." } };
  }
}

module.exports = { TOOLS, runTool, declarations: () => TOOLS.map((t) => t.declaration) };
