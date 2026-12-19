import { useCallback, useEffect, useState } from "react"
import { API_BASE_URL } from "~lib/api"
import { fetchLiveContext } from "~lib/liveContext"
import { Lightbulb, Lock, ChevronDown, ChevronRight, Loader2, AlertCircle, RefreshCw } from "lucide-react"

export type HintProblem = {
  slug: string
  title: string
  description: string
  code: string
}

type Hint = {
  level: number
  title: string
  body: string
  pseudocode?: string[]
}

type LevelInfo = { level: number; key: string; label: string; cost: number }

type HintState = {
  score: number
  startingScore: number
  revealed: Hint[]
  levels: LevelInfo[]
}

const DEFAULT_LEVELS: LevelInfo[] = [
  { level: 1, key: "nudge", label: "Nudge", cost: 10 },
  { level: 2, key: "approach", label: "Approach", cost: 25 },
  { level: 3, key: "pseudocode", label: "Pseudocode", cost: 40 }
]

const LEVEL_BLURB: Record<string, string> = {
  nudge: "A guiding question, no spoilers",
  approach: "The idea, technique and complexity",
  pseudocode: "Step-by-step plan, no real code"
}

async function readError(res: Response) {
  const data = await res.json().catch(() => null)
  return data?.error || `Request failed (${res.status})`
}

type Props = {
  username?: string
  problem: HintProblem
}

