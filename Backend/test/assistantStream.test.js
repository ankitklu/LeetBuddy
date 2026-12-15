// End-to-end over real HTTP: Express route -> SSE -> client, with Gemini stubbed.
const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const gemini = require("../services/gemini");
const { parseSSE } = require("../services/sse");
const assistantRoutes = require("../routes/assistantRoutes");
const { buildAssistantPrompt } = require("../controllers/assistantController");

let server, base;
test.before(async () => {
  const app = express();
  app.use(express.json());
  app.use("/api/ai-assistant", assistantRoutes);
  await new Promise((r) => { server = app.listen(0, "127.0.0.1", r); });
  base = `http://127.0.0.1:${server.address().port}/api/ai-assistant/stream`;
});
test.after(() => server.close());

const post = (body, init = {}) =>
  fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), ...init });

test("streams deltas as they are produced, then done", async () => {
  let release;
  const gate = new Promise((r) => (release = r));
  gemini.streamText = async function* () {
    yield "Think ";
    await gate; // second chunk only after the client has seen the first
    yield "about pairs.";
  };

  const res = await post({ message: "help" });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /text\/event-stream/);

  const events = [];
  for await (const evt of parseSSE(res.body)) {
    events.push(evt);
    if (events.length === 1) release(); // proves chunk 1 arrived before chunk 2 existed
  }
  assert.deepEqual(
    events.map((e) => [e.event, JSON.parse(e.data)]),
    [["delta", { text: "Think " }], ["delta", { text: "about pairs." }], ["done", {}]]
  );
});

test("errors before the first chunk return a normal status code", async () => {
  gemini.streamText = async function* () {
    const e = new Error("no key"); e.code = "NO_API_KEY"; throw e;
  };
  const res = await post({ message: "help" });
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /GEMINI_API_KEY/);
});

test("errors mid-stream arrive as an error event", async () => {
  gemini.streamText = async function* () {
    yield "Partial ";
    const e = new Error("boom"); e.code = "UPSTREAM"; throw e;
  };
  const res = await post({ message: "help" });
  const events = [];
  for await (const evt of parseSSE(res.body)) events.push(evt.event);
  assert.deepEqual(events, ["delta", "error"]);
});

test("validates the message", async () => {
  let res = await post({});
  assert.equal(res.status, 400);
  res = await post({ message: "x".repeat(4001) });
  assert.equal(res.status, 400);
});

test("client disconnect aborts the upstream call", async () => {
  let upstreamSignal;
  gemini.streamText = async function* (_contents, { signal }) {
    upstreamSignal = signal;
    yield "first ";
    await new Promise((resolve) => signal.addEventListener("abort", resolve));
  };
  const client = new AbortController();
  const res = await post({ message: "help" }, { signal: client.signal });
  const reader = res.body.getReader();
  await reader.read(); // got the first chunk
  client.abort();
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(upstreamSignal.aborted, true);
});

test("prompt keeps the no-solutions rule and the context", () => {
  const p = buildAssistantPrompt({ message: "why TLE?", description: "Two Sum", code: "for(;;){}" });
  assert.match(p, /NEVER generate complete code solutions/);
  assert.match(p, /Two Sum/);
  assert.match(p, /why TLE\?/);
});
