// Reads a Server-Sent Events response body (from fetch) and yields { event, data } objects.
// EventSource can't send a POST body, so the AI chat uses fetch + this reader instead.

export type SSEEvent = { event: string; data: string }

function parseEvent(raw: string): SSEEvent | null {
  if (!raw) return null
  let event = "message"
  const data: string[] = []
  for (const line of raw.split("\n")) {
    if (line.startsWith(":")) continue
    if (line.startsWith("event:")) event = line.slice(6).trim()
    else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""))
  }
  return data.length ? { event, data: data.join("\n") } : null
}

export async function* readSSE(body: ReadableStream<Uint8Array>): AsyncGenerator<SSEEvent> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, "\n")
      let boundary: number
      while ((boundary = buffer.indexOf("\n\n")) !== -1) {
        const evt = parseEvent(buffer.slice(0, boundary))
        buffer = buffer.slice(boundary + 2)
        if (evt) yield evt
      }
    }
    const last = parseEvent((buffer + decoder.decode()).replace(/\r\n/g, "\n").trim())
    if (last) yield last
  } finally {
    reader.releaseLock()
  }
}
