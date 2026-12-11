console.log("Injected fetch hook active")

let attempts = 0
let accepted = false

const originalFetch = window.fetch
window.fetch = async (...args) => {
  const response = await originalFetch(...args)
  // fetch() accepts a string, a URL object or a Request object
  const input = args[0]
  const url =
    typeof input === "string" ? input : input instanceof URL ? input.href : input?.url || ""

  if (url.includes("/submit")) {
    attempts += 1
    console.log("Submit clicked, attempts =", attempts)
  }

  if (url.includes("/submit") || url.includes("/interpret_solution") || url.includes("/check")) {
    response.clone().json().then((data) => {
      const status = data?.status_msg || "Pending"

      if (status === "Accepted") {
        accepted = true
      }

      window.dispatchEvent(
        new CustomEvent("leetcode-verdict", {
          detail: {
            source: url.includes("/check")
              ? "check"
              : url.includes("/submit")
              ? "submit"
              : "interpret",
            verdict: status,
            attempts,
            accepted,
            data
          }
        })
      )
    }).catch(() => {})
  }

  return response
}

// ---- Also handle XHR ----
const origOpen = XMLHttpRequest.prototype.open
XMLHttpRequest.prototype.open = function (method, url, ...rest) {
  url = String(url)
  this.addEventListener("load", function () {
    if (url.includes("/check") || url.includes("/submit") || url.includes("/interpret_solution")) {
      try {
        const data = JSON.parse(this.responseText)
        const status = data?.status_msg || "Pending"

        if (url.includes("/submit")) {
          attempts += 1
          console.log("Submit clicked (XHR), attempts =", attempts)
        }

        if (status === "Accepted") {
          accepted = true
        }

        window.dispatchEvent(
          new CustomEvent("leetcode-verdict", {
            detail: {
              source: url.includes("/check")
                ? "check"
                : url.includes("/submit")
                ? "submit"
                : "interpret",
              verdict: status,
              attempts,
              accepted,
              data
            }
          })
        )
      } catch {}
    }
  })
  return origOpen.call(this, method, url, ...rest)
}
