// Runs in the LeetCode page (not the extension) to observe its own API calls.
//
// LeetCode judges asynchronously:
//   1. POST /problems/<slug>/submit/            body { lang, typed_code, ... }  -> { submission_id }
//      POST /problems/<slug>/interpret_solution/ body { lang, typed_code, data_input } -> { interpret_id }
//   2. GET  /submissions/detail/<id>/check/  polled until { state: "SUCCESS", status_msg, ... }
//
// We remember the code sent in step 1 and, once step 2 reports a final result for the same id,
// dispatch ONE "leetcode-verdict" event with the verdict, the exact submitted code and the
// failing test details. Field names are LeetCode's private API, so everything is read defensively.
;(function () {
  const MAX_FIELD = 4000

  const SUBMIT_RE = /\/problems\/([^/]+)\/submit\/?$/
  const RUN_RE = /\/problems\/([^/]+)\/interpret_solution\/?$/
  const CHECK_RE = /\/submissions\/detail\/([^/]+)\/check\/?$/

  function pathOf(url) {
    try {
      return new URL(String(url), "https://leetcode.com").pathname
    } catch {
      return ""
    }
  }

  function parseJson(body) {
    if (!body) return null
    if (typeof body === "object" && !(body instanceof Blob) && !(body instanceof FormData)) return body
    try {
      return JSON.parse(String(body))
    } catch {
      return null
    }
  }

  function text(value) {
    if (value === undefined || value === null) return ""
    const s = Array.isArray(value) ? value.join("\n") : String(value)
    return s.length > MAX_FIELD ? s.slice(0, MAX_FIELD) + "\n...[truncated]" : s
  }

  function num(value) {
    const n = Number(value)
    return Number.isFinite(n) ? n : undefined
  }

  // "52 ms" -> 52, "1.2 s" -> 1200. LeetCode reports "N/A" when the code did not finish.
  function parseMs(value) {
    const m = String(value ?? "").match(/^\s*([\d.]+)\s*(ms|s)?\s*$/i)
    if (!m) return undefined
    const n = Number(m[1])
    return m[2] && m[2].toLowerCase() === "s" ? n * 1000 : n
  }

  // Turns a final /check/ response (+ what we captured at submit time) into one verdict object.
  function normalizeResult(id, data, meta) {
    const source = meta?.kind || (String(id).startsWith("runcode") ? "run" : "submit")
    let verdict = data.status_msg || "Unknown"

    // For "Run", status "Accepted" only means it ran; compare answers to know if it was right.
    if (source === "run" && verdict === "Accepted" && data.correct_answer === false) {
      verdict = "Wrong Answer"
    }

    const details =
      source === "run"
        ? {
            input: text(meta?.input),
            expected: text(data.expected_code_answer),
            output: text(data.code_answer),
            stdout: text(data.std_output_list)
          }
        : {
            input: text(data.last_testcase),
            expected: text(data.expected_output),
            output: text(data.code_output),
            stdout: text(data.std_output)
          }
    details.error = text(data.full_runtime_error || data.runtime_error || data.full_compile_error || data.compile_error)
    details.totalCorrect = num(data.total_correct)
    details.totalTestcases = num(data.total_testcases)
    // Accepted submissions report how long the code ran and how it compares with others.
    const runtimeMs = parseMs(data.status_runtime)
    const runtimePercentile = num(data.runtime_percentile)
    if (runtimeMs !== undefined) details.runtimeMs = runtimeMs
    if (runtimePercentile !== undefined) details.runtimePercentile = runtimePercentile
    if (data.status_memory) details.memory = String(data.status_memory)

    return {
      id: String(id),
      source,
      verdict,
      slug: meta?.slug || "",
      code: meta?.code || "",
      lang: meta?.lang || data.pretty_lang || data.lang || "",
      attempts: meta?.attempts,
      details
    }
  }

  // Pure state machine, separated from the hooks so it can be unit tested.
  function createTracker(dispatch) {
    const pending = new Map()
    const attemptsBySlug = new Map()

    function onRequestDone(url, requestBody, responseBody) {
      const path = pathOf(url)
      const response = parseJson(responseBody)
      if (!response) return

      let m
      if ((m = path.match(SUBMIT_RE)) && response.submission_id !== undefined) {
        const req = parseJson(requestBody) || {}
        const slug = m[1]
        const attempts = (attemptsBySlug.get(slug) || 0) + 1
        attemptsBySlug.set(slug, attempts)
        pending.set(String(response.submission_id), { kind: "submit", slug, code: req.typed_code, lang: req.lang, attempts })
      } else if ((m = path.match(RUN_RE)) && response.interpret_id !== undefined) {
        const req = parseJson(requestBody) || {}
        pending.set(String(response.interpret_id), { kind: "run", slug: m[1], code: req.typed_code, lang: req.lang, input: req.data_input })
      } else if ((m = path.match(CHECK_RE))) {
        if (response.state !== "SUCCESS") return // still judging
        const id = m[1]
        const meta = pending.get(id)
        pending.delete(id)
        dispatch(normalizeResult(id, response, meta))
      }
    }

    return { onRequestDone }
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { createTracker, normalizeResult }
    return
  }

  const tracker = createTracker((detail) => {
    window.dispatchEvent(new CustomEvent("leetcode-verdict", { detail }))
  })

  const relevant = (url) => {
    const path = pathOf(url)
    return SUBMIT_RE.test(path) || RUN_RE.test(path) || CHECK_RE.test(path)
  }

  // ---- fetch ----
  const originalFetch = window.fetch
  window.fetch = async (...args) => {
    const response = await originalFetch(...args)
    try {
      const input = args[0]
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input?.url || ""
      if (relevant(url)) {
        const body = args[1]?.body
        response
          .clone()
          .text()
          .then((t) => tracker.onRequestDone(url, body, t))
          .catch(() => {})
      }
    } catch {}
    return response
  }

  // ---- XHR ----
  const origOpen = XMLHttpRequest.prototype.open
  const origSend = XMLHttpRequest.prototype.send
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__lbUrl = String(url)
    return origOpen.call(this, method, url, ...rest)
  }
  XMLHttpRequest.prototype.send = function (body) {
    if (relevant(this.__lbUrl)) {
      this.addEventListener("load", () => {
        try {
          tracker.onRequestDone(this.__lbUrl, body, this.responseText)
        } catch {}
      })
    }
    return origSend.call(this, body)
  }
})()
