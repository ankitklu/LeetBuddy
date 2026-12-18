# LeetBuddy

A Chrome extension (`track-it/`) that tracks your LeetCode practice, plus a Node/Express API (`Backend/`) that stores submissions and sessions in MongoDB, sends reminder/report emails and calls Gemini for AI help.

Works on Windows, macOS and Linux.

## Prerequisites

- Node.js 18.18 or newer (20 LTS recommended, see `.nvmrc`)
- pnpm 9 for the extension. Easiest: `corepack enable` (ships with Node), which picks the version pinned in `track-it/package.json`. Or run `npx pnpm@9 <command>`.
- A MongoDB database (local `mongod` or a MongoDB Atlas connection string)
- Google Chrome (or another Chromium browser)

## 1. Backend

```bash
cd Backend
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
npm ci
npm run dev                 # or: npm start
```

Fill in `.env`: at minimum `MONGO_URI`; `GEMINI_API_KEY` for the AI features; `EMAIL_USER`/`EMAIL_PASS` (a Gmail app password) for emails. The API listens on `http://localhost:4000` by default.

## 2. Extension

```bash
cd track-it
pnpm install
pnpm dev                    # development build with live reload
# or
pnpm build                  # production build
```

Then in Chrome open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick `track-it/build/chrome-mv3-dev` (or `chrome-mv3-prod` for `pnpm build`). Click the extension's toolbar icon to open the side panel, and open any problem on leetcode.com.

If the backend is not on `http://localhost:4000`, create `track-it/.env` from `track-it/.env.example` and set `PLASMO_PUBLIC_API_URL`, then rebuild.

## Hint ladder

On a LeetCode problem, open **Help in Coding → 💡 Get a hint**. The side panel's AI tab shows three hints that unlock in order:

| Level | What you get | Cost |
|---|---|---|
| 1. Nudge | A guiding question, no spoilers | −10 |
| 2. Approach | The idea, technique and complexity, no code | −25 |
| 3. Pseudocode | Language-agnostic steps | −40 |

Each problem starts at 100 points. Revealed hints are saved per user and problem (`HintUsage` in MongoDB), re-reading one is free, and the score is stored with your submission. Hints come from Gemini in structured JSON mode and need `GEMINI_API_KEY` in `Backend/.env`. Backend tests: `cd Backend && npm test`.

## Streaming AI chat

The chat in the AI tab streams its replies: the backend calls Gemini's `streamGenerateContent` (Server-Sent Events) and forwards each chunk to the extension as an SSE `delta` event, so text appears as it is generated. **Stop** cancels the request all the way to Gemini. Endpoint: `POST /api/ai-assistant/stream` with `{ message, description?, code? }`.

## Why did it fail?

After a **Wrong Answer**, **Time Limit Exceeded**, **Runtime Error** or **Memory Limit Exceeded** (on Run or Submit), the side panel shows the failing input, the expected output and yours. **Explain why it failed** sends the exact code LeetCode judged plus that test to `POST /api/explain-failure`. Gemini answers in a fixed JSON shape (bug category, where, why, a question to check yourself), and the server rejects answers that contain a fix: any code it quotes must come from your own submission. It's free and never rewrites your code.

Extension tests (capture logic): `cd track-it && npm test`.

## Complexity check

When a submission is **Accepted**, the side panel analyses the accepted code and shows a "Complexity check" card. Gemini must answer in a fixed JSON format: `timeComplexity`, `spaceComplexity`, a one-line `justification`, and the `inputSizes` it used (each with its max value and the constraint line copied from the problem). The server checks the answer before using it:

- the Big-O strings must parse (`O(n log n)`, `O(V + E)`, `O(2^n)` ...), and every variable in them needs an input size;
- each constraint must be quoted from the problem, and its max value must appear in that line;
- the justification must be one short line.

A broken answer is retried once, then rejected. The claim is then evaluated at the largest input and compared with LeetCode's reported runtime: **matches**, **claim too slow** (e.g. O(n²) at n = 10^5 couldn't finish in 45 ms) or **slower than claim** (hidden costs). The time, space, reason and check are saved with the submission and shown in Stats.

## Coach

The **Coach** tab answers questions about your own practice, like "What am I weakest at?" or "Plan my next week", using real numbers. It is a small agent built on Gemini function calling (`POST /api/coach/stream`):

1. The model gets the question and seven read-only **tools**:
   - `get_stats`, `get_heatmap` and `get_sessions` run the same queries as `/stats`, `/heatmap` and `/sessions` (shared in `services/practiceData.js`)
   - `get_topic_breakdown`: attempts, time, hint use and score per topic
   - `get_recent_submissions`
   - `get_leetcode_profile`: your public LeetCode numbers
   - `get_goals`
2. When it calls tools, the server runs them, often several at once, and sends the results back. This repeats for up to 6 rounds; the last round must answer in text.
3. The answer streams to the panel along with a live trace of each tool call.

Guardrails:
- The username comes from the request, never from the model, so a tool can't read someone else's data.
- Every tool argument is validated and clamped, and tool errors go back to the model as data.
- A **facts check** compares each number in the answer with the numbers the tools returned and flags any it can't find. Small counts, dates and Big-O are skipped.

## License

Copyright (c) 2026 Ankit Mishra. All rights reserved.

This project is source-available under the [PolyForm Strict License 1.0.0](LICENSE). You may read the code and use it for personal, non-commercial purposes, but you may **not** copy, redistribute, modify or build on it, or use it commercially, without written permission.
