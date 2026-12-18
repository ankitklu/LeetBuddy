import { useEffect, useRef, useState } from "react"
import { API_BASE_URL } from "~lib/api"
import { readSSE } from "~lib/sse"
import { formatMessage } from "~lib/format"
import {
  GraduationCap,
  Send,
  Square,
  Loader2,
  Check,
  X,
  ShieldCheck,
  AlertTriangle,
  Wrench,
  ChevronDown,
  ChevronRight,
  RotateCcw
} from "lucide-react"

type Step = { id: string; name: string; args: Record<string, unknown>; status: "running" | "ok" | "error"; error?: string }
type Check = { checked: number; unverified: string[] }
type Message = {
  role: "user" | "model"
  text: string
  steps?: Step[]
  check?: Check
  error?: string
  pending?: boolean
}

const SUGGESTIONS = ["What am I weakest at?", "Plan my next week", "How consistent was I this month?", "Am I getting faster?"]

// Plain-English names for the agent's tools, so the trace reads like what it did.
const TOOL_LABEL: Record<string, string> = {
  get_stats: "Read your stats",
  get_topic_breakdown: "Broke down your topics",
  get_heatmap: "Checked your daily activity",
  get_sessions: "Looked at your practice sessions",
  get_recent_submissions: "Read your recent solves",
  get_leetcode_profile: "Fetched your LeetCode profile",
  get_goals: "Read your goals"
}

