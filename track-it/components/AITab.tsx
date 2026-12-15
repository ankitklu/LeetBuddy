import React, { useState, useEffect, useRef } from "react"
import { API_BASE_URL } from "~lib/api"
import HintLadder, { type HintProblem } from "~components/HintLadder"
import { Send, Copy, Check, Sparkles, Brain, Zap, Code, MessageSquare, Loader2 } from "lucide-react"

type AITabProps = {
  description: string
  code: string
  username?: string
  problem: HintProblem
}

interface Message {
  id: string
  role: "user" | "assistant"
  content: string
  timestamp: Date
}

export default function AITab({ description, code, username, problem }: AITabProps) {
  const [messages, setMessages] = useState<Message[]>([])
  const [inputMessage, setInputMessage] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // Extract code blocks from message
  const extractCode = (text: string): string => {
    // Try to find code blocks in markdown format
    const codeBlockRegex = /```[\s\S]*?```/g
    const matches = text.match(codeBlockRegex)
    if (matches && matches.length > 0) {
      // Extract the largest code block
      return matches.map(m => m.replace(/```[\w]*\n?/g, "").replace(/```/g, "")).join("\n\n")
    }
    return ""
  }

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])

  // Initialize with welcome message if no messages
  useEffect(() => {
    if (messages.length === 0) {
      setMessages([{
        id: "welcome",
        role: "assistant",
        content: "👋 Hi! I'm your AI coding assistant. I can help you understand concepts, debug your code, explain algorithms, and guide you through LeetCode problems. However, I won't provide complete code solutions - my goal is to help you learn!\n\nYou can ask me:\n• How to approach a problem\n• Why your code isn't working\n• Explanation of algorithms\n• Time/space complexity analysis\n• Code review and suggestions\n\nWhat would you like help with?",
        timestamp: new Date()
      }])
    }
  }, [])

  const handleSend = async () => {
    if (!inputMessage.trim() || isLoading) return

    const userMessage: Message = {
      id: Date.now().toString(),
      role: "user",
      content: inputMessage.trim(),
      timestamp: new Date()
    }

    setMessages(prev => [...prev, userMessage])
    setInputMessage("")
    setIsLoading(true)

    try {
      // Extract code from message if present
      const extractedCode = extractCode(userMessage.content)
      const codeToSend = extractedCode || code || ""

      const response = await fetch(`${API_BASE_URL}/api/ai-assistant`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMessage.content,
          code: codeToSend,
          description: description || ""
        })
      })

      if (!response.ok) {
        throw new Error("Failed to get AI response")
      }

      const data = await response.json()
      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: data.answer || "I couldn't generate a response. Please try again.",
        timestamp: new Date()
      }

      setMessages(prev => [...prev, assistantMessage])
    } catch (error) {
      console.error("AI Assistant error:", error)
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: "❌ Sorry, I encountered an error. Please try again or check your connection.",
        timestamp: new Date()
      }
      setMessages(prev => [...prev, errorMessage])
    } finally {
      setIsLoading(false)
      inputRef.current?.focus()
    }
  }

  const handleKeyPress = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleCopy = async (content: string, messageId: string) => {
    try {
      await navigator.clipboard.writeText(content)
      setCopiedId(messageId)
      setTimeout(() => setCopiedId(null), 2000)
    } catch (err) {
      console.error("Copy failed:", err)
    }
  }

  const formatMessage = (content: string) => {
    // Simple markdown-like formatting
    return content
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/`(.*?)`/g, '<code class="bg-gray-700/50 px-1 py-0.5 rounded text-cyan-300">$1</code>')
      .replace(/```([\s\S]*?)```/g, '<pre class="bg-gray-800/50 p-2 rounded my-2 overflow-x-auto"><code>$1</code></pre>')
      .replace(/\n/g, '<br />')
  }

  return (
    <div className="relative rounded-2xl border border-purple-500/20 bg-gradient-to-br from-gray-900 via-purple-900/10 to-blue-900/10 backdrop-blur-sm p-2 min-h-[82vh] shadow-2xl w-full overflow-hidden flex flex-col">
      {/* Animated background gradient */}
      <div className="absolute inset-0 bg-gradient-to-r from-purple-600/5 via-blue-600/5 to-cyan-600/5 animate-pulse rounded-2xl"></div>
      
      {/* Floating particles */}
      <div className="absolute inset-0 overflow-hidden rounded-2xl pointer-events-none">
        {[...Array(10)].map((_, i) => (
          <div
            key={i}
            className="absolute w-1 h-1 bg-purple-400/20 rounded-full animate-ping"
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              animationDelay: `${Math.random() * 3}s`,
              animationDuration: `${2 + Math.random() * 2}s`
            }}
          ></div>
        ))}
      </div>

      {/* Header */}
      <div className="relative z-10 flex items-center gap-3 mb-4 pb-4 border-b border-purple-500/20">
        <div className="relative">
          <Brain className="text-cyan-400 w-6 h-6" />
          <div className="absolute -top-1 -right-1 w-3 h-3 bg-green-400 rounded-full animate-pulse"></div>
        </div>
        <h3 className="text-lg font-bold bg-gradient-to-r from-cyan-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
          AI Assistant
        </h3>
        <div className="flex items-center gap-1 ml-auto">
          <Sparkles className="text-yellow-400 w-4 h-4" />
          <span className="text-xs text-purple-300">Learning Mode</span>
        </div>
      </div>

      <HintLadder username={username} problem={problem} />

      {/* Messages area */}
      <div className="relative z-10 flex-1 overflow-y-auto space-y-4 mb-4 pr-2 custom-scrollbar">
        {messages.map((message) => (
          <div
            key={message.id}
            className={`flex gap-3 ${message.role === "user" ? "justify-end" : "justify-start"}`}
          >
            {message.role === "assistant" && (
              <div className="flex-shrink-0 w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-cyan-500 flex items-center justify-center">
                <Brain className="text-white w-4 h-4" />
              </div>
            )}
            
            <div
              className={`max-w-[80%] rounded-lg p-3 ${
                message.role === "user"
                  ? "bg-gradient-to-r from-purple-600/80 to-blue-600/80 text-white"
                  : "bg-gray-800/60 text-gray-100 border border-purple-500/20"
              }`}
            >
              <div
                className="text-sm leading-relaxed"
                dangerouslySetInnerHTML={{ __html: formatMessage(message.content) }}
              />
              
              {message.role === "assistant" && (
                <button
                  onClick={() => handleCopy(message.content, message.id)}
                  className="mt-2 text-xs text-gray-400 hover:text-cyan-400 transition-colors flex items-center gap-1"
                >
                  {copiedId === message.id ? (
                    <>
                      <Check size={12} />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy size={12} />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {message.role === "user" && (
              <div className="flex-shrink-0 w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center">
                <MessageSquare className="text-white w-4 h-4" />
              </div>
            )}
          </div>
        ))}

        {isLoading && (
          <div className="flex gap-3 justify-start">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-cyan-500 flex items-center justify-center">
              <Brain className="text-white w-4 h-4" />
            </div>
            <div className="bg-gray-800/60 text-gray-100 border border-purple-500/20 rounded-lg p-3">
              <div className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-purple-400" />
                <span className="text-sm text-gray-400">Thinking...</span>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input area */}
      <div className="relative z-10 border-t border-purple-500/20 pt-4">
        <div className="flex gap-2 items-end">
          <div className="flex-1 relative">
            <textarea
              ref={inputRef}
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Ask me anything about your code or the problem... (Shift+Enter for new line)"
              className="w-full bg-gray-800/60 border border-purple-500/30 rounded-lg px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:border-purple-500/50 focus:ring-2 focus:ring-purple-500/20 resize-none"
              rows={1}
              style={{ minHeight: "48px", maxHeight: "120px" }}
              disabled={isLoading}
            />
            {(description || code) && (
              <div className="absolute top-2 right-2 text-xs text-gray-500">
                
              </div>
            )}
          </div>
          <button
            onClick={handleSend}
            disabled={!inputMessage.trim() || isLoading}
            className="bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 disabled:from-gray-700 disabled:to-gray-700 disabled:cursor-not-allowed text-white px-6 py-3 rounded-lg transition-all duration-300 transform hover:scale-105 hover:shadow-lg hover:shadow-purple-500/25 flex items-center gap-2"
          >
            {isLoading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <>
                <Send className="w-5 h-5" />
                <span className="hidden sm:inline">Send</span>
              </>
            )}
          </button>
        </div>
        <p className="text-xs text-gray-500 mt-2 px-1">
          💡 Tip: I'll help you understand and debug, but I won't write complete solutions. Learning is the goal!
        </p>
      </div>
    </div>
  )
}
