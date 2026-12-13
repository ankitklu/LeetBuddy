import type { PlasmoCSConfig } from "plasmo"
import React from "react"
import { createRoot } from "react-dom/client"
import HelpButton from "./components/HelpButton"
import { getProblemContext, getProblemSlug } from "~lib/leetcode"

export const config: PlasmoCSConfig = {
  matches: ["https://leetcode.com/*"],
  run_at: "document_end"
}

console.log("Content script loaded.....") 

// ---- Inject verdict hook ----
const script = document.createElement("script")
script.src = chrome.runtime.getURL("inject-fetch.js")
document.documentElement.appendChild(script)
script.remove()
 
// Listen for verdicts 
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
    chrome.runtime.sendMessage({ type: "QUESTION_INFO", title, slug: getProblemSlug() })
  }
}

sendQuestionInfo()

// ---- Watch DOM for changes ----
const observer = new MutationObserver(() => {
  const title = document.querySelector("div.text-title-large")?.textContent?.trim()
  if (title) {
    chrome.runtime.sendMessage({ type: "QUESTION_INFO", title, slug: getProblemSlug() })
  }

  injectHelpButton()
})

observer.observe(document.body, { childList: true, subtree: true })

// ---- Inject Help Button beside Save ----
function injectHelpButton() {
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

    console.log("React HelpButton injected beside Save")
  }
}

// ---- Side panel asks for the current problem (used by the hint ladder) ----
chrome.runtime.onMessage.addListener((msg: any, _sender, sendResponse) => {
  if (msg?.type === "GET_PROBLEM_CONTEXT") {
    sendResponse(getProblemContext())
  }
})

// ---- Listen for APPLY_CODE messages ----
chrome.runtime.onMessage.addListener((msg: any) => {
  if (msg.type === "APPLY_CODE") {
    console.log("Content script received APPLY_CODE:", msg.code)

    try { 
      const monaco = (window as any).monaco
      if (monaco?.editor) {
        // 1. Try to get active editor instance
        const editors =
          monaco.editor.getEditors?.() || // some versions expose getEditors
          (monaco.editor.getModels ? [monaco.editor.getModels()[0]] : [])

        if (editors && editors.length > 0) {
          const editor = editors[0]

          if (editor.setValue) {
            editor.setValue(msg.code)
            console.log("Code applied via monaco editor instance")
          } else if (editor.getValue && editor.setValue) {
            editor.setValue(msg.code)
            console.log("Code applied via monaco model")
          }
          return
        }
      }

      // 2. Fallback: simulate paste into hidden textarea
      const textarea = document.querySelector(
        '.view-lines textarea'
      ) as HTMLTextAreaElement
      if (textarea) {
        textarea.value = msg.code
        textarea.dispatchEvent(new Event("input", { bubbles: true }))
        textarea.focus()
        console.log("Code applied via textarea fallback") 
        return
      }

      console.warn("Could not find editor or textarea to insert code")
    } catch (err) {
      console.error("Failed to insert code", err)
    } 
  } 
})
 
function listenForButtonClicks() {
  document.addEventListener("click", (e) => {
    const target = e.target as HTMLElement
    if (!target) return

    // Check for Submit button 
    if (
      target.textContent?.trim() === "Submit" ||
      target.textContent?.trim() === "Run"
    ) {
      chrome.runtime.sendMessage({
        type: "BUTTON_CLICKED",
        button: target.textContent?.trim()
      })
      console.log("button clicked:", target.textContent?.trim())
    }
  }, true)
}

listenForButtonClicks()

// Function to get current code from Monaco editor
// ---- Get code from Monaco Editor ----
function getCurrentCode(): string {
  try {
    const monaco = (window as any).monaco;
    if (monaco?.editor) {
      // ✅ Try to get the active editor instance
      const activeEditor = monaco.editor.getEditors
        ? monaco.editor.getEditors()[0]
        : monaco.editor.getModels
        ? monaco.editor.getModels()[0]
        : null;

      if (activeEditor) {
        // If it's an editor instance
        if (typeof activeEditor.getValue === "function") {
          return activeEditor.getValue();
        }

        // If it's a model object
        if (typeof activeEditor.getValue === "function") {
          return activeEditor.getValue();
        }
      }
    }

    // ---- Fallback: try textarea for some LeetCode setups ----
    const textarea = document.querySelector(
      '.view-lines textarea, textarea.inputarea'
    ) as HTMLTextAreaElement;
    if (textarea && textarea.value) return textarea.value;

    // ---- Fallback: scan for .view-lines text ----
    const lines = document.querySelectorAll(".view-lines span");
    if (lines.length > 0) {
      return Array.from(lines)
        .map((el) => (el.textContent || "").trim())
        .join("\n");
    }
  } catch (err) {
    console.error("❌ Failed to extract code:", err);
  }

  return "";
}

window.addEventListener("leetcode-verdict", (event: any) => {
  const detail = event.detail;
  const code = getCurrentCode();

  chrome.runtime.sendMessage({
    type: "VERDICT",
    source: detail.source,
    verdict: detail.verdict,
    attempts: detail.attempts,
    raw: detail.data,
    code, // 💡 Code content captured here
  });

  console.log("📤 Sent VERDICT with code:", code.slice(0, 100) + "...");
}); 

