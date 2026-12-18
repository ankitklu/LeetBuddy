// The queries behind /api/submissions/.../stats, /heatmap and /api/sessions/.../stats.
// The HTTP endpoints and the AI coach's tools both call these, so they always agree.
const Submission = require("../models/Submission");
const Session = require("../models/Session");

async function submissionStats(username, { month } = {}) {
  const matchFilter = { username };
  if (month) matchFilter.month = month;

  const stats = await Submission.aggregate([
    { $match: matchFilter },
    {
      $group: {
        _id: null,
        totalSubmissions: { $sum: 1 },
        totalTime: { $sum: "$timeSpent" },
        avgTime: { $avg: "$timeSpent" },
        avgAttempts: { $avg: "$attempts" },
        allTopics: { $push: "$topics" }
      }
    }
  ]);

  const topicCounts = {};
  if (stats[0]?.allTopics) {
    stats[0].allTopics.flat().forEach((topic) => {
      topicCounts[topic] = (topicCounts[topic] || 0) + 1;
    });
  }
  return { ...stats[0], topicCounts };
}

// Accepted submissions per day in [rangeStart, rangeEnd): [{ date: "YYYY-MM-DD", count }]
async function heatmapBuckets(username, rangeStart, rangeEnd) {
  const buckets = await Submission.aggregate([
    { $match: { username, submittedAt: { $gte: rangeStart, $lt: rangeEnd } } },
    { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$submittedAt" } }, count: { $sum: 1 } } },
    { $sort: { _id: 1 } }
  ]);
  return buckets.map((bucket) => ({ date: bucket._id, count: bucket.count }));
}

async function sessionStats(username) {
  const stats = await Session.aggregate([
    { $match: { username } },
    {
      $group: {
        _id: null,
        totalSessions: { $sum: 1 },
        completedSessions: {
          $sum: { $cond: [{ $eq: ["$completedQuestions", { $size: "$questions" }] }, 1, 0] }
        },
        totalQuestionsAttempted: { $sum: { $size: "$questions" } },
        totalQuestionsCompleted: { $sum: "$completedQuestions" },
        totalTimeSpent: { $sum: "$totalTimeSpent" },
        avgTimePerSession: { $avg: "$totalTimeSpent" }
      }
    }
  ]);
  return (
    stats[0] || {
      totalSessions: 0,
      completedSessions: 0,
      totalQuestionsAttempted: 0,
      totalQuestionsCompleted: 0,
      totalTimeSpent: 0,
      avgTimePerSession: 0
    }
  );
}

module.exports = { submissionStats, heatmapBuckets, sessionStats };
