import { useState } from "react"
import { LogIn } from "lucide-react"
import "../style.css"

type Props = {
  onLogin?: () => void
}

export default function LeetCodeLogin({ onLogin }: Props) {
  const [loading, setLoading] = useState(false)

  const handleLogin = () => {
    setLoading(true)
    if (onLogin) {
      onLogin()
    } else {
      const loginUrl = "https://leetcode.com/accounts/login/"
      if (typeof chrome !== "undefined" && chrome.tabs) {
        chrome.tabs.create({ url: loginUrl })
      } else {
        window.open(loginUrl, "_blank")
      }
    }
    setTimeout(() => setLoading(false), 2000)
  }

  return (
    <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-[#0f0f0f] via-[#1a1a1a] to-[#2a2a2a] text-white px-4">
      <div className="w-full max-w-md bg-[#2a2a2a]/90 backdrop-blur-md border border-gray-700 shadow-2xl rounded-2xl p-8">
        <div className="text-center">
          <h1 className="text-3xl font-extrabold text-yellow-400 drop-shadow-md">LeetCode Tracker</h1>
          <p className="text-gray-400 mt-2 text-sm">Track your coding journey with ease</p>
        </div>

        <div className="flex flex-col gap-4 mt-8">
          <button
            onClick={handleLogin}
            disabled={loading}
            className="w-full bg-yellow-400 hover:bg-yellow-500 text-black font-semibold rounded-xl py-4 text-lg flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed transition-transform duration-200 ease-out hover:shadow-[0_0_15px_rgba(251,191,36,0.6)] hover:scale-[1.02] active:scale-95"
          >
            <LogIn size={22} />
            {loading ? "Redirecting..." : "Login with LeetCode"}
          </button>
        </div>
      </div>
    </div>
  )
}


