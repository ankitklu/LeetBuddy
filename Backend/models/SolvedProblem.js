const mongoose = require("mongoose");

// One per (user, problem) they solved: the problem's embedding plus how THEY solved it.
// The "solved_vector_index" Atlas Vector Search index covers embedding, filtered by username.
const solvedProblemSchema = new mongoose.Schema(
  {
    username: { type: String, required: true },
    slug: { type: String, required: true },
    title: { type: String, required: true },
    difficulty: { type: String },
    tags: [{ type: String }], // LeetCode's topic tags
    approach: [{ type: String }], // topics detected in the user's accepted code
    timeComplexity: { type: String },
    submissionId: { type: mongoose.Schema.Types.ObjectId, ref: "Submission" },
    solvedAt: { type: Date },
    embedding: { type: [Number], select: false },
    embeddingModel: { type: String }
  },
  { timestamps: true }
);

solvedProblemSchema.index({ username: 1, slug: 1 }, { unique: true });

module.exports = mongoose.model("SolvedProblem", solvedProblemSchema);
