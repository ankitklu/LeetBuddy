import { useState, useRef, useEffect } from "react"
import { createPortal } from "react-dom"
import { ChevronRight, ChevronDown } from "lucide-react"
import { getProblemContext } from "~lib/leetcode"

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
        Analyse Time & Space Complexity
      </button>
      <button className="w-full text-left px-3 py-2 rounded-md hover:bg-gray-800 text-sm transition">
        Optimize It
      </button>
      <button
        className="w-full text-left px-3 py-2 rounded-md hover:bg-gray-800 text-sm transition"
        onClick={() => {
          chrome.runtime.sendMessage({
            type: "OPEN_AI_TAB",
            ...getProblemContext()
          })
          setOpen(false)
        }}

      >
        💡 Get a hint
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
        🤖 Help in Coding
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
      </div>

      {/* Portal renders dropdown outside of toolbar */}
      {open && createPortal(dropdown, document.body)}
    </div>
  )
}
