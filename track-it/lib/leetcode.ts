// Helpers that read the current LeetCode problem page. Only usable in the content script.

export type ProblemContext = {
  slug: string
  title: string
  description: string
  code: string
}

export function getProblemSlug(pathname = window.location.pathname): string {
  const match = pathname.match(/^\/problems\/([a-z0-9-]+)/i)
  return match ? match[1].toLowerCase() : ""
}

export function getProblemTitle(): string {
  return document.querySelector("div.text-title-large")?.textContent?.trim() || ""
}

// textContent turns "10<sup>5</sup>" into "105", which breaks constraints. Keep it as "10^5".
function readDescription(el: Element | null): string {
  if (!el) return ""
  const clone = el.cloneNode(true) as HTMLElement
  clone.querySelectorAll("sup").forEach((sup) => sup.replaceWith(`^${sup.textContent ?? ""}`))
  clone.querySelectorAll("p, li, pre, br").forEach((node) => node.after("\n"))
  return (clone.textContent || "").replace(/\n{3,}/g, "\n\n").trim()
}

export function getProblemContext(): ProblemContext {
  let description = readDescription(document.querySelector("div[data-track-load='description_content']"))
  if (!description) {
    description = readDescription(document.querySelector("#qd-content article"))
  }

  // The content script cannot reach Monaco's API (isolated world), so read the rendered lines.
  const lines = document.querySelector(".monaco-editor .view-lines") as HTMLElement | null
  const textarea = document.querySelector(".monaco-editor textarea") as HTMLTextAreaElement | null
  const code = lines?.innerText?.replace(/ /g, " ") || textarea?.value || ""

  return { slug: getProblemSlug(), title: getProblemTitle(), description, code }
}
