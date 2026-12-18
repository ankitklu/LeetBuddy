const mongoose = require("mongoose");

// One per LeetCode problem, shared by all users: its text and embedding never depend on who asks.
const problemInfoSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    difficulty: { type: String },
    tags: [{ type: String }],
    text: { type: String },
    embedding: { type: [Number], select: false },
    embeddingModel: { type: String }
  },
  { timestamps: true }
);

module.exports = mongoose.model("ProblemInfo", problemInfoSchema);
