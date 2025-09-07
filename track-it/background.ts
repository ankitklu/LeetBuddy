chrome.runtime.onMessage.addListener((msg, sender) => {
  console.log("📩 Background got:", msg)

  if (msg.type === "QUESTION_INFO" || msg.type === "VERDICT") {
    chrome.runtime.sendMessage(msg)
  }
})
  