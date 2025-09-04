import { useState, useEffect } from "react"
import LeetCodeLogin from "./components/LeetCodeLogin"
type LeetCodeUser = { username: string; avatar: string; ranking: number }

function IndexSidePanel() {
  const [leetcodeUser, setLeetCodeUser] = useState<LeetCodeUser | null>(null)

  useEffect(() => {
    fetchLeetCodeUser()
  }, [])

  const openLeetCodeLogin = () => {
    const loginUrl = "https://leetcode.com/accounts/login/"
    if (typeof chrome !== "undefined" && chrome.tabs) {
      chrome.tabs.create({ url: loginUrl })
    } else {
      window.open(loginUrl, "_blank")
    }
    checkLoginWithTimeout(20000, 1500)
  }

  const fetchLeetCodeUser = async (): Promise<LeetCodeUser | null> => {
    try {
      // First, get current username from LeetCode REST API
      const meResp = await fetch("https://leetcode.com/api/problems/algorithms/", {
        credentials: "include"
      })
      if (!meResp.ok) return null
      const meJson = await meResp.json()
      const username = meJson?.user_name || meJson?.userName || meJson?.username
      if (!username) return null

      // Then fetch profile details via GraphQL using the username
      const resp = await fetch("https://leetcode.com/graphql", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          query: `
            query getUser($username: String!) {
              matchedUser(username: $username) {
                username
                profile { userAvatar ranking }
              }
            }
          `,
          variables: { username }
        })
      })
      if (!resp.ok) return null
      const json = await resp.json()
      const user = json?.data?.matchedUser
      if (user) {
        const formatted: LeetCodeUser = {
          username: user.username,
          avatar: user.profile?.userAvatar ?? "",
          ranking: user.profile?.ranking ?? 0
        }
        setLeetCodeUser(formatted)
        return formatted
      }
    } catch (e) {
      // noop
    }
    return null
  }

  const checkLoginWithTimeout = async (timeoutMs = 15000, intervalMs = 1000) => {
    const start = Date.now()
    while (Date.now() - start < timeoutMs) {
      const name = await fetchLeetCodeUser()
      if (name) return
      await new Promise((resolve) => setTimeout(resolve, intervalMs))
    }
  }

  if (leetcodeUser) {
    return (
      <div className="p-4 w-[300px] bg-[#1a1a1a] text-white rounded-lg">
        <div className="flex items-center gap-3">
          <img
            src={leetcodeUser.avatar}
            alt="Profile"
            className="w-12 h-12 rounded-full border border-yellow-400"
          />
          <div>
            <h2 className="text-lg font-semibold">{leetcodeUser.username}</h2>
            <p className="text-sm text-gray-400">Ranking #{leetcodeUser.ranking}</p>
          </div>
        </div>
      </div>
    )
  }

  return <LeetCodeLogin onLogin={openLeetCodeLogin} />
}


export default IndexSidePanel