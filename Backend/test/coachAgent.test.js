const test = require("node:test");
const assert = require("node:assert/strict");
const coachTools = require("../services/coachTools");

// Stub the tool runner before the agent loads it.
const ran = [];
coachTools.runTool = async (username, name, args) => {
  ran.push({ username, name, args });
  if (name === "get_topic_breakdown") return { ok: true, result: { topics: [{ topic: "Dynamic Programming", solved: 3, avgAttempts: 3.4, hintRatePercent: 67 }] } };
  if (name === "get_goals") return { ok: true, result: { dailyQuestionsGoal: 2 } };
  return { ok: false, result: { error: `Unknown tool "${name}"` } };
};
const { runCoach, factCheck, MAX_ROUNDS } = require("../services/coachAgent");

const call = (name, args = {}, extra = {}) => ({ functionCall: { name, args }, ...extra });
const text = (t) => ({ role: "model", parts: [{ text: t }] });

test("runs parallel tool calls, returns results in order, and keeps thought signatures", async () => {
  ran.length = 0;
  const requests = [];
  const script = [
    { role: "model", parts: [call("get_topic_breakdown", {}, { thoughtSignature: "SIG_A" }), call("get_goals")] },
    text("Your weakest topic is **Dynamic Programming**: 3 solved, 3.4 attempts on average, hints on 67% of them.")
  ];
  const events = [];
  const out = await runCoach({
    username: "ankit",
    question: "What am I weakest at?",
    history: [{ role: "user", text: "hi" }, { role: "model", text: "Hello!" }],
    onEvent: (e) => events.push(e),
    generate: async (req) => { requests.push(structuredClone(req)); return script.shift(); }
  });

  assert.match(out.answer, /Dynamic Programming/);
  assert.deepEqual(ran.map((r) => [r.username, r.name]), [["ankit", "get_topic_breakdown"], ["ankit", "get_goals"]]);
  assert.deepEqual(events.map((e) => e.type), ["tool_call", "tool_call", "tool_result", "tool_result"]);

  const second = requests[1].contents;
  assert.deepEqual(second.slice(0, 3).map((c) => c.role), ["user", "model", "user"], "history comes first");
  assert.equal(second[3].parts[0].thoughtSignature, "SIG_A", "model turn is sent back exactly as received");
  assert.deepEqual(second[4].parts.map((p) => p.functionResponse.name), ["get_topic_breakdown", "get_goals"]);
  assert.equal(second[4].parts[1].functionResponse.response.result.dailyQuestionsGoal, 2);
  assert.equal(requests[0].toolConfig.functionCallingConfig.mode, "AUTO");
  assert.ok(requests[0].tools[0].functionDeclarations.some((d) => d.name === "get_heatmap"));
  assert.match(requests[0].systemInstruction, /user "ankit"/);

  assert.deepEqual(out.check, { checked: 2, unverified: [] }, "3.4 and 67% are both in the tool results");
});

test("unknown tools come back to the model as an error, not a crash", async () => {
  ran.length = 0;
  const requests = [];
  const script = [{ role: "model", parts: [call("delete_account")] }, text("I can only read your data.")];
  const out = await runCoach({ username: "u", question: "q", generate: async (r) => { requests.push(structuredClone(r)); return script.shift(); } });
  assert.equal(out.answer, "I can only read your data.");
  assert.match(requests[1].contents.at(-1).parts[0].functionResponse.response.error, /Unknown tool/);
});

test("stops calling tools after the last round and forces a text answer", async () => {
  const modes = [];
  const out = await runCoach({
    username: "u",
    question: "q",
    generate: async (r) => {
      modes.push(r.toolConfig.functionCallingConfig.mode);
      return modes.length < MAX_ROUNDS ? { role: "model", parts: [call("get_goals", { n: modes.length })] } : text("Done.");
    }
  });
  assert.equal(out.answer, "Done.");
  assert.equal(modes.length, MAX_ROUNDS);
  assert.equal(modes.at(-1), "NONE");
});

test("identical calls in one run hit the data once", async () => {
  ran.length = 0;
  const script = [
    { role: "model", parts: [call("get_goals")] },
    { role: "model", parts: [call("get_goals")] },
    text("ok")
  ];
  await runCoach({ username: "u", question: "q", generate: async () => script.shift() });
  assert.equal(ran.length, 1);
});

test("an empty final answer is an error", async () => {
  await assert.rejects(runCoach({ username: "u", question: "q", generate: async () => ({ role: "model", parts: [{ text: "" }] }) }), /no answer/);
});

test("facts check", () => {
  const tools = [{ avgMinutes: 23.4, hintRatePercent: 67, solved: 41 }, { ratio: 0.25 }];
  assert.deepEqual(factCheck("You solved 41 problems in 23 min on average; hints on 67% and 25% of them.", tools), { checked: 4, unverified: [] });
  assert.deepEqual(factCheck("Your success rate is 82% and you need 150 more.", tools).unverified, ["82%", "150"]);
  // small counts, dates, times and Big-O are not checked
  assert.equal(factCheck("Do 2 problems on Dec 19, 2026-12-20 at 9:00, aim for O(n log n) on 3 of them.", tools).checked, 0);
});
