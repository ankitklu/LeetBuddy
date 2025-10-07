chrome.runtime.onMessage.addListener((msg, sender) => {
  // console.log("Background got:", msg)

  if (
    msg.type === "QUESTION_INFO" ||
    msg.type === "VERDICT" ||
    msg.type === "OPEN_AI_TAB"
  ) {
    chrome.runtime.sendMessage(msg)
  }

  if (msg.type === "APPLY_CODE") {
    // console.log("📤 Forwarding APPLY_CODE to active tab")

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]?.id) {
        chrome.tabs.sendMessage(tabs[0].id, {
          type: "APPLY_CODE",
          code: msg.code,
        })
      }
    })

    if(msg.type === "BUTTON_CLICKED") {
      chrome.runtime.sendMessage(msg)
    }
  }
  if (msg.type === "VERDICT") {
    chrome.runtime.sendMessage({
      ...msg,
      code: msg.code // Ensure code is passed through
    });
  }
})
