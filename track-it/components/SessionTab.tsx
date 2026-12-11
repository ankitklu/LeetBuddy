import { useState } from "react"
import { API_BASE_URL } from "~lib/api"

type Question = { name: string; link: string }
type Session = { sessionName: string; questions: Question[] }

export default function SessionTab() {
  const [tab, setTab] = useState<"create" | "use">("create")
  const [step, setStep] = useState<1 | 2>(1)

  // Common
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")

  // Create Session
  const [sessionName, setSessionName] = useState("")
  const [questions, setQuestions] = useState<Question[]>([])

  // Use Session
  const [userSessions, setUserSessions] = useState<Session[]>([])
  const [selectedSession, setSelectedSession] = useState<Session | null>(null)

  const [currentIndex, setCurrentIndex] = useState(0)
  const [hasStarted, setHasStarted] = useState(false)

  const [isEditing, setIsEditing] = useState(false)
  const [editQuestions, setEditQuestions] = useState<{ name: string; link: string }[]>([])


  // ---------- CREATE SESSION ----------
  const handleCheckSession = async () => {
    setError("")
    if (!email || !password || !sessionName) return setError("All fields are required")
    try {
      const res = await fetch(`${API_BASE_URL}/api/sessions/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, sessionName })
      })
      const data = await res.json()
      if (!data.ok) return setError(data.message)
      setStep(2) // proceed to add questions
    } catch (err) {
      console.error(err)
      setError("Server error")
    }
  }

  const handleSaveSession = async () => {
    setError("")
    if (questions.length === 0) return setError("Add at least one question")

    try {
      const res = await fetch(`${API_BASE_URL}/api/sessions/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, sessionName, questions })
      })
      const data = await res.json()
      if (!data.ok) return setError(data.message)
      alert("Session created successfully!")
      setStep(1)
      setEmail("")
      setPassword("")
      setSessionName("")
      setQuestions([])
    } catch (err) {
      console.error(err)
      setError("Server error")
    }
  }

  const addQuestion = () => setQuestions([...questions, { name: "", link: "" }])
  const updateQuestion = (index: number, field: keyof Question, value: string) => {
    const updated = [...questions]
    updated[index][field] = value
    setQuestions(updated)
  }

  // ---------- USE SESSION ----------
  const handleLoadSessions = async () => {
    setError("")
    if (!email || !password) return setError("Email & password required")
    try {
      const res = await fetch(`${API_BASE_URL}/api/sessions/use`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      })
      const data = await res.json()
      if (!data.ok) return setError(data.message)
      setUserSessions(data.sessions)
      setSelectedSession(null)
    } catch (err) {
      console.error(err)
      setError("Server error")
    }
  }

  return (
    <div className="p-4 w-full bg-gray-900 text-white flex flex-col gap-3">
      <div className="flex gap-2">
        <button className={`p-2 rounded ${tab === "create" ? "bg-green-600" : "bg-gray-700"}`} onClick={() => { setTab("create"); setStep(1) }}>Create Session</button>
        <button className={`p-2 rounded ${tab === "use" ? "bg-yellow-600" : "bg-gray-700"}`} onClick={() => setTab("use")}>Use Session</button>
      </div>

      {error && <p className="text-red-500">{error}</p>}

      {/* ---------- CREATE SESSION UI ---------- */}
      {tab === "create" && (
        <>
          {step === 1 && (
            <>
              <h2 className="text-lg font-bold">Create Session (Step 1)</h2>
              <input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} className="p-2 rounded bg-gray-800 w-full"/>
              <input type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} className="p-2 rounded bg-gray-800 w-full"/>
              <input type="text" placeholder="Session Name" value={sessionName} onChange={e => setSessionName(e.target.value)} className="p-2 rounded bg-gray-800 w-full"/>
              <button className="bg-green-600 p-2 rounded mt-2" onClick={handleCheckSession}>Next: Start Creating Your Session</button>
            </>
          )}

          {step === 2 && (
            <>
              <h2 className="text-lg font-bold">Create Session (Step 2)</h2>
              {questions.map((q, idx) => (
                <div key={idx} className="flex gap-2 mb-1">
                  <input type="text" placeholder="Question Name" value={q.name} onChange={e => updateQuestion(idx, "name", e.target.value)} className="p-2 rounded bg-gray-800 flex-1"/>
                  <input type="url" placeholder="LeetCode Link" value={q.link} onChange={e => updateQuestion(idx, "link", e.target.value)} className="p-2 rounded bg-gray-800 flex-1"/>
                </div>
              ))}
              <button className="bg-yellow-500 p-2 rounded mt-1" onClick={addQuestion}>+ Add Question</button>
              <button className="bg-green-600 p-2 rounded mt-2" onClick={handleSaveSession}>Save Session</button>
              <button className="bg-gray-600 p-2 rounded mt-1" onClick={() => setStep(1)}>Cancel</button>
            </>
          )}
        </>
      )}

      {/* ---------- USE SESSION UI ---------- */}
      {/* ---------- USE SESSION UI ---------- */}
{tab === "use" && (
  <>
    <h2 className="text-lg font-bold">Use Session</h2>
    <input
      type="email"
      placeholder="Email"
      value={email}
      onChange={e => setEmail(e.target.value)}
      className="p-2 rounded bg-gray-800 w-full"
    />
    <input
      type="password"
      placeholder="Password"
      value={password}
      onChange={e => setPassword(e.target.value)}
      className="p-2 rounded bg-gray-800 w-full"
    />
    <button
      className="bg-yellow-600 p-2 rounded mt-2"
      onClick={handleLoadSessions}
    >
      Load Sessions
    </button>

    {/* If sessions are loaded */}
    {userSessions.length > 0 && (
      <div className="relative mt-4 bg-gray-800 p-3 rounded-lg">
        <div className="flex justify-between items-center mb-2">
          <h3 className="text-md font-bold">DSA Practice Sheet</h3>
          <button
            className="text-blue-400 text-sm"
            onClick={() => setSelectedSession(selectedSession ? null : userSessions[0])}
          >
            View all
          </button>
        </div>

        {/* Dropdown for sessions */}
        <select
          value={selectedSession?.sessionName || ""}
          onChange={(e) => {
            const s = userSessions.find(us => us.sessionName === e.target.value)
            setSelectedSession(s || null)
            setCurrentIndex(0) // reset to first question
            setHasStarted(false) // reset start state
          }}
          className="w-full bg-gray-700 p-2 rounded mb-2"
        >
          {userSessions.map((s, idx) => (
            <option key={idx} value={s.sessionName}>
              {s.sessionName}
            </option>
          ))}
        </select>

        {/* If session is selected but not started */}
        {selectedSession && !hasStarted && (
          <button
            className="bg-green-600 w-full p-2 rounded"
            onClick={() => {
              setHasStarted(true)
              setCurrentIndex(0)
              // open first question immediately
              window.open(selectedSession.questions[0].link, "_blank")
            }}
          >
            Start Practising
          </button>
        )}

        {/* If practising has started */}
        {selectedSession && hasStarted && (
          <>
          <button
  className="bg-yellow-600 px-3 py-1 rounded ml-2"
  onClick={() => {
    setIsEditing(true)
    setEditQuestions(selectedSession.questions) // preload questions
  }}
>
  Edit
</button>

            {/* Progress */}
            <p className="text-sm text-gray-300">
              Progress {currentIndex + 1}/{selectedSession.questions.length}
            </p>
            <div className="w-full bg-gray-700 rounded h-2 mb-2">
              <div
                className="bg-blue-500 h-2 rounded"
                style={{
                  width: `${
                    ((currentIndex + 1) / selectedSession.questions.length) * 100
                  }%`,
                }}
              ></div>
            </div>

            {/* Current Question */}
            <div className="bg-gray-900 p-3 rounded mb-2">
              <p className="font-semibold">
                Problem {currentIndex + 1} of {selectedSession.questions.length}
              </p>
              <a
                href={selectedSession.questions[currentIndex].link}
                target="_blank"
                rel="noreferrer"
                className="text-green-400 underline"
              >
                {selectedSession.questions[currentIndex].name}
              </a>
            </div>

            {/* Navigation */}
            <div className="flex justify-between">
              <button
                className="bg-gray-600 px-3 py-1 rounded disabled:opacity-40"
                onClick={() => {
                  setCurrentIndex((i) => {
                    const newIndex = Math.max(0, i - 1)
                    window.open(selectedSession.questions[newIndex].link, "_blank")
                    return newIndex
                  })
                }}
                disabled={currentIndex === 0}
              >
                Previous
              </button>
              <button
                className="bg-gray-600 px-3 py-1 rounded disabled:opacity-40"
                onClick={() =>
                  setCurrentIndex((i) => {
                    const newIndex = Math.min(
                      selectedSession.questions.length - 1,
                      i + 1
                    )
                    window.open(selectedSession.questions[newIndex].link, "_blank")
                    return newIndex
                  })
                }
                disabled={currentIndex === selectedSession.questions.length - 1}
              >
                Next
              </button>
            </div>
          </>
        )}
        {isEditing && (
  <div className="absolute inset-0 bg-gray-900 bg-opacity-95 p-4 rounded-lg z-10 overflow-y-auto">
    <h3 className="text-xl font-bold mb-4">Edit Questions</h3>

    {editQuestions.map((q, idx) => (
      <div key={idx} className="flex gap-2 mb-3">
        <input
          type="text"
          value={q.name}
          onChange={(e) => {
            const updated = [...editQuestions]
            updated[idx].name = e.target.value
            setEditQuestions(updated)
          }}
          className="flex-1 p-2 rounded bg-gray-800"
          placeholder="Question Name"
        />
        <input
          type="text"
          value={q.link}
          onChange={(e) => {
            const updated = [...editQuestions]
            updated[idx].link = e.target.value
            setEditQuestions(updated)
          }}
          className="flex-1 p-2 rounded bg-gray-800"
          placeholder="Question Link"
        />
        <button
          className="bg-red-600 px-2 rounded"
          onClick={() =>
            setEditQuestions(editQuestions.filter((_, i) => i !== idx))
          }
        >
          ✕
        </button>
      </div>
    ))}

    <button
      className="bg-green-600 px-3 py-1 rounded mb-3"
      onClick={() =>
        setEditQuestions([...editQuestions, { name: "", link: "" }])
      }
    >
      + Add Question
    </button>

    <div className="flex gap-2">
      <button
        className="bg-blue-600 px-4 py-2 rounded"
        onClick={async () => {
          await fetch(`${API_BASE_URL}/api/updateSession`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email,
              sessionName: selectedSession.sessionName,
              questions: editQuestions,
            }),
          })
          setSelectedSession({
            ...selectedSession,
            questions: editQuestions,
          })
          setIsEditing(false)
        }}
      >
        Save
      </button>
      <button
        className="bg-gray-600 px-4 py-2 rounded"
        onClick={() => setIsEditing(false)}
      >
        ← Back
      </button>
    </div>
  </div>
)}



      </div>
    )}
  </>
)}


    </div>
  )
}
