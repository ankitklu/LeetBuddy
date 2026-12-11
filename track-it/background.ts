// Relays messages between the LeetCode content script and the side panel.
// chrome.runtime.sendMessage rejects when no side panel is open to receive it;
// swallow that so the service worker doesn't log uncaught errors.
const relay = (msg: unknown) => {
  chrome.runtime.sendMessage(msg).catch(() => {})
}

// Open the side panel when the toolbar icon is clicked.
chrome.sidePanel
  ?.setPanelBehavior({ openPanelOnActionClick: true })
  .catch((err) => console.error("Failed to set side panel behavior:", err))

chrome.runtime.onMessage.addListener((msg) => {
  switch (msg?.type) {
    case "QUESTION_INFO":
    case "VERDICT":
    case "OPEN_AI_TAB":
    case "BUTTON_CLICKED":
      relay(msg)
      break

    case "APPLY_CODE":
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tabId = tabs[0]?.id
        if (tabId) {
          chrome.tabs
            .sendMessage(tabId, { type: "APPLY_CODE", code: msg.code })
            .catch(() => {})
        }
      })
      break
  }
})
