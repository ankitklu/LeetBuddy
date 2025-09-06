const mongoose = require("mongoose")

const QuestionSchema = new mongoose.Schema({
  name: { type: String, required: true },
  link: { type: String, required: true }
})

const SessionSchema = new mongoose.Schema({
  email: { type: String, required: true },
  password: { type: String, required: true },
  sessionName: { type: String, required: true },
  questions: { type: [QuestionSchema], default: [] },
  createdAt: { type: Date, default: Date.now }
})

// Ensure unique combination of email + sessionName
SessionSchema.index({ email: 1, sessionName: 1 }, { unique: true })

module.exports = mongoose.model("Session", SessionSchema)
