const mongoose = require("mongoose");

// One classified failed submit. The same code submitted twice for the same problem is one mistake.
const mistakeSchema = new mongoose.Schema(
  {
    username: { type: String, required: true },
    problemSlug: { type: String, default: "" },
    problemTitle: { type: String },
    codeHash: { type: String, required: true },
    verdict: { type: String, required: true },
    lang: { type: String },
    category: { type: String, required: true },
    trigger: { type: String, default: "none" },
    triggerChecked: { type: Boolean, default: false }, // the failing input was checked for the trigger
    reason: { type: String },
    classifiedBy: { type: String, enum: ["auto", "explain", "fallback"], required: true },
    tags: [{ type: String }], // LeetCode topic tags of the problem
    failedAt: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

mistakeSchema.index({ username: 1, problemSlug: 1, codeHash: 1 }, { unique: true });
mistakeSchema.index({ username: 1, failedAt: -1 });

module.exports = mongoose.model("Mistake", mistakeSchema);
