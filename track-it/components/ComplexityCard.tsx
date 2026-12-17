import { Gauge, Loader2, AlertCircle, X, CheckCircle2, AlertTriangle, Info, ShieldCheck } from "lucide-react"

export type ComplexityCheckStatus = "consistent" | "claim_too_slow" | "slower_than_claim" | "unchecked"

export type ComplexityResult = {
  timeComplexity: string
  spaceComplexity: string
  justification: string
  inputSizes: { name: string; max: number; constraint: string; verified: boolean }[]
  check: { status: ComplexityCheckStatus; message: string; estimatedMs: number | null; actualMs: number | null }
}

export type ComplexityState =
  | { status: "loading"; run: RunStats }
  | { status: "done"; run: RunStats; result: ComplexityResult }
  | { status: "error"; run: RunStats; error: string }

export type RunStats = { runtimeMs?: number; runtimePercentile?: number; memory?: string }

const CHECK_STYLE: Record<ComplexityCheckStatus, { label: string; box: string; icon: JSX.Element }> = {
  consistent: {
    label: "Matches your runtime",
    box: "border-green-500/30 bg-green-500/10 text-green-100",
    icon: <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-green-300" />
  },
  claim_too_slow: {
    label: "Claim looks too slow for your runtime",
    box: "border-amber-500/30 bg-amber-500/10 text-amber-100",
    icon: <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-300" />
  },
  slower_than_claim: {
    label: "Your code ran slower than the claim",
    box: "border-amber-500/30 bg-amber-500/10 text-amber-100",
    icon: <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-300" />
  },
  unchecked: {
    label: "Not compared",
    box: "border-gray-600/50 bg-gray-800/50 text-gray-300",
    icon: <Info size={14} className="mt-0.5 shrink-0 text-gray-400" />
  }
}

const compact = (n: number) => new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n)

function runLine(run: RunStats) {
  const parts: string[] = []
  if (typeof run.runtimeMs === "number") parts.push(`${run.runtimeMs} ms`)
  if (typeof run.runtimePercentile === "number") parts.push(`beats ${Math.round(run.runtimePercentile)}%`)
  if (run.memory) parts.push(run.memory)
  return parts.join(" · ")
}

export default function ComplexityCard({ state, onDismiss }: { state: ComplexityState; onDismiss: () => void }) {
  const run = runLine(state.run)

  return (
    <section id="complexity-card" aria-label="Complexity check" className="rounded-xl border border-cyan-500/25 bg-gray-900/60 p-3 shadow-lg">
      <header className="flex items-center gap-2 mb-2">
        <Gauge className="text-cyan-300 w-5 h-5" />
        <h4 className="text-sm font-bold text-cyan-100">Complexity check</h4>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="ml-auto rounded p-1 text-gray-500 hover:text-gray-200 hover:bg-gray-700/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-400"
        >
          <X size={14} />
        </button>
      </header>

      {run && <p className="-mt-1 mb-2 text-xs text-gray-400">LeetCode runtime: {run}</p>}

      {state.status === "loading" && (
        <p className="flex items-center gap-2 text-sm text-gray-300" aria-live="polite">
          <Loader2 size={16} className="animate-spin" /> Analysing your accepted code…
        </p>
      )}

      {state.status === "error" && (
        <div role="alert" className="flex items-start gap-2 rounded-md border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-200">
          <AlertCircle size={14} className="mt-0.5 shrink-0" />
          <span>{state.error}</span>
        </div>
      )}

      {state.status === "done" && (
        <div className="space-y-2 text-sm" aria-live="polite">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-gray-700/60 bg-gray-900/70 px-2 py-1.5">
              <div className="text-[11px] uppercase tracking-wide text-gray-500">Time</div>
              <div className="font-mono text-base text-white">{state.result.timeComplexity}</div>
            </div>
            <div className="rounded-lg border border-gray-700/60 bg-gray-900/70 px-2 py-1.5">
              <div className="text-[11px] uppercase tracking-wide text-gray-500">Space</div>
              <div className="font-mono text-base text-white">{state.result.spaceComplexity}</div>
            </div>
          </div>

          <p className="text-gray-200 leading-relaxed">{state.result.justification}</p>

          {state.result.inputSizes.length > 0 && (
            <ul className="space-y-0.5 text-xs text-gray-400">
              {state.result.inputSizes.map((s) => (
                <li key={s.name} className="flex items-start gap-1.5">
                  {s.verified ? (
                    <ShieldCheck size={12} className="mt-0.5 shrink-0 text-green-400" aria-label="Checked against the problem" />
                  ) : (
                    <Info size={12} className="mt-0.5 shrink-0 text-gray-500" aria-label="Not checked" />
                  )}
                  <span>
                    <span className="font-mono text-gray-200">{s.name}</span> up to {compact(s.max)}
                    {s.constraint && <span className="text-gray-500"> — “{s.constraint}”</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className={`rounded-md border p-2 ${CHECK_STYLE[state.result.check.status].box}`}>
            <div className="flex gap-2">
              {CHECK_STYLE[state.result.check.status].icon}
              <div>
                <div className="text-xs font-semibold">{CHECK_STYLE[state.result.check.status].label}</div>
                <div className="text-xs leading-relaxed opacity-90">{state.result.check.message}</div>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-gray-500">
            LeetCode's runtime is noisy and covers all tests, so this is an order-of-magnitude check, not proof.
          </p>
        </div>
      )}
    </section>
  )
}
