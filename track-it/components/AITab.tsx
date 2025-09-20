import React, { useState, useEffect, useRef } from "react"
import { Copy, Check, Play, Sparkles, Brain, Zap, Code, FileText } from "lucide-react"

type AITabProps = {
  description: string
  code: string
  aiAnswer: string
}

export default function AITab({ description, code, aiAnswer }: AITabProps) {
  const [copied, setCopied] = useState(false)
  const [displayedText, setDisplayedText] = useState("")
  const [isTyping, setIsTyping] = useState(false)
  const [showCursor, setShowCursor] = useState(true)
  const typewriterRef = useRef<ReturnType<typeof setTimeout>>()
const cursorRef = useRef<ReturnType<typeof setTimeout>>()


  // Improved syntax highlighting function
  const highlightSyntax = (code: string) => {
    // Escape HTML first
    let highlighted = code
      .replace(/&/g, '&amp')
      .replace(/</g, '&lt')
      .replace(/>/g, '&gt')
    
    return highlighted
      // Comments (do this early to avoid interfering with other patterns)
      .replace(/(\/\/.*$)/gm, '<span class="text-gray-400 italic">$1</span>')
      .replace(/(\/\*[\s\S]*?\*\/)/g, '<span class="text-gray-400 italic">$1</span>')
      
      // Strings (handle all quote types)
      .replace(/(['"`])((?:\\.|(?!\1)[^\\])*)\1/g, '<span class="text-green-300">$1$2$1</span>')
      
      // TypeScript/JavaScript Keywords
      .replace(/\b(function|const|let|var|if|else|for|while|return|import|export|class|extends|async|await|try|catch|throw|new|this|super|static|public|private|protected|interface|type|enum|namespace|declare|readonly|keyof|typeof|in|of)\b/g, '<span class="text-purple ">$1</span>')
      
      // Built-in types and common types
      .replace(/\b(string|number|boolean|object|Array|Promise|void|null|undefined|any|unknown|Date|RegExp|Error|Map|Set|WeakMap|WeakSet|Symbol|BigInt|Function|Object|Number|String|Boolean)\b/g, '<span class="text-blue-400">$1</span>')
      
      // Generic type parameters (like ReturnType&lt;typeof setTimeout&gt;)
      .replace(/\b([A-Z][a-zA-Z]*Type|ReturnType|Parameters|Partial|Required|Readonly|Record|Pick|Omit|Exclude|Extract|NonNullable|ConstructorParameters|InstanceType)\b/g, '<span class="text-teal-400">$1</span>')
      
      // Numbers
      .replace(/\b(\d+\.?\d*)\b/g, '<span class="text-yellow-400">$1</span>')
      
      // Function calls and method names
      .replace(/\b([a-zA-Z_$][a-zA-Z0-9_$]*)\s*(?=\()/g, '<span class="text-yellow-300">$1</span>')
      
      // Properties and methods after dots
      .replace(/\.([a-zA-Z_$][a-zA-Z0-9_$]*)/g, '.<span class="text-cyan-300">$1</span>')
      
      // JSX tags
      .replace(/(&lt;\/?)([A-Z][a-zA-Z0-9]*)/g, '$1<span class="text-red-400">$2</span>')
      
      // Operators (be more specific to avoid conflicts)
      .replace(/(\s)([\+\-\*\/%=!<>&|\^~?]+)(\s)/g, '$1<span class="text-cyan-400">$2</span>$3')
      .replace(/([:;,])/g, '<span class="text-gray-300">$1</span>')
      
      // Brackets and parentheses
      .replace(/([{}[\]()])/g, '<span class="text-pink-400">$1</span>')
      
      // Angle brackets for generics
      .replace(/(&lt;|&gt;)/g, '<span class="text-orange-400">$1</span>')
  }

  // Typewriter effect with syntax highlighting
  useEffect(() => {
    if (aiAnswer && aiAnswer !== displayedText) {
      setIsTyping(true)
      setDisplayedText("")
      let index = 0
      
      const typeText = () => {
        if (index < aiAnswer.length) {
          setDisplayedText(aiAnswer.slice(0, index + 1))
          index++
          typewriterRef.current = setTimeout(typeText, 20 + Math.random() * 30) // Variable speed for realism
        } else {
          setIsTyping(false)
        }
      }
      
      // Start typing after a brief delay
      setTimeout(typeText, 500)
    }

    return () => {
      if (typewriterRef.current) {
        clearTimeout(typewriterRef.current)
      }
    }
  }, [aiAnswer])

  // Cursor blinking effect
  useEffect(() => {
    const blinkCursor = () => {
      setShowCursor(prev => !prev)
    }
    
    cursorRef.current = setInterval(blinkCursor, 500)
    
    return () => {
      if (cursorRef.current) {
        clearInterval(cursorRef.current)
      }
    }
  }, [])

  const handleCopy = async () => {
    if (displayedText) {
      try {
        await navigator.clipboard.writeText(displayedText)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      } catch (err) {
        console.error("Clipboard API failed, falling back", err)
        const textarea = document.createElement("textarea")
        textarea.value = displayedText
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
    if (!displayedText) return
    // Simulate chrome extension message
    console.log("Applying code:", displayedText)
  }

  return (
    <div className="relative rounded-2xl border border-purple-500/20 bg-gradient-to-br from-gray-900 via-purple-900/10 to-blue-900/10 backdrop-blur-sm p-2 min-h-[82vh] shadow-2xl w-full overflow-hidden">
      {/* Animated background gradient */}
      <div className="absolute inset-0 bg-gradient-to-r from-purple-600/5 via-blue-600/5 to-cyan-600/5 animate-pulse rounded-2xl"></div>
      
      {/* Floating particles */}
      <div className="absolute inset-0 overflow-hidden rounded-2xl">
        {[...Array(15)].map((_, i) => (
          <div
            key={i}
            className="absolute w-1 h-1 bg-purple-400/30 rounded-full animate-ping"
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
      <div className="relative z-10 flex items-center gap-3 mb-6">
        <div className="relative">
          <Brain className="text-cyan-400 w-6 h-6" />
          <div className="absolute -top-1 -right-1 w-3 h-3 bg-green-400 rounded-full animate-pulse"></div>
        </div>
        <h3 className="text-lg font-bold bg-gradient-to-r from-cyan-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
          AI Assistant
        </h3>
        <div className="flex items-center gap-1 ml-auto">
          <Sparkles className="text-yellow-400 w-4 h-4 animate-spin" />
          <span className="text-xs text-purple-300">Neural Network Active</span>
        </div>
      </div>

      {/* Status bar */}
      <div className="relative z-10 flex items-center gap-2 mb-4 p-3 rounded-lg bg-black/30 border border-purple-500/20">
        <div className="flex items-center gap-2">
          {isTyping ? (
            <>
              <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
              <span className="text-sm text-green-400">Generating response...</span>
              <Zap className="text-yellow-400 w-4 h-4 animate-bounce" />
            </>
          ) : displayedText ? (
            <>
              <div className="w-2 h-2 bg-blue-400 rounded-full"></div>
              <span className="text-sm text-blue-400">Response complete</span>
              <Check className="text-green-400 w-4 h-4" />
            </>
          ) : (
            <>
              <div className="w-2 h-2 bg-gray-400 rounded-full animate-pulse"></div>
              <span className="text-sm text-gray-400">Waiting for input...</span>
            </>
          )}
        </div>
      </div>

      {/* Code output area */}
      <div className="relative z-10 mb-6">
        <div className="relative bg-black/50 rounded-xl border border-cyan-500/20 shadow-2xl overflow-hidden">
          {/* Terminal header */}
          <div className="flex items-center justify-between px-4 py-2 bg-gray-800/80 border-b border-gray-700">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-red-500 rounded-full"></div>
              <div className="w-3 h-3 bg-yellow-500 rounded-full"></div>
              <div className="w-3 h-3 bg-green-500 rounded-full"></div>
            </div>
            <div className="flex items-center gap-2">
              <div className="text-xs text-gray-400 bg-gray-700/50 px-2 py-1 rounded">
                TypeScript
              </div>
              <Code className="text-cyan-400 w-4 h-4" />
              <span className="text-xs text-gray-300">AI_Response.tsx</span>
            </div>
          </div>
          
          {/* Content area */}
          <div className="p-4 min-h-[300px] relative">
            <div className="flex items-start gap-3">
              {/* Line numbers */}
              <div className="text-gray-500 text-sm font-mono leading-relaxed select-none">
                {displayedText && displayedText.split('\n').map((_, i) => (
                  <div key={i} className="text-right min-w-[2rem] pr-2 border-r border-gray-700/50">
                    {i + 1}
                  </div>
                ))}
                {!displayedText && <div className="text-right min-w-[2rem] pr-2 border-r border-gray-700/50">1</div>}
              </div>
              
              {/* Code content */}
              <div className="flex-1">
                <pre className="text-sm font-mono leading-relaxed whitespace-pre-wrap">
                  {displayedText ? (
                    <div 
                      dangerouslySetInnerHTML={{ 
                        __html: highlightSyntax(displayedText) 
                      }}
                    />
                  ) : (
                    <span className="text-gray-500 italic">// Waiting for AI response...</span>
                  )}
                  {(isTyping || !displayedText) && (
                    <span className={`inline-block w-2 h-5 bg-cyan-400 ml-1 ${showCursor ? 'opacity-100' : 'opacity-0'} transition-opacity duration-100 shadow-lg shadow-cyan-400/50`}></span>
                  )}
                </pre>
              </div>
            </div>
            
            {/* Glowing effect while typing */}
            {isTyping && (
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-green-400/5 to-transparent animate-pulse pointer-events-none"></div>
            )}
          </div>
          
          {/* Copy button */}
          {displayedText && !isTyping && (
            <button
              onClick={handleCopy}
              className="absolute top-12 right-4 group bg-gray-800/80 hover:bg-gray-700/80 text-white px-3 py-2 rounded-lg text-xs flex items-center gap-2 transition-all duration-200 border border-gray-600/50 hover:border-cyan-400/50 backdrop-blur-sm"
            >
              {copied ? (
                <>
                  <Check size={14} className="text-green-400" />
                  <span className="text-green-400">Copied!</span>
                </>
              ) : (
                <>
                  <Copy size={14} className="group-hover:text-cyan-400 transition-colors" />
                  <span className="group-hover:text-cyan-400 transition-colors">Copy</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Action buttons */}
      {displayedText && !isTyping && (
        <div className="relative z-10 flex gap-3">
          <button
            onClick={handleApply}
            className="group flex items-center gap-3 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white font-semibold px-6 py-3 rounded-xl transition-all duration-300 transform hover:scale-105 hover:shadow-lg hover:shadow-purple-500/25"
          >
            <Play size={18} className="group-hover:animate-pulse" />
            <span>Apply Code</span>
            <div className="absolute inset-0 bg-gradient-to-r from-purple-600/20 to-blue-600/20 rounded-xl blur-xl group-hover:blur-lg transition-all duration-300 -z-10"></div>
          </button>
          
          <button
            onClick={() => {
              // Simulate regeneration
              setDisplayedText("")
              setIsTyping(true)
              setTimeout(() => {
                setDisplayedText(aiAnswer)
                setIsTyping(false)
              }, 2000)
            }}
            className="group flex items-center gap-3 bg-gradient-to-r from-cyan-600/20 to-purple-600/20 hover:from-cyan-600/30 hover:to-purple-600/30 border border-cyan-500/30 text-cyan  px-6 py-3 rounded-xl transition-all duration-300 backdrop-blur-sm"
          >
            <Sparkles size={18} className="group-hover:animate-spin" />
            <span>Regenerate</span>
          </button>
        </div>
      )}

      {/* Progress indicator */}
      {isTyping && (
        <div className="relative z-10 mt-4">
          <div className="flex items-center gap-2 text-xs text-purple-300">
            <div className="flex gap-1">
              {[...Array(3)].map((_, i) => (
                <div
                  key={i}
                  className="w-2 h-2 bg-purple-400 rounded-full animate-pulse"
                  style={{ animationDelay: `${i * 0.2}s` }}
                ></div>
              ))}
            </div>
            <span>AI is thinking...</span>
          </div>
          <div className="w-full bg-gray-800 rounded-full h-1 mt-2 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-purple-500 to-cyan-500 rounded-full animate-pulse"></div>
          </div>
        </div>
      )}
    </div>
  )
}