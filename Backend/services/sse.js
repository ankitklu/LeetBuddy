// Tiny Server-Sent Events helpers (no dependencies).

// Splits a stream of text chunks into SSE events: { event, data }.
// Works on any async iterable of Uint8Array/string chunks (e.g. fetch's res.body in Node 18+).
async function* parseSSE(stream) {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of stream) {
    buffer += typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true });
    buffer = buffer.replace(/\r\n/g, "\n");
    let boundary;
    while ((boundary = buffer.indexOf("\n\n")) !== -1) {
      const raw = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const evt = parseEvent(raw);
      if (evt) yield evt;
    }
  }
  buffer += decoder.decode();
  const last = parseEvent(buffer.replace(/\r\n/g, "\n").trim());
  if (last) yield last;
}

function parseEvent(raw) {
  if (!raw) return null;
  let event = "message";
  const data = [];
  for (const line of raw.split("\n")) {
    if (line.startsWith(":")) continue; // comment / keep-alive
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
  }
  return data.length ? { event, data: data.join("\n") } : null;
}

// Writes one SSE event to an Express response.
function writeSSE(res, event, payload) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
}

module.exports = { parseSSE, writeSSE };
