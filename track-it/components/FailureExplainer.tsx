import { useEffect, useState } from "react"
import { API_BASE_URL } from "~lib/api"
import { fetchLiveContext } from "~lib/liveContext"
import { type FiledMistake, filedSummary } from "~lib/mistakes"
import { Bug, Loader2, AlertCircle, X, MapPin, HelpCircle, Gauge, BookMarked } from "lucide-react"

export const EXPLAINABLE_VERDICTS = ["Wrong Answer", "Time Limit Exceeded", "Runtime Error", "Memory Limit Exceeded"]

export type FailedRun = {
  verdict: string
  source: "submit" | "run"
  slug: string
  title: string
  code: string
  lang: string
  details: {
    input?: string
    expected?: string
    output?: string
    stdout?: string
    error?: string
    totalCorrect?: number
    totalTestcases?: number
  }
}

type Explanation = {
  category: string
  categoryLabel: string
  where: string
  quotedLine?: string
  explanation: string
  checkYourself: string
  complexityNote?: string
}

function Field({ label, value, tone = "gray" }: { label: string; value?: string; tone?: "gray" | "green" | "red" }) {
  if (!value) return null
  const color = tone === "green" ? "text-green-300" : tone === "red" ? "text-red-300" : "text-gray-200"
  return (
    <div className="min-w-0">
      <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-0.5">{label}</div>
      <pre className={`max-h-28 overflow-auto rounded bg-gray-900/70 border border-gray-700/60 px-2 py-1 text-xs whitespace-pre-wrap break-all ${color}`}>
        {value}
      </pre>
    </div>
  )
}

type Props = {
  failure: FailedRun
  onDismiss: () => void
  username?: string
  // How this failed submit was filed in the mistake profile, once it is.
  filed?: FiledMistake | null
  onFiled?: (filed: FiledMistake) => void
}

export default function FailureExplainer({ failure, onDismiss, username, filed, onFiled }: Props) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [result, setResult] = useState<Explanation | null>(null)

  // A new failure replaces the old explanation.
  useEffect(() => {
    setResult(null)
    setError("")
    setLoading(false)
  }, [failure])

  const { details } = failure
  const passed =
    typeof details.totalCorrect === "number" && typeof details.totalTestcases === "number"
      ? `${details.totalCorrect} / ${details.totalTestcases} tests passed`
      : ""

  const explain = async () => {
    setLoading(true)
    setError("")
    try {
      const live = await fetchLiveContext()
      const code = failure.code || live?.code || ""
      if (!code) throw new Error("Couldn't read your submitted code. Submit again with the LeetCode tab open.")

      const res = await fetch(`${API_BASE_URL}/api/explain-failure`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          verdict: failure.verdict,
          source: failure.source,
          username,
          slug: failure.slug,
          title: failure.title || live?.title || "",
          description: live?.description || "",
          code,
          lang: failure.lang,
          details
        })
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`)
      setResult(data.explanation)
      if (data.filed) onFiled?.(data.filed)
    } catch (err: any) {
      setError(err.message || "Could not explain this failure")
    } finally {
      setLoading(false)
    }
  }

  return (
    <section aria-label="Why did it fail" className="rounded-xl border border-red-500/25 bg-gray-900/60 p-3 shadow-lg">
      <header className="flex items-center gap-2 mb-2">
        <Bug className="text-red-300 w-5 h-5" />
        <h4 className="text-sm font-bold text-red-200">Why did it fail?</h4>
        <span className="text-xs text-gray-400">
          {failure.verdict}
          {failure.source === "run" ? " (Run)" : ""}
        </span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="ml-auto rounded p-1 text-gray-500 hover:text-gray-200 hover:bg-gray-700/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-400"
        >
          <X size={14} />
        </button>
      </header>

      {passed && <p className="text-xs text-gray-400 mb-2">{passed}</p>}

      {filed && (
        <div className="mb-2 flex items-start gap-2 rounded-md border border-amber-500/25 bg-amber-500/5 px-2 py-1.5 text-xs text-amber-100">
          <BookMarked size={13} className="mt-0.5 shrink-0 text-amber-300" />
          <div className="min-w-0">
            <div>{filedSummary(filed)}</div>
            {filed.reason && <div className="text-amber-200/70 mt-0.5">{filed.reason}</div>}
            <div className="text-[10px] text-gray-500 mt-0.5">Saved to your mistake profile (Stats tab).</div>
          </div>
        </div>
      )}

      <div className="grid gap-2 mb-3">
        <Field label="Failing input" value={details.input} />
        <div className="grid grid-cols-2 gap-2">
          <Field label="Expected" value={details.expected} tone="green" />
          <Field label="Your output" value={details.output} tone="red" />
        </div>
        <Field label="Error" value={details.error} tone="red" />
        <Field label="Stdout" value={details.stdout} />
      </div>

      {!result && (
        <button
          type="button"
          onClick={explain}
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 rounded-lg bg-red-500/20 text-red-100 hover:bg-red-500/30 disabled:opacity-60 disabled:cursor-wait px-3 py-2 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
        >
          {loading ? (
            <>
              <Loader2 size={16} className="animate-spin" /> Looking for the bug…
            </>
          ) : (
            <>
              <Bug size={16} /> Explain why it failed
            </>
          )}
        </button>
      )}

      {error && (
        <div role="alert" className="mt-2 flex items-start gap-2 rounded-md border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-200">
          <AlertCircle size={14} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="space-y-2 text-sm" aria-live="polite">
          <span className="inline-block rounded-full bg-red-500/20 px-2 py-0.5 text-xs font-semibold text-red-200">
            {result.categoryLabel}
          </span>
          <div className="flex gap-2 text-gray-200">
            <MapPin size={14} className="mt-1 shrink-0 text-yellow-300" />
            <div className="min-w-0">
              <div>{result.where}</div>
              {result.quotedLine && (
                <code className="mt-1 block overflow-x-auto whitespace-pre rounded bg-gray-900/70 border border-gray-700/60 px-2 py-1 text-xs text-yellow-200">
                  {result.quotedLine}
                </code>
              )}
            </div>
          </div>
          <p className="text-gray-200 leading-relaxed whitespace-pre-wrap">{result.explanation}</p>
          {result.complexityNote && (
            <div className="flex gap-2 text-gray-300 text-xs">
              <Gauge size={14} className="shrink-0 text-cyan-300" />
              <span>{result.complexityNote}</span>
            </div>
          )}
          <div className="flex gap-2 rounded-md border border-cyan-500/20 bg-cyan-500/5 p-2 text-cyan-100">
            <HelpCircle size={14} className="mt-0.5 shrink-0 text-cyan-300" />
            <span>{result.checkYourself}</span>
          </div>
          <p className="text-[11px] text-gray-500">This points to the bug but won't fix it for you. Change your code and submit again.</p>
        </div>
      )}
    </section>
  )
}
