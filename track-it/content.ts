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

// Run once at start
sendQuestionInfo()

// Watch DOM for changes
const observer = new MutationObserver(() => {
  const title = document.querySelector("div.text-title-large")?.textContent?.trim()
  if (title) {
    chrome.runtime.sendMessage({ type: "QUESTION_INFO", title })
  }
})

observer.observe(document.body, { childList: true, subtree: true })
