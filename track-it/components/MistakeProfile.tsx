import { useEffect, useState } from "react"
import { fetchMistakeProfile, type MistakeProfile as Profile } from "~lib/mistakes"
import { BookMarked, Loader2, AlertCircle, TrendingUp, TrendingDown, RefreshCw } from "lucide-react"

const RANGES = [30, 90, 365]

function Trend({ trend }: { trend?: "up" | "down" | "flat" }) {
  if (trend === "up") return <TrendingUp size={12} className="text-red-300" aria-label="more often lately" />
  if (trend === "down") return <TrendingDown size={12} className="text-green-300" aria-label="less often lately" />
  return null
}

export default function MistakeProfile({ username }: { username: string }) {
  const [days, setDays] = useState(90)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const load = async () => {
    setLoading(true)
    setError("")
    try {
      setProfile(await fetchMistakeProfile(username, days))
    } catch (err: any) {
      setError(err.message || "Could not load your mistake profile")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [username, days])

  return (
    <section aria-label="Mistake profile" className="bg-gray-800/30 rounded-lg p-3 border border-gray-700/50 space-y-3">
      <header className="flex items-center gap-2">
        <BookMarked size={16} className="text-amber-300" />
        <h4 className="text-sm font-semibold text-white">Mistake profile</h4>
        <div className="ml-auto flex items-center gap-1" role="group" aria-label="Time range">
          {RANGES.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              aria-pressed={days === d}
              className={`rounded px-1.5 py-0.5 text-[11px] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                days === d ? "bg-amber-500/20 text-amber-200" : "text-gray-400 hover:text-gray-200"
              }`}
            >
              {d === 365 ? "1y" : `${d}d`}
            </button>
          ))}
          <button
            type="button"
            onClick={load}
            disabled={loading}
            aria-label="Refresh"
            className="rounded p-1 text-gray-500 hover:text-gray-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            {loading ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-md border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-200">
          <AlertCircle size={14} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {profile && profile.total === 0 && (
        <p className="text-xs text-gray-400">
          No failed submits filed in the last {profile.days} days. When a Submit fails, LeetBuddy files why, and your
          profile builds up here.
        </p>
      )}

      {profile && profile.total > 0 && (
        <>
          {profile.ready ? (
            <p className="text-sm font-semibold text-amber-100">{profile.headline}</p>
          ) : (
            <p className="text-xs text-gray-400">
              {profile.total} of {profile.needed} failed submits filed. Your profile summary appears after {profile.needed}.
            </p>
          )}

          <ul className="space-y-1.5" aria-label="Mistakes by category">
            {profile.categories.map((c) => (
              <li key={c.category} className="text-xs">
                <div className="flex items-center gap-1.5 text-gray-300">
                  <span className="truncate">{c.label}</span>
                  <Trend trend={c.trend} />
                  <span className="ml-auto tabular-nums text-gray-400">
                    {c.count} · {c.share}%
                  </span>
                </div>
                <div className="mt-0.5 h-1.5 rounded bg-gray-700/50">
                  <div className="h-1.5 rounded bg-amber-400/70" style={{ width: `${c.share}%` }} />
                </div>
              </li>
            ))}
          </ul>

          {profile.triggers.length > 0 && (
            <div>
              <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Inputs that broke your code</div>
              <div className="flex flex-wrap gap-1">
                {profile.triggers.map((t) => (
                  <span key={t.trigger} className="rounded-full bg-gray-700/60 px-2 py-0.5 text-[11px] text-gray-200">
                    {t.label} · {t.count}
                  </span>
                ))}
              </div>
            </div>
          )}

          {profile.topics.length > 0 && (
            <div>
              <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Topics where you fail most</div>
              <div className="flex flex-wrap gap-1">
                {profile.topics.map((t) => (
                  <span key={t.tag} className="rounded-full bg-indigo-500/15 px-2 py-0.5 text-[11px] text-indigo-200">
                    {t.tag} · {t.count}
                  </span>
                ))}
              </div>
            </div>
          )}

          {profile.tips.length > 0 && (
            <div className="rounded-md border border-amber-500/20 bg-amber-500/5 p-2">
              <div className="text-[11px] font-semibold text-amber-200 mb-1">Before your next submit</div>
              <ul className="list-disc list-inside space-y-0.5 text-xs text-amber-100/90">
                {profile.tips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </div>
          )}

          {profile.recent.length > 0 && (
            <div>
              <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Latest</div>
              <ul className="space-y-1">
                {profile.recent.map((m, i) => (
                  <li key={`${m.slug}-${i}`} className="text-xs text-gray-300">
                    <span className="text-gray-100">{m.title || "Unknown problem"}</span>
                    <span className="text-gray-500"> · {m.categoryLabel}{m.triggerLabel ? ` on ${m.triggerLabel}` : ""}</span>
                    {m.reason && <div className="text-gray-500 truncate" title={m.reason}>{m.reason}</div>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-[10px] text-gray-500">
            Trend arrows compare the last 30 days with the rest of the range. Your hints and reminder emails use this profile.
          </p>
        </>
      )}
    </section>
  )
}
