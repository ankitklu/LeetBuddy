import { useState, useRef, useEffect } from "react"
import { createPortal } from "react-dom"
import { ChevronRight, ChevronDown } from "lucide-react"

function getQuestionContext() {
  let desc = ""

  const descEl = document.querySelector("div[data-track-load='description_content']")
  if (descEl) {
    desc = descEl.textContent?.trim() || ""
  }

  if (!desc) {
    const article = document.querySelector("#qd-content article")
    if (article) {
      desc = article.textContent?.trim() || ""
    }
  }

  let code = ""
  const codeEditor = document.querySelector(".monaco-editor textarea") as HTMLTextAreaElement
  if (codeEditor) {
    code = codeEditor.value
  }

  console.log("Extracted description:", desc.slice(0, 200))
  console.log("Extracted code:", code.slice(0, 100))

  return { description: desc, code }
}





export default function HelpButton() {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState({ top: 0, left: 0 })
  const btnRef = useRef<HTMLDivElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect()
      setPos({ top: rect.bottom + window.scrollY + 4, left: rect.left })
    }
  }, [open])


  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node) &&
        btnRef.current &&
        !btnRef.current.contains(e.target as Node)
      ) {
        setOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => {
      document.removeEventListener("mousedown", handleClickOutside)
    }
  }, [])

  const dropdown = (
    <div
      ref={dropdownRef}
      className="fixed w-64 rounded-lg shadow-lg 
                 bg-black text-white border border-gray-700 p-2 z-[9999]"
      style={{ top: pos.top, left: pos.left }}
    >
      <button className="w-full text-left px-3 py-2 rounded-md hover:bg-gray-800 text-sm transition">
        ⚡ Analyse Time & Space Complexity
      </button>
      <button className="w-full text-left px-3 py-2 rounded-md hover:bg-gray-800 text-sm transition">
        🔧 Optimize It
      </button>
      <button
        className="w-full text-left px-3 py-2 rounded-md hover:bg-gray-800 text-sm transition"
        onClick={() => {
          const detail = getQuestionContext()
          chrome.runtime.sendMessage({
            type: "OPEN_AI_TAB",
            ...detail
          })
          setOpen(false)
        }}

      >
        🤖 Ask AI
      </button>
    </div>
  )

  return (
    <div ref={btnRef} className="relative inline-block ml-1">
      {/* Button with arrow inside */}
      <div
        className="flex items-center gap-2 px-3 py-1 rounded-md text-sm cursor-pointer
                   bg-black text-white font-medium hover:bg-gray-800 transition"
        onClick={() => setOpen((prev) => !prev)}
      >
        💡 Help in Coding
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
      </div>

      {/* Portal renders dropdown outside of toolbar */}
      {open && createPortal(dropdown, document.body)}
    </div>
  )
}
