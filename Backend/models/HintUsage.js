const mongoose = require("mongoose");

const revealedHintSchema = new mongoose.Schema(
  {
    level: { type: Number, required: true, min: 1, max: 3 },
    title: { type: String, required: true },
    body: { type: String, required: true },
    pseudocode: { type: [String], default: undefined },
    revealedAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

// One record per user per LeetCode problem: which hint levels were revealed.
const hintUsageSchema = new mongoose.Schema(
  {
    username: { type: String, required: true },
    problemSlug: { type: String, required: true },
    problemTitle: { type: String },
    revealed: { type: [revealedHintSchema], default: [] },
    score: { type: Number, default: 100 }
  },
  { timestamps: true }
);

hintUsageSchema.index({ username: 1, problemSlug: 1 }, { unique: true });

module.exports = mongoose.model("HintUsage", hintUsageSchema);
