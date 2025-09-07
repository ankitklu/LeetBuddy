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

// Watch DOM for changes (for question title + overlay injection)
const observer = new MutationObserver(() => {
  const title = document.querySelector("div.text-title-large")?.textContent?.trim()
  if (title) {
    chrome.runtime.sendMessage({ type: "QUESTION_INFO", title })
  }

  injectHelpButton()   // 👈 call our overlay injector whenever DOM updates
})

observer.observe(document.body, { childList: true, subtree: true })

// ---- Inject Help Button beside Save ----
function injectHelpButton() {
  console.log("🔍 Looking to inject Help in Coding button...")
  // Try to find Save button inside the editor toolbar
  const saveBtn = Array.from(document.querySelectorAll("div"))
    .find((el) => el.textContent?.trim() === "Saved")

  if (saveBtn && !document.getElementById("help-in-coding")) {
    const helpDiv = document.createElement("div")
    helpDiv.id = "help-in-coding"
    helpDiv.innerText = "💡 Help in Coding"
    helpDiv.style.marginLeft = "10px"
    helpDiv.style.padding = "4px 8px"
    helpDiv.style.border = "1px solid #ccc"
    helpDiv.style.borderRadius = "6px"
    helpDiv.style.cursor = "pointer"
    helpDiv.style.fontSize = "13px"
    helpDiv.style.background = "black"

    helpDiv.onclick = () => {
      alert("Helper overlay clicked 🚀")
    }

    saveBtn.parentElement?.appendChild(helpDiv)
    console.log("✅ Help in Coding injected beside Save")
  }
}