function argText(args: Record<string, unknown>) {
  const parts = Object.entries(args || {})
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${k}: ${String(v)}`)
  return parts.length ? ` (${parts.join(", ")})` : ""
}

function Steps({ steps, open, onToggle }: { steps: Step[]; open: boolean; onToggle: () => void }) {
  if (!steps.length) return null
  const running = steps.some((s) => s.status === "running")
  return (
    <div className="mb-2">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex items-center gap-1 text-[11px] text-gray-400 hover:text-gray-200 focus:outline-none focus-visible:underline"
      >
        {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        <Wrench size={11} />
        {running ? "Looking at your data…" : `Used ${steps.length} tool call${steps.length === 1 ? "" : "s"}`}
      </button>
      {open && (
        <ul className="mt-1 space-y-0.5 border-l border-gray-700 pl-2">
          {steps.map((s) => (
            <li key={s.id} className="flex items-start gap-1.5 text-[11px] text-gray-400">
              {s.status === "running" ? (
                <Loader2 size={11} className="mt-0.5 shrink-0 animate-spin text-emerald-300" />
              ) : s.status === "ok" ? (
                <Check size={11} className="mt-0.5 shrink-0 text-emerald-400" />
              ) : (
                <X size={11} className="mt-0.5 shrink-0 text-red-400" />
              )}
              <span>
                {TOOL_LABEL[s.name] || s.name}
                <span className="text-gray-500">{argText(s.args)}</span>
                <code className="ml-1 text-[10px] text-gray-600">{s.name}</code>
                {s.error && <span className="block text-red-300/80">{s.error}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function FactsCheck({ check }: { check?: Check }) {
  if (!check || check.checked === 0) return null
  if (!check.unverified.length) {
    return (
      <p className="mt-2 flex items-center gap-1 text-[11px] text-emerald-300/90">
        <ShieldCheck size={12} /> All {check.checked} number{check.checked === 1 ? "" : "s"} match your data
      </p>
    )
  }
  return (
    <p className="mt-2 flex items-start gap-1 text-[11px] text-amber-300/90">
      <AlertTriangle size={12} className="mt-0.5 shrink-0" />
      <span>
        Not found in your data: {check.unverified.join(", ")}. Treat {check.unverified.length === 1 ? "it" : "them"} as the
        coach's own estimate.
      </span>
    </p>
  )
}

export default function CoachTab({ username }: { username: string }) {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState("")
  const [busy, setBusy] = useState(false)
  const [openSteps, setOpenSteps] = useState<Record<number, boolean>>({})
  const abortRef = useRef<AbortController | null>(null)
  const endRef = useRef<HTMLDivElement>(null)

  // Block bodies on purpose: an effect may only return a cleanup function, and newer browsers
  // return a value from scrollIntoView, which React would then try to call.
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" })
  }, [messages])
  useEffect(() => {
    return () => abortRef.current?.abort()
  }, [])

  const updateLast = (fn: (m: Message) => Message) =>
    setMessages((prev) => [...prev.slice(0, -1), fn(prev[prev.length - 1])])

  const ask = async (question: string) => {
    const q = question.trim()
    if (!q || busy) return
    // Earlier turns as plain text, so follow-ups like "make it lighter" have context.
    const history = messages
      .filter((m) => !m.error && !m.pending && m.text)
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text.slice(0, 2000) }))

    const index = messages.length + 1
    setMessages((prev) => [...prev, { role: "user", text: q }, { role: "model", text: "", steps: [], pending: true }])
    setOpenSteps((prev) => ({ ...prev, [index]: true }))
    setInput("")
    setBusy(true)
    const controller = new AbortController()
    abortRef.current = controller

    try {
      const res = await fetch(`${API_BASE_URL}/api/coach/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, question: q, history }),
        signal: controller.signal
      })
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null)
        throw new Error(data?.error || `Request failed (${res.status})`)
      }

      for await (const evt of readSSE(res.body)) {
        const data = JSON.parse(evt.data)
        if (evt.event === "tool_call") {
          updateLast((m) => ({ ...m, steps: [...(m.steps || []), { id: data.id, name: data.name, args: data.args, status: "running" }] }))
        } else if (evt.event === "tool_result") {
          updateLast((m) => ({
            ...m,
            steps: (m.steps || []).map((s) => (s.id === data.id ? { ...s, status: data.ok ? "ok" : "error", error: data.error } : s))
          }))
        } else if (evt.event === "answer") {
          updateLast((m) => ({ ...m, text: data.text, check: data.check, pending: false }))
          setOpenSteps((prev) => ({ ...prev, [index]: false }))
        } else if (evt.event === "error") {
          throw new Error(data.error)
        }
      }
      updateLast((m) => (m.pending ? { ...m, pending: false, error: m.text ? undefined : "No answer came back. Try again." } : m))
    } catch (err: any) {
      const stopped = err?.name === "AbortError"
      updateLast((m) => ({ ...m, pending: false, error: stopped ? "Stopped." : err.message || "Something went wrong" }))
    } finally {
      setBusy(false)
      abortRef.current = null
    }
  }

  return (
    <section aria-label="AI coach" className="flex min-h-[60vh] flex-col rounded-xl border border-emerald-500/20 bg-gray-900/60 p-3">
      <header className="mb-2 flex items-center gap-2">
        <GraduationCap className="h-5 w-5 text-emerald-300" />
        <h3 className="text-sm font-bold text-emerald-100">Coach</h3>
        <span className="text-xs text-gray-500">answers from your own data</span>
        {messages.length > 0 && !busy && (
          <button
            type="button"
            onClick={() => setMessages([])}
            className="ml-auto flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-gray-500 hover:bg-gray-700/50 hover:text-gray-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-400"
          >
            <RotateCcw size={11} /> New chat
          </button>
        )}
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto pr-1" aria-live="polite">
        {messages.length === 0 && (
          <div className="py-4">
            <p className="mb-3 text-sm text-gray-400">
              Ask about your practice. The coach looks up your stats, activity, sessions and goals before it answers.
            </p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => ask(s)}
                  className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-100 hover:bg-emerald-500/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="ml-8 rounded-lg bg-emerald-600/20 px-3 py-2 text-sm text-emerald-50">
              {m.text}
            </div>
          ) : (
            <div key={i} className="mr-4 rounded-lg border border-gray-700/60 bg-gray-800/50 px-3 py-2 text-sm text-gray-200">
              <Steps steps={m.steps || []} open={openSteps[i] ?? false} onToggle={() => setOpenSteps((p) => ({ ...p, [i]: !p[i] }))} />
              {m.pending && !(m.steps || []).length && (
                <p className="flex items-center gap-2 text-xs text-gray-400">
                  <Loader2 size={14} className="animate-spin" /> Thinking…
                </p>
              )}
              {m.text && <div className="leading-relaxed" dangerouslySetInnerHTML={{ __html: formatMessage(m.text) }} />}
              {m.error && (
                <p role="alert" className="text-xs text-red-300">
                  {m.error}
                </p>
              )}
              <FactsCheck check={m.check} />
            </div>
          )
        )}
        <div ref={endRef} />
      </div>

      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          ask(input)
        }}
      >
        <label htmlFor="coach-input" className="sr-only">
          Ask your coach
        </label>
        <input
          id="coach-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={1000}
          placeholder="e.g. Which topic should I focus on?"
          className="min-w-0 flex-1 rounded-lg border border-gray-700 bg-gray-900/80 px-3 py-2 text-sm text-gray-100 placeholder:text-gray-500 focus:border-emerald-400 focus:outline-none"
        />
        {busy ? (
          <button
            type="button"
            onClick={() => abortRef.current?.abort()}
            aria-label="Stop"
            className="rounded-lg bg-gray-700 px-3 text-gray-100 hover:bg-gray-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-300"
          >
            <Square size={14} />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim()}
            aria-label="Ask"
            className="rounded-lg bg-emerald-600 px-3 text-white hover:bg-emerald-500 disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            <Send size={14} />
          </button>
        )}
      </form>
    </section>
  )
}
