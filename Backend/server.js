require("dotenv").config()
const express = require("express")
const mongoose = require("mongoose")
const cors = require("cors")
const sessionRoutes = require("./routes/sessionRoutes")
const userRoutes = require("./routes/userRoutes.js")

const app = express()
app.use(cors())
app.use(express.json())

const MONGO_URI = process.env.MONGO_URI
if (!MONGO_URI) {
  console.error("❌ MONGO_URI not found in environment variables")
  process.exit(1)
}

mongoose.connect(MONGO_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true
})
.then(() => console.log("✅ MongoDB connected"))
.catch((err) => console.error("❌ MongoDB connection error:", err))

app.use("/api/sessions", sessionRoutes)
app.use("/api/users", userRoutes)  

const GEMINI_URL =
  process.env.GEMINI_URL ||
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent"
  const API_KEY = process.env.GEMINI_API_KEY

  // ---- Predefined Prompt ----
 const DPROMPT = `
You are an AI coding assistant for LeetCode problems.

Given the problem description and the user's attempt, generate only the corrected and optimized solution in the same programming language.

⚠️ Rules:
- Output only the code.
- Do NOT include any explanations, comments, markdown, or triple backticks.
- The response must be valid, runnable code only.
`


  // ---- Routes ----
  app.post("/api/ask-ai", async (req, res) => {
    const { description, code } = req.body

    if (!description || !code) {
      return res.status(400).json({ error: "Missing description or code" })
    }

    const fullPrompt = `${DPROMPT}

  📖 Problem:
  ${description}

  💻 User Code:
  ${code}`

    try {
  const geminiRes = await fetch(`${GEMINI_URL}?key=${API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: fullPrompt }] }]
    })
  })

  const json = await geminiRes.json()
  console.log("Gemini raw response:", JSON.stringify(json, null, 2))

  let aiAnswer =
    json?.candidates?.[0]?.content?.parts?.[0]?.text ||
    "⚠️ No response from Gemini"

  // 🧹 remove triple backticks and language hints
  aiAnswer = aiAnswer.replace(/```[a-z]*\n?/gi, "").replace(/```/g, "").trim()

  res.json({ answer: aiAnswer })
} catch (err) {
  console.error("Gemini API error:", err)
  res.status(500).json({ error: "AI request failed" })
}

  })


const PORT = process.env.PORT || 4000
app.listen(PORT, () => {
  console.log(`🚀 Server listening on port ${PORT}`)
})