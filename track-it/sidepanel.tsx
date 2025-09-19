import { BarChart2, Bell, BookOpen, User, SparkleIcon } from "lucide-react"
import { useEffect, useState } from "react"

import SessionTab from "~components/SessionTab"

import LeetCodeLogin from "./components/LeetCodeLogin"
import AITab from "./components/AITab"
import PracticeSessions from "./components/Sessions/PracticeSessions"
import Stopwatch from "~components/Stopwatch"


type LeetCodeUser = { username: string; avatar: string; ranking: number }
console.log("Sidepanel script loaded")
function IndexSidePanel() {

  const [aiContext, setAiContext] = useState<{ description: string; code: string }>({ description: "", code: "" })
  const [aiAnswer, setAiAnswer] = useState("")

  const [buttonClicked, setButtonClicked] = useState<string | null>(null)

  const [title, setTitle] = useState("")
  const [verdict, setVerdict] = useState("")
  const [attempts, setAttempts] = useState(0)

  const [leetcodeUser, setLeetCodeUser] = useState<LeetCodeUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<
    "profile" | "stats" | "practice" | "reminders" | "ai"
  >("profile")

  const [prev, setPrev] = useState("")

  const [timerStart, setTimerStart] = useState<Date | null>(null)
  const [elapsed, setElapsed] = useState<number>(0)
  const [timerStopped, setTimerStopped] = useState(false) 
  const [isAccepted, setIsAccepted] = useState(false)

  const [frozenElapsed, setFrozenElapsed] = useState<number>(0)

  useEffect(() => {
    let interval: number | null = null
    if (timerStart && !timerStopped) {
      interval = setInterval(() => {
        setElapsed(Math.floor((Date.now() - timerStart.getTime()) / 1000))
      }, 1000)
    }
    return () => {
      if (interval) clearInterval(interval)
    }
  }, [timerStart, timerStopped])

  useEffect(() => {
  if (timerStopped) {
    setFrozenElapsed(elapsed)
  }
}, [timerStopped])

  useEffect(() => {
    // Try to restore user from storage first, then check current login status
    const initializeUser = async () => {
      await restoreUserFromStorage()
      await fetchLeetCodeUser()
      setIsLoading(false)
    }
    initializeUser()
  }, [])
  
useEffect(() => {
  const listener = (msg: any) => {
    console.log("Sidepanel got:", msg)
    console.log("msg type from backround is: ", msg.type)

    if (msg.type === "QUESTION_INFO") {
      if (msg.title !== prev) {
        setVerdict("—")
        setButtonClicked("—")
        setIsAccepted(false) // Reset accepted status for new question
        setPrev(msg.title)
        setTimerStart(new Date())
        setElapsed(0)  
        setFrozenElapsed(0) 
        setTimerStopped(false)
      }
      setTitle(msg.title)
    }
    if (msg.type === "VERDICT") {
      if (msg.source === "submit") {
        setButtonClicked("Submit")
        const accepted = msg.verdict === "Accepted"
        setIsAccepted(accepted)

        // Stop timer only if submitted and accepted
        if (accepted) {
          setTimerStopped(true)
        }
      }
      setVerdict(msg.verdict)
      if (msg.attempts) setAttempts(msg.attempts)
    }
    if (msg.type === "OPEN_AI_TAB") {
      setActiveTab("ai")
      setAiContext({
        description: msg.description || "",
        code: msg.code || ""
      })

      // ✨ Call backend to fetch AI response
      fetch("http://localhost:4000/api/ask-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: msg.description,
          code: msg.code
        })
      })
        .then((res) => res.json())
        .then((data) => {
          setAiAnswer(data.answer || "No response from AI")
        })
        .catch((err) => {
          console.error("AI fetch error:", err)
          setAiAnswer("Failed to fetch AI response")
        })
    }
  }

  chrome.runtime.onMessage.addListener(listener)
  return () => chrome.runtime.onMessage.removeListener(listener)
}, [prev])

  const formatElapsed = (secs: number) => {
    const h = Math.floor(secs / 3600)
    const m = Math.floor((secs % 3600) / 60)
    const s = secs % 60
    return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`
  }


  const restoreUserFromStorage = async () => {
    try {
      if (typeof chrome !== "undefined" && chrome.storage) {
        const result = await chrome.storage.local.get(["leetcodeUser"])
        if (result.leetcodeUser) {
          setLeetCodeUser(result.leetcodeUser)
        }
      }
    } catch (e) {
      // noop
    }
  }

  const saveUserToStorage = async (user: LeetCodeUser) => {
    try {
      if (typeof chrome !== "undefined" && chrome.storage) {
        await chrome.storage.local.set({ leetcodeUser: user })
      }
    } catch (e) {
      // noop
    }
  }

  const openLeetCodeLogin = () => {
    const loginUrl = "https://leetcode.com/accounts/login/"
    if (typeof chrome !== "undefined" && chrome.tabs) {
      chrome.tabs.create({ url: loginUrl })
    } else {
      window.open(loginUrl, "_blank")
    }
    checkLoginWithTimeout(20000, 1500)
  }

  const fetchLeetCodeUser = async (): Promise<LeetCodeUser | null> => {
    try {
      // First, get current username from LeetCode REST API
      const meResp = await fetch(
        "https://leetcode.com/api/problems/algorithms/",
        {
          credentials: "include"
        }
      )
      if (!meResp.ok) return null
      const meJson = await meResp.json()
      const username = meJson?.user_name || meJson?.userName || meJson?.username
      if (!username) return null

      // Then fetch profile details via GraphQL using the username
      const resp = await fetch("https://leetcode.com/graphql", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          query: `
            query getUser($username: String!) {
              matchedUser(username: $username) {
                username
                profile { userAvatar ranking }
              }
            }
          `,
          variables: { username }
        })
      })
      if (!resp.ok) return null
      const json = await resp.json()
      const user = json?.data?.matchedUser
      if (user) {
  const formatted: LeetCodeUser = {
    username: user.username,
    avatar: user.profile?.userAvatar ?? "",
    ranking: user.profile?.ranking ?? 0
  }
  setLeetCodeUser(formatted)
  saveUserToStorage(formatted)

  // ⬇️ Create or get user in backend DB
  await fetch("http://localhost:4000/api/users/create-or-get", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(formatted)
  })

  return formatted
}

    } catch (e) {
      // noop
    }
    return null
  }

  const checkLoginWithTimeout = async (
    timeoutMs = 15000,
    intervalMs = 1000
  ) => {
    const start = Date.now()
    while (Date.now() - start < timeoutMs) {
      const name = await fetchLeetCodeUser()
      if (name) return
      await new Promise((resolve) => setTimeout(resolve, intervalMs))
    }
  }

  if (leetcodeUser) {
    return (
      <div className="h-screen w-full max-w-[440px] bg-gray-950 text-gray-200 overflow-x-hidden">
        <div className="p-4 bg-gray-950">
          <div className="flex items-center gap-3 mb-4">
            <img
              src={leetcodeUser.avatar}
              alt="Profile"
              className="w-12 h-12 rounded-full border border-yellow-400"
            />
            <div>
              <h2 className="text-lg font-semibold">{leetcodeUser.username}</h2>
              <p className="text-sm text-gray-400">
                Ranking #{leetcodeUser.ranking}
              </p>
            </div>
          </div>

          <div className="flex justify-start gap-3 mb-2 ml-2">
            {[
              { id: "profile", label: "Profile", icon: <User size={18} /> },
              { id: "stats", label: "Stats", icon: <BarChart2 size={18} /> },
              {
                id: "practice",
                label: "Practice Sessions",
                icon: <BookOpen size={18} />
              },
              { id: "reminders", label: "Reminders", icon: <Bell size={18} /> }
              ,{ id: "ai", label: "Ai", icon: <SparkleIcon size={18} />}
            ].map((item: any) => (
              <button
                key={item.id}
                title={item.label}
                aria-label={item.label}
                className={`-ml-[0.5px] flex items-center justify-center w-12 h-12 transition-all duration-150 ease-out
    ${
      activeTab === item.id
        ? "bg-gray-800 text-yellow-400 rounded-t-2xl"
        : "bg-transparent text-white hover:bg-gray-800 rounded-2xl"
    }`}
                onClick={() => setActiveTab(item.id)}>
                <span
                  className={`transition-all duration-200 ease-out
      ${
        activeTab === item.id
          ? "scale-125 drop-shadow-[0_0_6px_rgba(255,255,255,0.9)]"
          : "scale-100"
      }`}>
                  {item.icon}
                </span>
              </button>
            ))}
          </div>

          <div className="p-1 -mt-3 -ml-4 -mr-4">
            {activeTab === "profile" && (
              <div className="rounded-xl border border-gray-800 bg-gray-800 p-6 min-h-[82vh] shadow-lg w-full">
                <h3 className="text-sm font-semibold text-yellow-400 mb-2">
                  Profile
                </h3>
                <p className="text-gray-300 text-sm">
                  👤 Your profile info goes here
                </p>
                <div style={{ padding: "1rem" }}>
                  <h2>LeetCode Tracker</h2>
                  <p>
                    <b>Question:</b> {title || "—"}
                  </p>
                  <p>
                    <b>Verdict:</b> {verdict || "—"}
                  </p>
                  {buttonClicked && (
                    <div className="p-2 text-yellow-400 font-semibold">
                      button clicked: {buttonClicked}
                    </div>
                  )}
                  <p>
                    <b>Accepted or not: </b> {isAccepted ? "Yes" : "No"}
                  </p>
                </div>
                  {/* <p>
                    <b>Timer:</b>{" "}
                    <span style={{ color: timerStopped ? "red" : "inherit" }}>
                      {formatElapsed(timerStopped ? frozenElapsed : elapsed)}
                    </span>
                  </p> */}
                  {(buttonClicked === "Submit" && verdict === "Accepted") && (
                    <>
                    <div className="flex items-center gap-1 text-green-400">
                      <span>✓ Solved</span>
                    </div>
                    </>

                  )}
                  <Stopwatch
                    verdict={verdict}
                    buttonClicked={buttonClicked ?? ""}
                    question={title}
                  />
              </div>
            )}
            {activeTab === "stats" && (
              <div className="rounded-xl border border-gray-800 bg-gray-800 p-6 min-h-[70vh] shadow-lg w-full">
                <h3 className="text-sm font-semibold text-yellow-400 mb-2">
                  Stats
                </h3>
                <p className="text-gray-300 text-sm">📊 This is stats</p>
              </div>
            )}
            {activeTab === "practice" && (
              // <div className="rounded-xl border border-gray-800 bg-gray-800 p-6 min-h-[70vh] shadow-lg w-full">
              //   <h3 className="text-sm font-semibold text-yellow-400 mb-2">
              //     Practice Sessions
              //   </h3>
              
              // </div>
                <PracticeSessions />
            )}
            {activeTab === "reminders" && (
              // <div className="rounded-xl border border-gray-800 bg-gray-800 p-6 min-h-[70vh] shadow-lg w-full">
                // {/* <h3 className="text-sm font-semibold text-yellow-400 mb-2">Reminders</h3>
                // <p className="text-gray-300 text-sm">⏰ Set reminders</p> */}
                <SessionTab />
                
            )}
            {activeTab === "ai" && (
              <div className="rounded-xl border border-gray-800 bg-gray-800 p-6 min-h-[82vh] shadow-lg w-full overflow-y-auto">
                {/* <h3 className="text-sm font-semibold text-yellow-400 mb-4">
                  🤖 AI Assistant
                </h3>

                <h4 className="text-gray-200 font-semibold mb-2">📖 Question Description</h4>
                <p className="text-gray-300 text-sm whitespace-pre-line mb-4">
                  {aiContext.description || "No description found"}
                </p>

                <h4 className="text-gray-200 font-semibold mb-2">💻 Your Code</h4>
                <pre className="bg-black text-green-400 text-xs p-3 rounded-md overflow-x-auto">
                  {aiContext.code || "// No code found"}
                </pre> */}
                <AITab description={aiContext.description} code={aiContext.code} aiAnswer={aiAnswer} />
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-[#1a1a1a] text-white">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-yellow-400 mx-auto mb-2"></div>
          <p>Loading...</p>
        </div>
      </div>
    )
  }

  return <LeetCodeLogin onLogin={openLeetCodeLogin} />
}

export default IndexSidePanel