export default function HintLadder({ username, problem }: Props) {
  const [state, setState] = useState<HintState | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [confirmLevel, setConfirmLevel] = useState<number | null>(null)
  const [revealing, setRevealing] = useState<number | null>(null)
  const [openLevel, setOpenLevel] = useState<number | null>(null)
  // Hints that were tuned to the user's mistake profile, by level (this panel session only).
  const [tuned, setTuned] = useState<Record<number, string>>({})

  const slug = problem.slug

  const load = useCallback(async () => {
    if (!username || !slug) return
    setLoading(true)
    setError("")
    try {
      const res = await fetch(`${API_BASE_URL}/api/hints/${encodeURIComponent(username)}/${encodeURIComponent(slug)}`)
      if (!res.ok) throw new Error(await readError(res))
      const data: HintState = await res.json()
      setState(data)
      setOpenLevel(data.revealed.length ? data.revealed[data.revealed.length - 1].level : null)
    } catch (err: any) {
      setError(err.message || "Could not load hints")
    } finally {
      setLoading(false)
    }
  }, [username, slug])

  useEffect(() => {
    setState(null)
    setConfirmLevel(null)
    setOpenLevel(null)
    setTuned({})
    load()
  }, [load])

  const reveal = async (level: number) => {
    if (!username || !slug) return
    setConfirmLevel(null)
    setRevealing(level)
    setError("")
    try {
      const live = await fetchLiveContext()
      const context = {
        title: live?.title || problem.title,
        description: live?.description || problem.description,
        code: live?.code || problem.code
      }
      if (!context.description) {
        throw new Error("Couldn't read the problem. Keep the LeetCode problem tab open and active, then try again.")
      }
      const res = await fetch(`${API_BASE_URL}/api/hints`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, slug, level, ...context })
      })
      if (!res.ok) throw new Error(await readError(res))
      const data = await res.json()
      setState({ score: data.score, startingScore: data.startingScore, revealed: data.revealed, levels: data.levels })
      if (data.personalizedFor) setTuned((t) => ({ ...t, [level]: data.personalizedFor }))
      setOpenLevel(level)
    } catch (err: any) {
      setError(err.message || "Could not get a hint")
    } finally {
      setRevealing(null)
    }
  }

  // ---- Empty states ----
  if (!username) {
    return <Shell><p className="text-sm text-gray-400">Log in with your LeetCode username to use hints.</p></Shell>
  }
  if (!slug) {
    return (
      <Shell>
        <p className="text-sm text-gray-400">
          Open a problem on leetcode.com and click <span className="text-yellow-300">💡 Get a hint</span> under
          "Help in Coding", or come back here once a problem is open.
        </p>
      </Shell>
    )
  }

  const levels = state?.levels?.length ? state.levels : DEFAULT_LEVELS
  const startingScore = state?.startingScore ?? 100
  const score = state?.score ?? startingScore
  const revealedByLevel = new Map((state?.revealed || []).map((h) => [h.level, h]))
  const highestRevealed = Math.max(0, ...revealedByLevel.keys())
  const scorePct = Math.round((score / startingScore) * 100)
  const scoreColor = scorePct > 70 ? "from-green-400 to-emerald-500" : scorePct > 40 ? "from-yellow-400 to-orange-500" : "from-orange-500 to-red-500"

  return (
    <Shell title={problem.title}>
      {/* Score meter */}
      <div className="mb-3" aria-live="polite">
        <div className="flex items-baseline justify-between text-xs mb-1">
          <span className="text-gray-400">Problem score</span>
          <span className="font-semibold text-white">
            {state ? score : loading ? "…" : "—"}
            <span className="text-gray-500"> / {startingScore}</span>
          </span>
        </div>
        <div
          className="h-2 rounded-full bg-gray-700/60 overflow-hidden"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={startingScore}
          aria-valuenow={score}
          aria-label="Problem score"
        >
          <div className={`h-full bg-gradient-to-r ${scoreColor} transition-all duration-500`} style={{ width: `${state ? scorePct : 0}%` }} />
        </div>
      </div>

      {/* Rungs */}
      <ol className="space-y-2">
        {levels.map((lvl) => {
          const hint = revealedByLevel.get(lvl.level)
          const isNext = !hint && lvl.level === highestRevealed + 1
          const isLocked = !hint && !isNext
          const isOpen = openLevel === lvl.level && !!hint
          const isRevealing = revealing === lvl.level

          return (
            <li
              key={lvl.level}
              className={`rounded-lg border transition-colors ${
                hint
                  ? "border-cyan-500/30 bg-cyan-500/5"
                  : isNext
                  ? "border-yellow-500/40 bg-yellow-500/5"
                  : "border-gray-700/60 bg-gray-800/30"
              }`}
            >
              <div className="flex items-center gap-2 px-3 py-2">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    hint ? "bg-cyan-500/20 text-cyan-300" : isNext ? "bg-yellow-500/20 text-yellow-300" : "bg-gray-700 text-gray-400"
                  }`}
                >
                  {isLocked ? <Lock size={12} aria-label="Locked" /> : lvl.level}
                </span>
                <div className="min-w-0 flex-1">
                  <div className={`text-sm font-medium ${isLocked ? "text-gray-500" : "text-white"}`}>{lvl.label}</div>
                  <div className="text-[11px] text-gray-500 truncate">{LEVEL_BLURB[lvl.key] || ""}</div>
                </div>

                {hint ? (
                  <button
                    type="button"
                    onClick={() => setOpenLevel(isOpen ? null : lvl.level)}
                    aria-expanded={isOpen}
                    className="flex items-center gap-1 text-xs text-cyan-300 hover:text-cyan-200 px-2 py-1 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                  >
                    {isOpen ? "Hide" : "Show"} {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  </button>
                ) : isRevealing ? (
                  <span className="flex items-center gap-1 text-xs text-yellow-300 px-2 py-1">
                    <Loader2 size={14} className="animate-spin" /> Thinking…
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={isLocked || revealing !== null || loading || !state}
                    onClick={() => setConfirmLevel(lvl.level)}
                    aria-label={`Reveal ${lvl.label} hint for ${lvl.cost} points${isLocked ? ` (reveal level ${lvl.level - 1} first)` : ""}`}
                    title={isLocked ? `Reveal level ${lvl.level - 1} first` : undefined}
                    className="text-xs font-medium px-2.5 py-1 rounded-md bg-yellow-500/20 text-yellow-200 hover:bg-yellow-500/30 disabled:bg-gray-700/40 disabled:text-gray-500 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400"
                  >
                    Reveal −{lvl.cost}
                  </button>
                )}
              </div>

              {/* Confirm before spending points */}
              {confirmLevel === lvl.level && !hint && (
                <div className="mx-3 mb-2 rounded-md border border-yellow-500/30 bg-gray-900/80 p-2 text-xs">
                  <p className="text-gray-300 mb-2">
                    Spend <span className="text-yellow-300 font-semibold">{lvl.cost} points</span>? Score goes {score} →{" "}
                    {Math.max(0, score - lvl.cost)}.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      autoFocus
                      onClick={() => reveal(lvl.level)}
                      className="px-3 py-1 rounded bg-yellow-500 text-gray-900 font-semibold hover:bg-yellow-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-200"
                    >
                      Reveal
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmLevel(null)}
                      className="px-3 py-1 rounded text-gray-300 hover:bg-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-400"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Revealed hint */}
              {isOpen && hint && (
                <div className="px-3 pb-3 text-sm">
                  <div className="font-semibold text-cyan-200 mb-1">{hint.title}</div>
                  <p className="text-gray-200 leading-relaxed whitespace-pre-wrap">{hint.body}</p>
                  {hint.pseudocode?.length ? (
                    <ol className="mt-2 rounded-md bg-gray-900/70 border border-gray-700/60 p-2 font-mono text-xs text-gray-200 space-y-0.5 list-decimal list-inside">
                      {hint.pseudocode.map((step, i) => (
                        <li key={i} className="whitespace-pre-wrap">{step}</li>
                      ))}
                    </ol>
                  ) : null}
                  {tuned[lvl.level] && (
                    <p className="mt-2 text-[11px] text-amber-300/90">Tuned to your mistake profile: {tuned[lvl.level]}</p>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ol>

      {error && (
        <div role="alert" className="mt-3 flex items-start gap-2 rounded-md border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-200">
          <AlertCircle size={14} className="mt-0.5 shrink-0" />
          <span className="flex-1">{error}</span>
          {!state && (
            <button type="button" onClick={load} className="flex items-center gap-1 text-red-100 hover:text-white">
              <RefreshCw size={12} /> Retry
            </button>
          )}
        </div>
      )}
    </Shell>
  )
}

function Shell({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section
      aria-label="Hint ladder"
      className="relative z-10 mb-4 rounded-xl border border-yellow-500/20 bg-gray-900/60 p-3 shadow-lg"
    >
      <header className="flex items-center gap-2 mb-3">
        <Lightbulb className="text-yellow-300 w-5 h-5" />
        <h4 className="text-sm font-bold text-yellow-200">Hint ladder</h4>
        {title && <span className="ml-auto max-w-[55%] truncate text-xs text-gray-400" title={title}>{title}</span>}
      </header>
      {children}
    </section>
  )
}
