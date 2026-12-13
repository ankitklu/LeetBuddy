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

export function getProblemContext(): ProblemContext {
  let description =
    document.querySelector("div[data-track-load='description_content']")?.textContent?.trim() || ""
  if (!description) {
    description = document.querySelector("#qd-content article")?.textContent?.trim() || ""
  }

  // The content script cannot reach Monaco's API (isolated world), so read the rendered lines.
  const lines = document.querySelector(".monaco-editor .view-lines") as HTMLElement | null
  const textarea = document.querySelector(".monaco-editor textarea") as HTMLTextAreaElement | null
  const code = lines?.innerText?.replace(/ /g, " ") || textarea?.value || ""

  return { slug: getProblemSlug(), title: getProblemTitle(), description, code }
}
