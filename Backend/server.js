require("dotenv").config()
const express = require("express")
const mongoose = require("mongoose")
const cors = require("cors")
const sessionRoutes = require("./routes/sessionRoutes")
const userRoutes = require("./routes/userRoutes.js")
const submissionRoutes = require("./routes/submissionRoutes");
const onboardingRoutes = require("./routes/onboardingRoutes");
const leetcodeRoutes = require("./routes/leetcodeRoutes");
const { initializeReminderScheduler } = require("./services/reminderScheduler");
const { scheduleMonthlyDigest } = require("./services/monthlyDigestScheduler");


const app = express()
app.use(cors())
app.use(express.json())

const MONGO_URI = process.env.MONGO_URI
if (!MONGO_URI) {
  console.error("MONGO_URI not found in environment variables")
  process.exit(1)
}

mongoose.connect(MONGO_URI)
.then(() => console.log("......MongoDB connected........."))
.catch((err) => console.error("MongoDB connection error:", err))

app.use("/api/sessions", sessionRoutes)
app.use("/api/users", userRoutes)  
app.use("/api/submissions", submissionRoutes);
app.use("/api/onboarding", onboardingRoutes);
app.use("/api/leetcode", leetcodeRoutes);

if (process.env.ENABLE_SCHEDULERS !== "false") {
  try {
    initializeReminderScheduler();
    scheduleMonthlyDigest();
  } catch (schedulerError) {
    console.error("Failed to initialize schedulers:", schedulerError);
  }
}

const GEMINI_URL =
  process.env.GEMINI_URL ||
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent"
  const API_KEY = process.env.GEMINI_API_KEY
if (!API_KEY) {
  console.warn("GEMINI_API_KEY not set: AI endpoints will return errors until it is configured")
}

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

// AI Assistant endpoint - acts as assistant, never generates code
const ASSISTANT_PROMPT = `You are an AI coding assistant for LeetCode problems. Your role is to HELP and GUIDE users, but NEVER generate complete code solutions.

⚠️ IMPORTANT RULES:
- DO NOT write complete code solutions
- DO NOT provide full implementations
- DO provide hints, explanations, and guidance
- DO help debug errors and explain concepts
- DO suggest approaches and algorithms
- DO explain time/space complexity
- DO help users understand their mistakes
- DO provide code snippets only for illustration, not complete solutions

Your goal is to TEACH and GUIDE, not SOLVE. Help users learn by understanding, not by copying code.`;

