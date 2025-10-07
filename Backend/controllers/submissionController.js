const Submission = require("../models/Submission");

const createSubmission = async (req, res) => {
  try {
    const { 
      username, 
      questionName, 
      attempts, 
      timeSpent, 
      topics, 
      timeComplexity, 
      spaceComplexity, 
      code 
    } = req.body;

    if (!username || !questionName || !code) {
      return res.status(400).json({ 
        error: "Username, question name, and code are required" 
      });
    }

    const submittedAt = new Date();
    const submission = new Submission({
      username,
      questionName,
      attempts: attempts || 1,
      timeSpent: timeSpent || 0,
      topics: topics || [],
      timeComplexity,
      spaceComplexity,
      code,
      submittedAt,
      month: `${submittedAt.getFullYear()}-${String(submittedAt.getMonth() + 1).padStart(2, '0')}`,
      year: submittedAt.getFullYear()
    });

    await submission.save();
    console.log("Submission created:", submission);
    res.status(201).json(submission);
  } catch (error) {
    console.error("Error creating submission:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

const getUserSubmissions = async (req, res) => {
  try {
    const { username } = req.params;
    const { month } = req.query; // Optional filter by month (YYYY-MM)

    const filter = { username };
    if (month) {
      filter.month = month;
    }

    const submissions = await Submission.find(filter)
      .sort({ submittedAt: -1 })
      .lean();
    
    res.json(submissions);
  } catch (error) {
    console.error("Error fetching submissions:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

const getSubmissionStats = async (req, res) => {
  try {
    const { username } = req.params;
    const { month } = req.query;

    const matchFilter = { username };
    if (month) {
      matchFilter.month = month;
    }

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

    // Flatten topics and count
    const topicCounts = {};
    if (stats[0]?.allTopics) {
      stats[0].allTopics.flat().forEach(topic => {
        topicCounts[topic] = (topicCounts[topic] || 0) + 1;
      });
    }

    res.json({
      ...stats[0],
      topicCounts
    });
  } catch (error) {
    console.error("Error fetching stats:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

const getAvailableMonths = async (req, res) => {
  try {
    const { username } = req.params;
    
    const months = await Submission.distinct("month", { username });
    res.json(months.sort().reverse());
  } catch (error) {
    console.error("Error fetching months:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

module.exports = {
  createSubmission,
  getUserSubmissions,
  getSubmissionStats,
  getAvailableMonths
};