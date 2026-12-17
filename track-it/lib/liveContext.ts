// Side-panel helper: ask the active LeetCode tab for the latest problem text and code.
import type { ProblemContext } from "~lib/leetcode"

export async function fetchLiveContext(): Promise<Partial<ProblemContext> | null> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.id || !tab.url?.startsWith("https://leetcode.com/problems/")) return null
    return await chrome.tabs.sendMessage(tab.id, { type: "GET_PROBLEM_CONTEXT" })
  } catch {
    return null
  }
}
