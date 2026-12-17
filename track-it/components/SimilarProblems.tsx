import { useEffect, useState } from "react"
import { API_BASE_URL } from "~lib/api"
import { History, Loader2, AlertCircle, Search, ExternalLink, ChevronDown, ChevronRight, Database } from "lucide-react"

type Match = {
  slug: string
  title: string
  difficulty?: string
  approach: string[]
  timeComplexity?: string
  solvedAt?: string
  similarity: number
  related: boolean | null // null: the AI's explanation was rejected, only retrieval is shown
  link?: string
  carryOver?: string
}

type Result = {
  summary: string
  matches: Match[]
  retrieval: { mode: "atlas" | "memory"; searched: number; minSimilarity: number; remainingToIndex: number }
  note?: string
}

type Props = { username?: string; slug: string; title: string }

const DIFFICULTY_COLOR: Record<string, string> = {
  Easy: "text-green-300",
  Medium: "text-yellow-300",
  Hard: "text-red-300"
}

function MatchRow({ m }: { m: Match }) {
  return (
    <li className="rounded-lg border border-gray-700/60 bg-gray-900/70 p-2">
      <div className="flex items-baseline gap-2">
        <a
          href={`https://leetcode.com/problems/${m.slug}/`}
          target="_blank"
          rel="noreferrer"
          className="min-w-0 truncate text-sm font-medium text-gray-100 hover:text-sky-300 focus:outline-none focus-visible:underline"
          title={m.title}
        >
          {m.title}
          <ExternalLink size={11} className="ml-1 inline align-baseline opacity-60" />
        </a>
        <span className="ml-auto shrink-0 font-mono text-[11px] text-gray-400" title="Cosine similarity of the two problem statements">
          {Math.round(m.similarity * 100)}%
        </span>
      </div>
      <div className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-gray-500">
        {m.difficulty && <span className={DIFFICULTY_COLOR[m.difficulty] || ""}>{m.difficulty}</span>}
        {m.approach.length > 0 && <span>You used: {m.approach.slice(0, 3).join(", ")}</span>}
        {m.timeComplexity && m.timeComplexity !== "Unknown" && <span>{m.timeComplexity}</span>}
      </div>
      {m.link && <p className="mt-1 text-xs text-gray-300">{m.link}</p>}
      {m.carryOver && <p className="mt-0.5 text-xs text-sky-200">{m.carryOver}</p>}
    </li>
  )
}

export default function SimilarProblems({ username, slug, title }: Props) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [result, setResult] = useState<Result | null>(null)
  const [showUnrelated, setShowUnrelated] = useState(false)

  // A different problem starts fresh: nothing is shown until asked again.
  useEffect(() => {
    setResult(null)
    setError("")
    setLoading(false)
    setShowUnrelated(false)
  }, [slug, username])

  if (!slug || !username) return null

  const search = async () => {
    setLoading(true)
    setError("")
    try {
      const res = await fetch(`${API_BASE_URL}/api/similar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, slug })
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`)
      setResult(data)
    } catch (err: any) {
      setError(err.message || "Search failed")
    } finally {
      setLoading(false)
    }
  }

  const related = result?.matches.filter((m) => m.related !== false) || []
  const unrelated = result?.matches.filter((m) => m.related === false) || []

  return (
    <section aria-label="Solved this pattern before" className="relative z-10 mb-4 rounded-xl border border-sky-500/20 bg-gray-900/60 p-3 shadow-lg">
      <header className="flex items-center gap-2 mb-2">
        <History className="text-sky-300 w-5 h-5" />
        <h4 className="text-sm font-bold text-sky-100">Solved this pattern before?</h4>
        {title && <span className="ml-auto max-w-[45%] truncate text-xs text-gray-400" title={title}>{title}</span>}
      </header>

      {!result && (
        <>
          <p className="mb-2 text-xs text-gray-400">Searches your own accepted solutions for problems like this one. Free, but it may hint at the approach.</p>
          <button
            type="button"
            onClick={search}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-lg bg-sky-500/15 text-sky-100 hover:bg-sky-500/25 disabled:opacity-60 disabled:cursor-wait px-3 py-2 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" /> Searching your solutions…
              </>
            ) : (
              <>
                <Search size={16} /> Have I solved something like this?
              </>
            )}
          </button>
        </>
      )}

      {error && (
        <div role="alert" className="mt-2 flex items-start gap-2 rounded-md border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-200">
          <AlertCircle size={14} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="space-y-2 text-sm" aria-live="polite">
          {result.summary && <p className="rounded-md border border-sky-500/25 bg-sky-500/10 p-2 text-sky-100">{result.summary}</p>}

          {related.length > 0 ? (
            <ul className="space-y-1.5">{related.map((m) => <MatchRow key={m.slug} m={m} />)}</ul>
          ) : (
            <p className="text-xs text-gray-400">
              {result.matches.length
                ? "Your closest past solutions don't share a technique with this one. This looks new for you."
                : result.retrieval.searched
                  ? "None of your past solutions are close to this problem. This looks new for you."
                  : "No solved problems indexed yet. Accepted submissions are added automatically."}
            </p>
          )}

          {unrelated.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowUnrelated((v) => !v)}
                aria-expanded={showUnrelated}
                className="flex items-center gap-1 text-[11px] text-gray-500 hover:text-gray-300 focus:outline-none focus-visible:underline"
              >
                {showUnrelated ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                {unrelated.length} close by wording, judged unrelated
              </button>
              {showUnrelated && <ul className="mt-1 space-y-1.5 opacity-70">{unrelated.map((m) => <MatchRow key={m.slug} m={m} />)}</ul>}
            </div>
          )}

          {result.note && <p className="text-[11px] text-amber-300/90">{result.note}</p>}

          <p className="flex items-center gap-1 text-[11px] text-gray-500">
            <Database size={11} />
            {result.retrieval.mode === "atlas" ? "Atlas Vector Search" : "In-memory cosine search"} over {result.retrieval.searched} solved
            {result.retrieval.searched === 1 ? " problem" : " problems"}
          </p>
          {result.retrieval.remainingToIndex > 0 && (
            <button
              type="button"
              onClick={search}
              disabled={loading}
              className="flex items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200 disabled:opacity-60 focus:outline-none focus-visible:underline"
            >
              {loading ? <Loader2 size={11} className="animate-spin" /> : <Search size={11} />}
              {result.retrieval.remainingToIndex} older solves not indexed yet. Index more and search again
            </button>
          )}
        </div>
      )}
    </section>
  )
}
