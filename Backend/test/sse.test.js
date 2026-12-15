const test = require("node:test");
const assert = require("node:assert/strict");
const { parseSSE } = require("../services/sse");
const { textFromEvent } = require("../services/gemini");

async function collect(chunks) {
  async function* gen() { for (const c of chunks) yield new TextEncoder().encode(c); }
  const out = [];
  for await (const evt of parseSSE(gen())) out.push(evt);
  return out;
}

test("parses events split across chunk boundaries", async () => {
  const events = await collect(['data: {"a"', ':1}\n', '\nevent: done\ndata: {}\n\n']);
  assert.deepEqual(events, [
    { event: "message", data: '{"a":1}' },
    { event: "done", data: "{}" }
  ]);
});

test("handles CRLF, comments, multi-line data and a trailing event without blank line", async () => {
  const events = await collect([": ping\r\n\r\ndata: line1\r\ndata: line2\r\n\r\n", "data: tail"]);
  assert.deepEqual(events, [
    { event: "message", data: "line1\nline2" },
    { event: "message", data: "tail" }
  ]);
});

test("decodes multi-byte characters split across chunks", async () => {
  const bytes = new TextEncoder().encode("data: héllo 👋\n\n");
  async function* gen() { yield bytes.slice(0, 9); yield bytes.slice(9); }
  const out = [];
  for await (const evt of parseSSE(gen())) out.push(evt.data);
  assert.deepEqual(out, ["héllo 👋"]);
});

test("textFromEvent reads classic chunks and skips thoughts", () => {
  assert.equal(
    textFromEvent({ candidates: [{ content: { parts: [{ text: "thinking", thought: true }, { text: "Hi " }, { text: "there" }] } }] }),
    "Hi there"
  );
});

test("textFromEvent reads delta events and ignores others", () => {
  assert.equal(textFromEvent({ event_type: "step.delta", delta: { type: "text", text: "AI " } }), "AI ");
  assert.equal(textFromEvent({ delta: { type: "thought_summary", text: "x" } }), "");
  assert.equal(textFromEvent({ event_type: "interaction.completed" }), "");
  assert.equal(textFromEvent(null), "");
});
