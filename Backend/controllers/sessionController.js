const Session = require("../models/Session")

// Step 1: check if session exists
exports.checkSession = async (req, res) => {
  const { email, sessionName } = req.body
  if (!email || !sessionName) {
    return res.status(400).json({ ok: false, message: "Email & Session Name required" })
  }

  try {
    const existing = await Session.findOne({ email, sessionName })
    if (existing) {
      return res.json({ ok: false, message: "Session with this name already exists" })
    }
    return res.json({ ok: true, message: "Session name available" })
  } catch (err) {
    console.error(err)
    return res.status(500).json({ ok: false, message: "Server error" })
  }
}

// Step 2: create session with questions
exports.createSession = async (req, res) => {
  const { email, password, sessionName, questions } = req.body
  if (!email || !password || !sessionName || !questions || questions.length === 0) {
    return res.status(400).json({ ok: false, message: "Missing required fields" })
  }

  try {
    const session = new Session({ email, password, sessionName, questions })
    await session.save()
    return res.json({ ok: true, message: "Session created successfully" })
  } catch (err) {
    console.error(err)
    if (err.code === 11000) {
      return res.json({ ok: false, message: "Session with this name already exists" })
    }
    return res.status(500).json({ ok: false, message: "Server error" })
  }
}

// Step 3: retrieve all sessions for a user
exports.useSession = async (req, res) => {
  const { email, password } = req.body
  if (!email || !password) {
    return res.status(400).json({ ok: false, message: "Email & password required" })
  }

  try {
    const sessions = await Session.find({ email, password })
    if (sessions.length === 0) {
      return res.json({ ok: false, message: "No sessions found for this user" })
    }
    return res.json({ ok: true, sessions })
  } catch (err) {
    console.error(err)
    return res.status(500).json({ ok: false, message: "Server error" })
  }
}

exports.updateSesssion = async (req, res) => {
    const { email, sessionName, questions } = req.body
    if (!email || !sessionName || !questions) {
      return res.status(400).json({ ok: false, message: "Missing fields" })
    }
  
    try {
      const updated = await Session.findOneAndUpdate(
        { email, sessionName },
        { $set: { questions } },
        { new: true }
      )
      res.json({ ok: true, session: updated })
    } catch (err) {
      res.status(500).json({ ok: false, message: err.message })
    }
  }
  
