require("dotenv").config()
const express = require("express")
const mongoose = require("mongoose")
const cors = require("cors")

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

// Dummy Schema
const NoteSchema = new mongoose.Schema({
    title: String,
    content: String
  })
  const Note = mongoose.model("Note", NoteSchema)
  
  // Routes
  app.get("/api/notes", async (req, res) => {
    const notes = await Note.find()
    res.json(notes)
  })
  
  app.post("/api/notes", async (req, res) => {
    const { title, content } = req.body
    const newNote = new Note({ title, content })
    await newNote.save()
    res.json(newNote)
  })

const PORT = process.env.PORT || 4000
app.listen(PORT, () => {
  console.log(`🚀 Server listening on port ${PORT}`)
})