import React from "react"

type AITabProps = {
  description: string
  code: string
}

export default function AITab({ description, code }: AITabProps) {
  return (
    <div className="rounded-xl border border-gray-800 bg-gray-800 p-6 min-h-[82vh] shadow-lg w-[100%] overflow-y-auto">
      <h3 className="text-sm font-semibold text-yellow-400 mb-4">
        🤖 AI Assistant
      </h3>

      <h4 className="text-gray-200 font-semibold mb-2">
        📖 Question Description
      </h4>
      <p className="text-gray-300 text-sm whitespace-pre-line mb-4">
        {description || "No description found"}
      </p>

      <h4 className="text-gray-200 font-semibold mb-2">💻 Your Code</h4>
      <pre className="bg-black text-green-400 text-xs p-3 rounded-md overflow-x-auto">
        {code || "// No code found"}
      </pre>
    </div>
  )
}
