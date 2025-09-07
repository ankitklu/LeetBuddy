import React from "react"
import { createRoot } from "react-dom/client"
import HelpButton from "./components/HelpButton"   

function injectHelpButton() {
  // Find the Save div
  const saveDiv = Array.from(document.querySelectorAll("div"))
    .find((el) => el.textContent?.trim() === "Save")

  if (saveDiv && !document.getElementById("help-in-coding")) {
    // Create a mount point
    const mountPoint = document.createElement("div")
    mountPoint.id = "help-in-coding"
    mountPoint.style.display = "inline-block"
    mountPoint.style.position = "relative"

    saveDiv.parentElement?.appendChild(mountPoint)

    // Render React into it
    const root = createRoot(mountPoint)
    root.render(<HelpButton />)

    console.log("✅ React HelpButton injected beside Save")
  }
}
