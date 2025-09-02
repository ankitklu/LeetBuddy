import { useState, useEffect } from "react"
import axios from "axios"

function IndexSidePanel() {
  const [notes, setNotes] = useState<any[]>([])
  const [title, setTitle] = useState("")
  const [content, setContent] = useState("")

  // Fetch notes from backend
  const fetchNotes = async () => {
    try {
      const res = await axios.get("http://localhost:4000/api/notes")
      setNotes(res.data)
    } catch (err) {
      console.error("Error fetching notes:", err)
    }
  }

  // Add a new note
  const addNote = async () => {
    try {
      const res = await axios.post("http://localhost:4000/api/notes", {
        title,
        content
      })
      setNotes([...notes, res.data])
      setTitle("")
      setContent("")
    } catch (err) {
      console.error("Error adding note:", err)
    }
  }

  useEffect(() => {
    fetchNotes()
  }, [])

  return (
    <div style={{ padding: "16px", width: "300px" }}>
      <h2>📒 Notes (Mongo + Express)</h2>

      <div>
        <input
          placeholder="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          style={{ width: "100%", marginBottom: "8px" }}
        />
        <textarea
          placeholder="Content"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          style={{ width: "100%", marginBottom: "8px" }}
        />
        <button onClick={addNote}>Add Note</button>
      </div>

      <ul>
        {notes.map((note, i) => (
          <li key={i}>
            <strong>{note.title}</strong>: {note.content}
          </li>
        ))}
      </ul>
    </div>
  )
}


export default IndexSidePanel