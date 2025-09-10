require("dotenv").config()
const express = require("express")
const mongoose = require("mongoose")
const cors = require("cors")
const sessionRoutes = require("./routes/sessionRoutes")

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

const GEMINI_URL =
  process.env.GEMINI_URL ||
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent"
  const API_KEY = process.env.GEMINI_API_KEY

  // ---- Predefined Prompt ----
  const DPROMPT = `
  You are an AI coding assistant for LeetCode problems.
  Given the problem description and user’s attempt, analyze it and generate a correct,
  optimized solution in the same language. Just generte the code nothing else. Strictly, do not include any triple backticks.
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
      console.log("Gemini response:", JSON.stringify(json, null, 2))

      const answer =
        json?.candidates?.[0]?.content?.parts?.[0]?.text ||
        "⚠️ No response from Gemini"

      res.json({ answer })
    } catch (err) {
      console.error("Gemini API error:", err)
      res.status(500).json({ error: "AI request failed" })
    }
  })


const PORT = process.env.PORT || 4000
app.listen(PORT, () => {
  console.log(`🚀 Server listening on port ${PORT}`)
})