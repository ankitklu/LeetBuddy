const mongoose = require("mongoose");

const submissionSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, index: true },
    questionName: { type: String, required: true },
    attempts: { type: Number, required: true },
    timeSpent: { type: Number, required: true }, // in seconds
    topics: [{ type: String }], // Array of algorithm topics
    timeComplexity: { type: String },
    spaceComplexity: { type: String },
    complexityReason: { type: String }, // one-line justification from the complexity check
    complexityCheck: {
      status: { type: String, enum: ["consistent", "claim_too_slow", "slower_than_claim", "unchecked"] },
      message: { type: String }
    },
    runtimeMs: { type: Number }, // LeetCode's reported runtime for the accepted submission
    runtimePercentile: { type: Number },
    code: { type: String, required: true },
    problemSlug: { type: String },
    hintsUsed: { type: [Number], default: [] }, // hint levels revealed before solving
    score: { type: Number }, // 100 minus hint costs; set by the server from HintUsage
    submittedAt: { type: Date, default: Date.now },
    month: { type: String }, // Format: "YYYY-MM" for easy filtering
    year: { type: Number }
  },
  { timestamps: true }
);

submissionSchema.index({ username: 1, submittedAt: -1 });
submissionSchema.index({ username: 1, month: 1 });

module.exports = mongoose.model("Submission", submissionSchema);