// Mistake memory: file a failed submit in the user's profile and read the profile back.
import { API_BASE_URL } from "~lib/api"
import { fetchLiveContext } from "~lib/liveContext"

export type FiledMistake = {
  category: string
  categoryLabel: string
  trigger: string
  triggerLabel: string
  reason: string
  classifiedBy: "auto" | "explain" | "fallback"
  categoryCount: number
}

export type MistakeProfile = {
  days: number
  total: number
  ready: boolean
  needed: number
  headline: string
  tips: string[]
  categories: { category: string; label: string; count: number; share: number; trend?: "up" | "down" | "flat" }[]
  triggers: { trigger: string; label: string; count: number; share: number }[]
  topics: { tag: string; count: number }[]
  recent: {
    title: string
    slug: string
    verdict: string
    categoryLabel: string
    triggerLabel: string
    reason: string
    failedAt: string
  }[]
}

type FailureInput = {
  verdict: string
  slug: string
  title: string
  code: string
  lang: string
  details: { input?: string; expected?: string; output?: string; error?: string }
}

// Classifies one failed submit on the server. Returns null when it couldn't be filed.
export async function recordMistake(username: string, failure: FailureInput): Promise<FiledMistake | null> {
  const live = await fetchLiveContext()
  const code = failure.code || live?.code || ""
  if (!code) return null
  const { input, expected, output, error } = failure.details || {}
  const res = await fetch(`${API_BASE_URL}/api/mistakes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username,
      slug: failure.slug,
      title: failure.title || live?.title || "",
      description: live?.description || "",
      verdict: failure.verdict,
      code,
      lang: failure.lang,
      details: { input, expected, output, error }
    })
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`)
  return data.filed
}

export async function fetchMistakeProfile(username: string, days = 90): Promise<MistakeProfile> {
  const res = await fetch(`${API_BASE_URL}/api/mistakes/${encodeURIComponent(username)}/profile?days=${days}`)
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`)
  return data
}

const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"]
  const v = n % 100
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`
}

// "Filed as Edge case on empty input. That's your 4th edge case."
export function filedSummary(f: FiledMistake): string {
  const what = f.triggerLabel ? `${f.categoryLabel} on ${f.triggerLabel}` : f.categoryLabel
  const count = f.categoryCount > 1 ? ` That's your ${ordinal(f.categoryCount)} ${f.categoryLabel.toLowerCase()}.` : ""
  return `Filed as ${what}.${count}`
}
