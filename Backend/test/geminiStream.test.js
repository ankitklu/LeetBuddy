// streamText against a fake local server that speaks Gemini's SSE format.
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { streamText } = require("../services/gemini");

let server, seen;
const scripts = {
  ok: [
    { candidates: [{ content: { parts: [{ text: "Use " }] } }] },
    { candidates: [{ content: { parts: [{ text: "planning", thought: true }, { text: "a map." }] }, finishReason: "STOP" }] }
  ],
  blocked: [{ candidates: [{ content: { parts: [{ text: "Hm" }] }, finishReason: "SAFETY" }] }]
};

test.before(async () => {
  server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      seen = { url: req.url, key: req.headers["x-goog-api-key"], body: JSON.parse(body) };
      if (req.url.startsWith("/fail")) {
        res.writeHead(429, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ error: { message: "Quota exceeded" } }));
      }
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      const script = scripts[req.url.split("/")[1].split("?")[0]];
      for (const evt of script) res.write(`data: ${JSON.stringify(evt)}\r\n\r\n`);
      res.end();
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  process.env.GEMINI_API_KEY = "test-key";
});
test.after(() => server.close());

const url = (path) => `http://127.0.0.1:${server.address().port}/${path}`;
const run = async () => {
  const out = [];
  for await (const t of streamText([{ role: "user", parts: [{ text: "hi" }] }])) out.push(t);
  return out;
};

test("yields text chunks in order, skipping thoughts, and sends the key in a header", async () => {
  process.env.GEMINI_STREAM_URL = url("ok?alt=sse");
  assert.deepEqual(await run(), ["Use ", "a map."]);
  assert.equal(seen.key, "test-key");
  assert.equal(seen.body.contents[0].parts[0].text, "hi");
});

test("a safety stop raises BLOCKED after the partial text", async () => {
  process.env.GEMINI_STREAM_URL = url("blocked?alt=sse");
  const out = [];
  await assert.rejects(async () => {
    for await (const t of streamText([])) out.push(t);
  }, (err) => err.code === "BLOCKED" && /SAFETY/.test(err.message));
  assert.deepEqual(out, ["Hm"]);
});

test("HTTP errors surface the API's message", async () => {
  process.env.GEMINI_STREAM_URL = url("fail");
  await assert.rejects(run, (err) => err.code === "UPSTREAM" && /Quota exceeded/.test(err.message));
});

test("default stream URL is derived from GEMINI_URL", () => {
  delete process.env.GEMINI_STREAM_URL;
  process.env.GEMINI_URL = "https://x.test/v1beta/models/m:generateContent";
  const { streamUrl } = require("../services/gemini");
  assert.equal(streamUrl(), "https://x.test/v1beta/models/m:streamGenerateContent?alt=sse");
});
