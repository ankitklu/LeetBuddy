import React, { useState } from "react"
import { Copy, Check, Play } from "lucide-react"

type AITabProps = {
  description: string
  code: string
  aiAnswer: string
}

export default function AITab({ description, code, aiAnswer }: AITabProps) {
  const [copied, setCopied] = useState(false)
  

  const handleCopy = async () => {
    if (aiAnswer) {
      try {
        await navigator.clipboard.writeText(aiAnswer)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      } catch (err) {
        console.error("❌ Clipboard API failed, falling back", err)
        // fallback
        const textarea = document.createElement("textarea")
        textarea.value = aiAnswer
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand("copy")
        document.body.removeChild(textarea)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }
    }
  }

  const handleApply = () => {
  if (!aiAnswer) return
  chrome.runtime.sendMessage({
    type: "APPLY_CODE",
    code: aiAnswer
  })
}


  return (
    <div className="rounded-xl border border-gray-800 bg-gray-800 p-6 min-h-[82vh] shadow-lg w-full overflow-y-auto">
      <h3 className="text-sm font-semibold text-yellow-400 mb-4">
        🤖 AI Assistant
      </h3>

      <div className="relative mb-4">
        <pre className="bg-black text-green-400 text-xs p-3 rounded-md overflow-x-auto whitespace-pre-wrap">
          {aiAnswer || "// No AI answer generated yet"}
        </pre>

        {/* Copy button */}
        {aiAnswer && (
          <button
            onClick={handleCopy}
            className="absolute top-2 right-2 bg-gray-700 text-white px-2 py-1 rounded hover:bg-gray-600 text-xs flex items-center gap-1"
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? "Copied" : "Copy"}
          </button>
        )}
      </div>

      {/* Apply button */}
      {aiAnswer && (
        <button
          onClick={handleApply}
          className="flex items-center gap-2 bg-yellow-400 text-black font-semibold px-4 py-2 rounded-md hover:bg-yellow-500 transition"
        >
          <Play size={16} /> Apply
        </button>
      )}
    </div>
  )
}