app.post("/api/ai-assistant", async (req, res) => {
  const { message, code, description } = req.body;

  if (!message) {
    return res.status(400).json({ error: "Message is required" });
  }

  const contextInfo = [];
  if (description) {
    contextInfo.push(`Problem Description:\n${description}`);
  }
  if (code) {
    contextInfo.push(`User's Current Code:\n${code}`);
  }

  const fullPrompt = `${ASSISTANT_PROMPT}

${contextInfo.length > 0 ? contextInfo.join('\n\n') + '\n\n' : ''}User Question/Request:
${message}

Remember: Guide and teach, but DO NOT provide complete code solutions.`;

  try {
    const geminiRes = await fetch(`${GEMINI_URL}?key=${API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: fullPrompt }] }]
      })
    });

    const json = await geminiRes.json();
    let assistantResponse =
      json?.candidates?.[0]?.content?.parts?.[0]?.text ||
      "⚠️ No response from AI";

    // Clean up response but keep explanations
    assistantResponse = assistantResponse.trim();

    res.json({ answer: assistantResponse });
  } catch (err) {
    console.error("AI Assistant error:", err);
    res.status(500).json({ error: "AI request failed" });
  }
});

// Gemini prompt for algorithm classification
const ALGORITHM_CLASSIFICATION_PROMPT = `You are an algorithm classification expert. Analyze the provided code and determine which algorithm topics from the list below are used.

AVAILABLE TOPICS:
Array, String, Hash Table, Dynamic Programming, Math, Sorting, Greedy, Depth-First Search, Binary Search, Database, Matrix, Bit Manipulation, Tree, Breadth-First Search, Two Pointers, Prefix Sum, Heap (Priority Queue), Simulation, Binary Tree, Graph, Counting, Stack, Sliding Window, Design, Enumeration, Backtracking, Union Find, Number Theory, Linked List, Ordered Set, Monotonic Stack, Segment Tree, Trie, Combinatorics, Bitmask, Divide and Conquer, Queue, Recursion, Geometry, Binary Indexed Tree, Memoization, Hash Function, Binary Search Tree, Shortest Path, String Matching, Topological Sort, Rolling Hash, Game Theory, Interactive, Data Stream, Monotonic Queue, Brainteaser, Doubly-Linked List, Randomized, Merge Sort, Counting Sort, Iterator, Concurrency, Probability and Statistics, Quickselect, Suffix Array, Line Sweep, Minimum Spanning Tree, Bucket Sort, Shell, Reservoir Sampling, Strongly Connected Component, Eulerian Circuit, Radix Sort, Rejection Sampling, Biconnected Component

RULES:
1. Return ONLY the topic names as a comma-separated list
2. Include ALL relevant topics (a solution can use multiple algorithms)
3. Be precise - only include topics that are clearly used in the code
4. Do NOT include explanations, just the topic names
5. Example output: "Array, Two Pointers, Binary Search"

CODE TO ANALYZE:
`;

const COMPLEXITY_PROMPT = `You are an algorithm analysis assistant. Given a code snippet, respond ONLY with a valid JSON object describing its time and space complexity in Big-O notation.

Rules:
1. Reply strictly as: {"timeComplexity":"O(...)", "spaceComplexity":"O(...)"}
2. If uncertain, provide your best reasonable estimate.
3. Do not add any commentary or formatting outside the JSON.`;

app.post("/api/analyze-algorithm", async (req, res) => {
  const { code } = req.body;

  if (!code) {
    return res.status(400).json({ error: "Code is required" });
  }

  try {
    const response = await fetch(`${GEMINI_URL}?key=${API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ 
          role: "user", 
          parts: [{ text: `${ALGORITHM_CLASSIFICATION_PROMPT}\n${code}` }] 
        }]
      })
    });

    const json = await response.json();
    let topics = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    
    // Clean and parse topics
    topics = topics.trim().split(",").map(t => t.trim()).filter(t => t);
    
    res.json({ topics });
  } catch (err) {
    console.error("Algorithm analysis error:", err);
    res.status(500).json({ error: "Failed to analyze algorithm" });
  }
});

app.post("/api/analyze-complexity", async (req, res) => {
  const { code } = req.body;

  if (!code) {
    return res.status(400).json({ error: "Code is required" });
  }

  try {
    const response = await fetch(`${GEMINI_URL}?key=${API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: `${COMPLEXITY_PROMPT}\n${code}` }]
          }
        ]
      })
    });

    const json = await response.json();
    let content = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    content = content.replace(/```json|```/gi, "").trim();

    const fallback = {
      timeComplexity: "Unknown",
      spaceComplexity: "Unknown"
    };

    let parsed = null;
    try {
      parsed = JSON.parse(content);
    } catch (err) {
      // try to extract lines like "Time Complexity: O(...)" or JSON-ish values
      const timeMatch = content.match(/time\s*complexity[:\-]?\s*(O[^,\n]+)/i);
      const spaceMatch = content.match(/space\s*complexity[:\-]?\s*(O[^,\n]+)/i);
      parsed = {
        timeComplexity: timeMatch ? timeMatch[1].trim() : fallback.timeComplexity,
        spaceComplexity: spaceMatch ? spaceMatch[1].trim() : fallback.spaceComplexity
      };
    }

    res.json({
      timeComplexity: parsed?.timeComplexity || fallback.timeComplexity,
      spaceComplexity: parsed?.spaceComplexity || fallback.spaceComplexity
    });
  } catch (err) {
    console.error("Complexity analysis error:", err);
    res.status(500).json({ error: "Failed to analyze complexity" });
  }
});

const PORT = process.env.PORT || 4000
app.listen(PORT, () => {
  console.log(`🚀 Server listening on port ${PORT}`)
})