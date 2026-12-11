import { useMemo, useState } from "react"
import { API_BASE_URL } from "~lib/api"
import { Sparkles, Target, Mail, MapPin } from "lucide-react"

type OnboardingValues = {
  email?: string
  timezone?: string
  experienceLevel?: string
  motivation?: string
  dailyTarget?: number
  focusTopics?: string[]
  allowMonthlyEmails?: boolean
  allowSessionEmails?: boolean
}

type Props = {
  username: string
  initialValues?: OnboardingValues
  onClose: () => void
  onSaved?: () => void
}

const TOPICS = [
  "Arrays",
  "Dynamic Programming",
  "Graphs",
  "Two Pointers",
  "Binary Search",
  "Backtracking",
  "Greedy",
  "Tree",
  "Stack",
  "Sliding Window"
]

export default function OnboardingOverlay({ username, initialValues, onClose, onSaved }: Props) {
  const [form, setForm] = useState<OnboardingValues>({
    email: initialValues?.email || "",
    timezone: initialValues?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
    experienceLevel: initialValues?.experienceLevel || "beginner",
    motivation: initialValues?.motivation || "",
    dailyTarget: initialValues?.dailyTarget || 1,
    focusTopics: initialValues?.focusTopics || [],
    allowMonthlyEmails: initialValues?.allowMonthlyEmails ?? true,
    allowSessionEmails: initialValues?.allowSessionEmails ?? true
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>("")

  const timezoneOptions = useMemo(() => {
    try {
      return Intl.supportedValuesOf("timeZone")
    } catch {
      return [form.timezone || "UTC"]
    }
  }, [form.timezone])

  const toggleTopic = (topic: string) => {
    setForm((prev) => {
      const exists = prev.focusTopics?.includes(topic)
      return {
        ...prev,
        focusTopics: exists
          ? prev.focusTopics?.filter((item) => item !== topic)
          : [...(prev.focusTopics || []), topic]
      }
    })
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setError("")

    try {
      const response = await fetch(`${API_BASE_URL}/api/users/${username}/onboarding`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      })

      if (!response.ok) {
        throw new Error("Failed to save onboarding information")
      }

      onSaved?.()
      onClose()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg bg-gray-900 border border-gray-800 rounded-2xl shadow-2xl overflow-hidden animate-scale-in"
      >
        <div className="p-6 bg-gradient-to-r from-yellow-400/10 to-purple-500/10 border-b border-gray-800">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-yellow-500/20 text-yellow-300">
              <Sparkles size={20} />
            </div>
            <div>
              <p className="text-sm text-gray-300">Let's personalize your tracker</p>
              <h2 className="text-2xl font-semibold text-white">Getting to know you</h2>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto custom-scrollbar">
          <div>
            <label className="text-xs uppercase tracking-wide text-gray-400 flex items-center gap-2 mb-2">
              <Mail size={14} /> Email (for reports)
            </label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
              className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-2 text-white focus:outline-none focus:border-yellow-400"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label className="text-xs uppercase tracking-wide text-gray-400 flex items-center gap-2 mb-2">
              <MapPin size={14} /> Timezone
            </label>
            <select
              value={form.timezone}
              onChange={(e) => setForm((prev) => ({ ...prev, timezone: e.target.value }))}
              className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-2 text-white focus:outline-none focus:border-yellow-400"
            >
              {timezoneOptions.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs uppercase tracking-wide text-gray-400 mb-2 flex items-center gap-2">
              <Target size={14} /> Daily target
            </label>
            <input
              type="range"
              min={1}
              max={10}
              value={form.dailyTarget}
              onChange={(e) => setForm((prev) => ({ ...prev, dailyTarget: Number(e.target.value) }))}
              className="w-full accent-yellow-400"
            />
            <p className="text-sm text-gray-300 mt-1">{form.dailyTarget} problem(s) per day</p>
          </div>

          <div>
            <label className="text-xs uppercase tracking-wide text-gray-400 mb-2">Experience</label>
            <div className="grid grid-cols-3 gap-2">
              {["beginner", "intermediate", "advanced"].map((level) => (
                <button
                  type="button"
                  key={level}
                  onClick={() => setForm((prev) => ({ ...prev, experienceLevel: level }))}
                  className={`rounded-xl border px-3 py-2 text-sm capitalize transition-all ${
                    form.experienceLevel === level
                      ? "border-yellow-400 bg-yellow-400/10 text-white"
                      : "border-gray-700 text-gray-400 hover:border-gray-600"
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs uppercase tracking-wide text-gray-400 mb-2">
              Focus topics
            </label>
            <div className="flex flex-wrap gap-2">
              {TOPICS.map((topic) => (
                <button
                  type="button"
                  key={topic}
                  onClick={() => toggleTopic(topic)}
                  className={`px-3 py-1 rounded-full text-sm border transition ${
                    form.focusTopics?.includes(topic)
                      ? "border-purple-400 bg-purple-500/10 text-purple-200"
                      : "border-gray-700 text-gray-400 hover:border-gray-600"
                  }`}
                >
                  {topic}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs uppercase tracking-wide text-gray-400 mb-2">
              What motivates you?
            </label>
            <textarea
              value={form.motivation}
              onChange={(e) => setForm((prev) => ({ ...prev, motivation: e.target.value }))}
              placeholder="Share any goals, upcoming interviews, or areas you care about..."
              className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-2 text-white focus:outline-none focus:border-yellow-400 min-h-[90px]"
            />
          </div>

          <div className="bg-gray-800/50 border border-gray-700 rounded-xl p-4 space-y-3">
            <label className="text-xs uppercase tracking-wide text-gray-400">
              Email preferences
            </label>
            <label className="flex items-center gap-3 text-sm text-gray-300">
              <input
                type="checkbox"
                checked={form.allowMonthlyEmails}
                onChange={(e) => setForm((prev) => ({ ...prev, allowMonthlyEmails: e.target.checked }))}
                className="accent-yellow-400"
              />
              Monthly performance digest
            </label>
            <label className="flex items-center gap-3 text-sm text-gray-300">
              <input
                type="checkbox"
                checked={form.allowSessionEmails}
                onChange={(e) => setForm((prev) => ({ ...prev, allowSessionEmails: e.target.checked }))}
                className="accent-yellow-400"
              />
              Session wrap-up emails
            </label>
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}
        </div>

        <div className="p-6 border-t border-gray-800 flex justify-end gap-3 bg-gray-900">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2 text-sm rounded-xl border border-gray-700 text-gray-400 hover:text-white hover:border-gray-500 transition"
          >
            Maybe later
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm rounded-xl bg-gradient-to-r from-yellow-400 to-orange-500 text-black font-semibold shadow-lg hover:shadow-yellow-500/30 transition disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save & Continue"}
          </button>
        </div>
      </form>
    </div>
  )
}

