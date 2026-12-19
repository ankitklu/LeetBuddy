import { BarChart2, Bell, BookOpen, User, Sparkles, GraduationCap, Trophy, Clock, CheckCircle, Target, Code } from "lucide-react"
import { API_BASE_URL } from "~lib/api"
import { useEffect, useState } from "react"
import "./style.css"

import SessionTab from "~components/SessionTab"
import LeetCodeLogin from "./components/LeetCodeLogin"
import AITab from "./components/AITab"
import PracticeSessions from "./components/Sessions/PracticeSessions"
import OnboardingOverlay from "./components/OnboardingOverlay"
import Stopwatch from "~components/Stopwatch"
import CelebrationOverlay from "~components/CelebrationOverlay"
import StatsTab from "~components/StatsTab"
import CoachTab from "~components/CoachTab"
import FailureExplainer, { type FailedRun, EXPLAINABLE_VERDICTS } from "~components/FailureExplainer"
import { recordMistake, type FiledMistake } from "~lib/mistakes"
import ComplexityCard, { type ComplexityState, type RunStats } from "~components/ComplexityCard"
import { fetchLiveContext } from "~lib/liveContext"

type LeetCodeUser = { username: string; avatar: string; ranking: number }
console.log("Sidepanel script loaded")

function IndexSidePanel() {
  const [aiContext, setAiContext] = useState<{ description: string; code: string }>({ description: "", code: "" })
  const [problemSlug, setProblemSlug] = useState("")
  const [failedRun, setFailedRun] = useState<FailedRun | null>(null)
  // How the current failed submit was filed in the mistake profile.
  const [filedMistake, setFiledMistake] = useState<{ run: FailedRun; filed: FiledMistake } | null>(null)
  const [complexity, setComplexity] = useState<ComplexityState | null>(null)
  const [buttonClicked, setButtonClicked] = useState<string | null>(null)
  const [title, setTitle] = useState("")
  const [verdict, setVerdict] = useState("")
  const [attempts, setAttempts] = useState(0)
  const [leetcodeUser, setLeetCodeUser] = useState<LeetCodeUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<"profile" | "stats" | "practice" | "reminders" | "ai" | "coach">("profile")
  const [prev, setPrev] = useState("")
  const [timerStart, setTimerStart] = useState<Date | null>(null)
  const [elapsed, setElapsed] = useState<number>(0)
  const [timerStopped, setTimerStopped] = useState(false)
  const [isAccepted, setIsAccepted] = useState(false)
  const [frozenElapsed, setFrozenElapsed] = useState<number>(0)

  const [showCelebration, setShowCelebration] = useState(false)
  const [showOnboarding, setShowOnboarding] = useState(false)
  const [onboardingDetails, setOnboardingDetails] = useState<any>(null)

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null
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

  // Mistake memory: every failed Submit (not Run) is classified in the background and filed.
  // An effect, not the message listener, so it always sees the current username.
  useEffect(() => {
    const username = leetcodeUser?.username
    if (!failedRun || failedRun.source !== "submit" || !username) return
    let cancelled = false
    const run = failedRun
    recordMistake(username, run)
      .then((filed) => {
        if (!cancelled && filed) setFiledMistake({ run, filed })
      })
      .catch((err) => console.warn("Could not file this mistake:", err.message))
    return () => {
      cancelled = true
    }
  }, [failedRun, leetcodeUser?.username])

  useEffect(() => {
    const initializeUser = async () => {
      await restoreUserFromStorage()
      await fetchLeetCodeUser()
      setIsLoading(false)
    }
    initializeUser()
  }, [])

  useEffect(() => {
    if (leetcodeUser?.username && !onboardingDetails) {
      fetchOnboardingDetails(leetcodeUser.username)
    }
  }, [leetcodeUser?.username, onboardingDetails])
  
  useEffect(() => {
    const listener = (msg: any) => {
      // console.log("Sidepanel got:", msg)
      // console.log("msg type from background is: ", msg.type)

      if (msg.type === "QUESTION_INFO") {
        if (msg.title !== prev) {
          setVerdict("—")
          setButtonClicked("—")
          setIsAccepted(false)
          setPrev(msg.title)
          setTimerStart(new Date())
          setElapsed(0)  
          setFrozenElapsed(0) 
          setTimerStopped(false)
          setAiContext({ description: "", code: "" })
          setFailedRun(null)
          setComplexity(null)
        }
        setTitle(msg.title)
        if (msg.slug) setProblemSlug(msg.slug)
      }
      if (msg.type === "VERDICT") {
        // Only final judge results arrive here (inject-fetch waits for state SUCCESS).
        if (!msg.verdict || msg.verdict === "Pending") return
        setVerdict(msg.verdict)
        if (msg.attempts) setAttempts(msg.attempts)

        if (msg.source === "submit") {
          setButtonClicked("Submit")
          const accepted = msg.verdict === "Accepted"
          setIsAccepted(accepted)
          setShowCelebration(true)

          if (!accepted) setComplexity(null)
          if (accepted) {
            setTimerStopped(true)
            // Save solved problems only, with the exact code LeetCode accepted.
            if (msg.code) {
              handleStoreSubmission({
                questionName: title,
                problemSlug: msg.slug || problemSlug,
                attempts: msg.attempts || attempts,
                timeSpent: elapsed || frozenElapsed || 0,
                code: msg.code,
                lang: msg.lang || "",
                run: {
                  runtimeMs: msg.details?.runtimeMs,
                  runtimePercentile: msg.details?.runtimePercentile,
                  memory: msg.details?.memory
                }
              })
            }
          }
        } else {
          setButtonClicked("Run")
        }

        setFailedRun(
          EXPLAINABLE_VERDICTS.includes(msg.verdict)
            ? {
                verdict: msg.verdict,
                source: msg.source,
                slug: msg.slug || problemSlug,
                title,
                code: msg.code || "",
                lang: msg.lang || "",
                details: msg.details || {}
              }
            : null
        )
      }
      if (msg.type === "OPEN_AI_TAB") {
        setActiveTab("ai")
        if (msg.slug) setProblemSlug(msg.slug)
        if (msg.title) setTitle(msg.title)
        setAiContext({
          description: msg.description || "",
          code: msg.code || ""
        })
      }
    }

    chrome.runtime.onMessage.addListener(listener)
    return () => chrome.runtime.onMessage.removeListener(listener)
  }, [prev])

const handleStoreSubmission = async (data: {
  questionName: string;
  problemSlug?: string;
  attempts: number;
  timeSpent: number;
  code: string;
  lang: string;
  run: RunStats;
}) => {
  try {
    console.log("Starting submission storage...", data);
    
    setComplexity({ status: "loading", run: data.run })
    const live = await fetchLiveContext()

    const [topicsResult, complexityResult] = await Promise.allSettled([
      fetch(`${API_BASE_URL}/api/analyze-algorithm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: data.code })
      }).then(async (r) => (r.ok ? (await r.json()).topics || [] : [])),
      fetch(`${API_BASE_URL}/api/analyze-complexity`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: data.code,
          lang: data.lang,
          description: live?.description || "",
          runtimeMs: data.run.runtimeMs,
          runtimePercentile: data.run.runtimePercentile
        })
      }).then(async (r) => {
        const body = await r.json().catch(() => null)
        if (!r.ok) throw new Error(body?.error || `Complexity check failed (${r.status})`)
        return body
      })
    ])

    const topics = topicsResult.status === "fulfilled" ? topicsResult.value : []
    const analysis = complexityResult.status === "fulfilled" ? complexityResult.value : null
    if (analysis) {
      setComplexity({ status: "done", run: data.run, result: analysis })
    } else {
      const reason = complexityResult.status === "rejected" ? complexityResult.reason?.message : ""
      setComplexity({ status: "error", run: data.run, error: reason || "Complexity check failed" })
    }

    // Then store the submission
    const submissionRes = await fetch(`${API_BASE_URL}/api/submissions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: leetcodeUser?.username,
        questionName: data.questionName,
        problemSlug: data.problemSlug,
        attempts: data.attempts,
        timeSpent: data.timeSpent,
        topics,
        code: data.code,
        timeComplexity: analysis?.timeComplexity || "Unknown",
        spaceComplexity: analysis?.spaceComplexity || "Unknown",
        complexityReason: analysis?.justification,
        complexityCheck: analysis?.check && { status: analysis.check.status, message: analysis.check.message },
        runtimeMs: data.run.runtimeMs,
        runtimePercentile: data.run.runtimePercentile
      })
    });

    if (!submissionRes.ok) {
      throw new Error("Submission storage failed");
    }

    const submission = await submissionRes.json();
    console.log("Submission stored successfully:", submission);
  } catch (err) {
    console.error("Failed to store submission:", err);
  }
};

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

  const fetchOnboardingDetails = async (username: string) => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/users/${username}/onboarding`)
      if (!response.ok) return
      const data = await response.json()
      setOnboardingDetails(data)
      setShowOnboarding(!data.completed || !data.email)
    } catch (error) {
      console.error("Failed to load onboarding details:", error)
    }
  }

  const syncUserProfile = async (user: LeetCodeUser) => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/users/create-or-get`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(user)
      })
      const json = await response.json()
      return json?.user
    } catch (error) {
      console.error("Failed to sync user profile:", error)
      return null
    }
  }

  const handleOnboardingSaved = async () => {
    if (leetcodeUser?.username) {
      await fetchOnboardingDetails(leetcodeUser.username)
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

        await syncUserProfile(formatted)
        await fetchOnboardingDetails(formatted.username)

        return formatted
      }
    } catch (e) {
      // noop
    }
    return null
  }

  const checkLoginWithTimeout = async (timeoutMs = 15000, intervalMs = 1000) => {
    const start = Date.now()
    while (Date.now() - start < timeoutMs) {
      const name = await fetchLeetCodeUser()
      if (name) return
      await new Promise((resolve) => setTimeout(resolve, intervalMs))
    }
  }

  if (leetcodeUser) {
    return (
      <>
      {showOnboarding && (
        <OnboardingOverlay
          username={leetcodeUser.username}
          initialValues={onboardingDetails || undefined}
          onClose={() => setShowOnboarding(false)}
          onSaved={handleOnboardingSaved}
        />
      )}
      {showCelebration && (
        <CelebrationOverlay
          questionName={title}
          buttonClicked={buttonClicked ?? "—"}
          verdict={verdict}
          onClose={() => setShowCelebration(false)}
          onAnalyze={
            complexity
              ? () => {
                  setShowCelebration(false)
                  setTimeout(() => document.getElementById("complexity-card")?.scrollIntoView({ behavior: "smooth" }), 50)
                }
              : undefined
          }
        />
      )}
      <div className="h-screen w-full max-w-[440px] bg-gradient-to-br from-gray-950 via-gray-900 to-black text-gray-200 overflow-hidden relative">
        {/* Background decoration */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-40 -right-40 w-80 h-80 bg-yellow-400/5 rounded-full blur-3xl animate-float"></div>
          <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-purple-500/5 rounded-full blur-3xl animate-float-delayed"></div>
          <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-blue-500/3 rounded-full blur-3xl animate-pulse-slow"></div>
        </div>

        <div className="relative z-10 p-4 h-full overflow-y-auto">
          {/* Header with user info */}
          <div className="mb-6 animate-slide-down">
            <div className="flex items-center gap-4 p-4 bg-gray-800/30 backdrop-blur-md rounded-2xl border border-gray-700/50 shadow-2xl hover:shadow-yellow-500/10 transition-all duration-500 hover:scale-[1.02]">
              <div className="relative group">
                <img
                  src={leetcodeUser.avatar}
                  alt="Profile"
                  className="w-14 h-14 rounded-full border-2 border-yellow-400 shadow-lg transition-all duration-300 group-hover:scale-110 group-hover:shadow-yellow-400/50"
                />
                <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-green-400 rounded-full border-2 border-gray-900 animate-pulse-glow"></div>
                <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-yellow-400/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
              </div>
              <div className="flex-1">
                <h2 className="text-lg font-bold text-white flex items-center gap-2 group">
                  {leetcodeUser.username}
                  <Trophy className="text-yellow-400 group-hover:animate-bounce transition-all duration-300" size={16} />
                </h2>
                <p className="text-sm text-gray-400 transition-colors duration-300 hover:text-gray-300">
                  Ranking #{leetcodeUser.ranking.toLocaleString()}
                </p>
              </div>
              <div className="absolute top-0 right-0 w-full h-full rounded-2xl bg-gradient-to-br from-yellow-400/5 to-purple-500/5 opacity-0 hover:opacity-100 transition-opacity duration-500 pointer-events-none"></div>
            </div>
          </div>

          {/* Tab Navigation */}
          <div className="flex justify-center gap-2 mb-6 p-2 bg-gray-800/20 backdrop-blur-md rounded-2xl border border-gray-700/30 shadow-xl">
            {[
              { id: "profile", label: "Profile", icon: <User size={18} /> },
              { id: "stats", label: "Stats", icon: <BarChart2 size={18} /> },
              { id: "practice", label: "Practice Sessions", icon: <BookOpen size={18} /> },
              { id: "reminders", label: "Reminders", icon: <Bell size={18} /> },
              { id: "ai", label: "AI", icon: <Sparkles size={18} /> },
              { id: "coach", label: "Coach", icon: <GraduationCap size={18} /> }
            ].map((item: any, index) => (
              <button
                key={item.id}
                title={item.label}
                aria-label={item.label}
                className={`relative flex items-center justify-center w-12 h-12 rounded-xl transition-all duration-500 ease-out group overflow-hidden ${
                  activeTab === item.id
                    ? "bg-gradient-to-br from-yellow-400 to-orange-500 text-black shadow-lg shadow-yellow-500/25 scale-110"
                    : "text-gray-400 hover:text-white hover:bg-gray-700/50 hover:scale-105"
                }`}
                onClick={() => setActiveTab(item.id)}
                style={{ 
                  animationDelay: `${index * 100}ms`,
                  transform: activeTab === item.id ? 'translateY(-2px)' : 'translateY(0)'
                }}
              >
                <span className={`transition-all duration-300 z-10 relative ${
                  activeTab === item.id ? "scale-110 drop-shadow-md" : "group-hover:scale-110"
                }`}>
                  {item.icon}
                </span>
                
                {activeTab === item.id && (
                  <>
                    <div className="absolute inset-0 bg-gradient-to-br from-yellow-400/30 to-orange-500/30 rounded-xl blur animate-pulse"></div>
                    <div className="absolute -inset-1 bg-gradient-to-br from-yellow-400/20 to-orange-500/20 rounded-xl blur-md animate-pulse-slow"></div>
                  </>
                )}
                
                <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-white/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
              </button>
            ))}
          </div>

          {/* Tab Content */}
          <div className="bg-gray-800/20 backdrop-blur-md rounded-2xl border border-gray-700/30 shadow-2xl min-h-[65vh] overflow-hidden">
            <div className="p-2 h-full overflow-y-auto custom-scrollbar">
              {activeTab === "profile" && (
                <div className="space-y-6 animate-fade-in">
                  <div className="flex items-center gap-3 mb-6">
                    <div className="p-2 bg-gradient-to-br from-yellow-400/20 to-orange-500/20 rounded-lg">
                      <User className="text-yellow-400" size={20} />
                    </div>
                    <h3 className="text-lg font-semibold text-white">Profile Overview</h3>
                  </div>
                  
                  <div className="grid gap-4">
                    <div className="bg-gradient-to-br from-blue-900/30 to-purple-900/30 rounded-xl p-5 border border-blue-500/30 hover:border-blue-400/50 transition-all duration-500 hover:scale-[1.02] hover:shadow-lg hover:shadow-blue-500/20 group">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-blue-300 font-medium flex items-center gap-2">
                          Current Problem
                          <Target className="text-blue-400 group-hover:animate-pulse" size={16} />
                        </span>
                      </div>
                      <p className="text-white text-lg font-semibold group-hover:text-blue-100 transition-colors duration-300">
                        {title || "No active problem"}
                      </p>
                      <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-blue-400/5 to-purple-400/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
                    </div>
                    
                    <div className="bg-gradient-to-br from-green-900/30 to-emerald-900/30 rounded-xl p-5 border border-green-500/30 hover:border-green-400/50 transition-all duration-500 hover:scale-[1.02] hover:shadow-lg hover:shadow-green-500/20 group">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-green-300 font-medium flex items-center gap-2">
                          Status
                          <CheckCircle className="text-green-400 group-hover:animate-spin" size={16} />
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <p className={`text-lg font-semibold transition-all duration-300 ${
                          verdict === "Accepted" ? "text-green-400" : 
                          verdict === "Wrong Answer" ? "text-red-400" : 
                          "text-gray-400"
                        }`}>
                          {verdict || "Not attempted"}
                        </p>
                        {verdict === "Accepted" && (
                          <CheckCircle className="text-green-400 animate-bounce-slow" size={20} />
                        )}
                      </div>
                      <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-green-400/5 to-emerald-400/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
                    </div>
                  </div>

                  {failedRun && (
                    <div className="mt-4">
                      <FailureExplainer
                        failure={failedRun}
                        onDismiss={() => setFailedRun(null)}
                        username={leetcodeUser?.username}
                        filed={filedMistake?.run === failedRun ? filedMistake.filed : null}
                        onFiled={(filed) => setFiledMistake({ run: failedRun, filed })}
                      />
                    </div>
                  )}

                  {complexity && (
                    <div className="mt-4">
                      <ComplexityCard state={complexity} onDismiss={() => setComplexity(null)} />
                    </div>
                  )}

                  <div className="mt-6">
                    <Stopwatch
                      verdict={verdict}
                      buttonClicked={buttonClicked ?? ""}
                      question={title}
                    />
                  </div>

                  {(buttonClicked === "Submit" && verdict === "Accepted") && (
                      <>
                    <div className="mt-4 p-4 bg-gradient-to-br from-green-500/20 to-emerald-500/20 rounded-xl border border-green-400/30 animate-celebrate">
                      <div className="flex items-center gap-2 text-green-400">
                        <CheckCircle className="animate-bounce" size={20} />
                        <span className="font-semibold">🎉 Problem Solved!</span>
                        
                      </div>
                    </div>
                    
                        </>
                  )}
                </div>
              )}

              {activeTab === "stats" && (
                <div className="animate-fade-in">
                  <StatsTab username={leetcodeUser.username} />
                </div>
              )}

              {activeTab === "practice" && (
                <div className="animate-fade-in">
                  <PracticeSessions />
                </div>
              )}

              {activeTab === "reminders" && (
                <div className="animate-fade-in">
                  <SessionTab />
                </div>
              )}

              {activeTab === "coach" && (
                <div className="animate-fade-in">
                  <CoachTab username={leetcodeUser.username} />
                </div>
              )}

              {activeTab === "ai" && (
                <div className="animate-fade-in">
                  <AITab
                    description={aiContext.description}
                    code={aiContext.code}
                    username={leetcodeUser?.username}
                    problem={{ slug: problemSlug, title, ...aiContext }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
                        </>
    )
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gradient-to-br from-gray-950 via-gray-900 to-black relative overflow-hidden">
        {/* Animated background */}
        <div className="absolute inset-0">
          <div className="absolute top-1/4 left-1/4 w-64 h-64 bg-yellow-400/10 rounded-full blur-3xl animate-float"></div>
          <div className="absolute bottom-1/4 right-1/4 w-64 h-64 bg-purple-500/10 rounded-full blur-3xl animate-float-delayed"></div>
        </div>
        
        <div className="text-center z-10">
          <div className="relative mb-8">
            <div className="w-16 h-16 border-4 border-yellow-400/30 border-t-yellow-400 rounded-full animate-spin mx-auto"></div>
            <div className="absolute inset-0 w-16 h-16 border-4 border-transparent border-r-purple-500 rounded-full animate-spin-reverse mx-auto"></div>
            <div className="absolute inset-2 w-12 h-12 border-2 border-transparent border-l-blue-400 rounded-full animate-spin-slow mx-auto"></div>
          </div>
          <div className="space-y-2">
            <p className="text-gray-300 animate-pulse font-medium">Initializing LeetCode Tracker...</p>
            <div className="flex justify-center space-x-1">
              <div className="w-2 h-2 bg-yellow-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
              <div className="w-2 h-2 bg-yellow-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
              <div className="w-2 h-2 bg-yellow-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
            </div>
          </div>
        </div>
        
      </div>
      
    )
  }

  return (
    <div className="animate-fade-in">
      <LeetCodeLogin onLogin={openLeetCodeLogin} />
    </div>
    
  )
}

export default IndexSidePanel

/* Additional CSS for enhanced animations - Add this to your style.css */