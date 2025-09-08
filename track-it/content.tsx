import React from "react"
import { createRoot } from "react-dom/client"
import HelpButton from "~components/HelpButton" // adjust path if needed

console.log("✅ Content script loaded")

// ---- Inject verdict hook ----
const script = document.createElement("script")
script.src = chrome.runtime.getURL("inject-fetch.js")
document.documentElement.appendChild(script)
script.remove()

// ---- Listen for verdicts ----
window.addEventListener("leetcode-verdict", (event: any) => {
  const detail = event.detail
  chrome.runtime.sendMessage({
    type: "VERDICT",
    source: detail.source,
    verdict: detail.verdict,
    raw: detail.data
  })
})

// ---- Extract question title ----
function sendQuestionInfo() {
  const title = document.querySelector("div.text-title-large")?.textContent?.trim()
  if (title) {
    chrome.runtime.sendMessage({ type: "QUESTION_INFO", title })
  }
}

sendQuestionInfo()

// ---- Watch DOM for changes ----
const observer = new MutationObserver(() => {
  const title = document.querySelector("div.text-title-large")?.textContent?.trim()
  if (title) {
    chrome.runtime.sendMessage({ type: "QUESTION_INFO", title })
  }

  injectHelpButton()
})

observer.observe(document.body, { childList: true, subtree: true })

// ---- Inject Help Button beside Save ----
function injectHelpButton() {
  console.log("🔍 Looking to inject Help in Coding button...")
  const saveBtn = Array.from(document.querySelectorAll("div")).find(
    (el) => el.textContent?.trim() === "Save" || el.textContent?.trim() === "Saved"
  )

  if (saveBtn && !document.getElementById("help-in-coding")) {
    const mountPoint = document.createElement("div")
    mountPoint.id = "help-in-coding"
    mountPoint.style.display = "inline-block"
    mountPoint.style.position = "relative"

    saveBtn.parentElement?.appendChild(mountPoint)

    const root = createRoot(mountPoint)
    root.render(<HelpButton />)

    console.log("✅ React HelpButton injected beside Save")
  }
}
