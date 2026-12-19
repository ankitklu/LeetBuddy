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

## Solved this pattern before?

In the AI tab, **Have I solved something like this?** searches your own accepted solutions for problems like the one you have open: "This is like Two Sum II, which you solved with two pointers." It's free and only runs when you click it.

1. **Embeddings.** Each accepted submission is indexed in the `solvedproblems` collection. The problem's statement and LeetCode tags are fetched by slug and embedded with Gemini (`gemini-embedding-2`, 768 numbers). The problem text and its vector are cached once per problem in `probleminfos`. Past solves are indexed gradually: each search first embeds up to 20 of them.
2. **Vector search.** On **MongoDB Atlas**, the server creates the `solved_vector_index` Vector Search index at startup (cosine, filtered by username) and uses `$vectorSearch`. On a local MongoDB, which has no vector search, it loads your vectors and ranks them by cosine similarity in Node. The card says which mode was used.
3. **RAG.** The top 3 matches above `SIMILAR_MIN_SCORE` go into the prompt, together with what you actually did: the techniques detected in your code, your complexity and an excerpt of your accepted code. Gemini marks each one related or not and writes one line per match. The server rejects any answer that names a problem that wasn't retrieved, includes code, or writes more than one line per field. If the answer is rejected twice, the card shows the matches without the explanation.

## Coach

The **Coach** tab answers questions about your own practice, like "What am I weakest at?" or "Plan my next week", using real numbers. It is a small agent built on Gemini function calling (`POST /api/coach/stream`):

1. The model gets the question and eight read-only **tools**:
   - `get_stats`, `get_heatmap` and `get_sessions` run the same queries as `/stats`, `/heatmap` and `/sessions` (shared in `services/practiceData.js`)
   - `get_topic_breakdown`: attempts, time, hint use and score per topic
   - `get_recent_submissions`
   - `get_leetcode_profile`: your public LeetCode numbers
   - `get_goals`
   - `get_mistake_profile`: why your submissions fail (see Mistake memory)
2. When it calls tools, the server runs them, often several at once, and sends the results back. This repeats for up to 6 rounds; the last round must answer in text.
3. The answer streams to the panel along with a live trace of each tool call.

Guardrails:
- The username comes from the request, never from the model, so a tool can't read someone else's data.
- Every tool argument is validated and clamped, and tool errors go back to the model as data.
- A **facts check** compares each number in the answer with the numbers the tools returned and flags any it can't find. Small counts, dates and Big-O are skipped.

## Mistake memory

Every failed **Submit** (Wrong Answer, Time Limit Exceeded, Runtime Error, Memory Limit Exceeded) is classified in the background and saved, so over time you get a profile like "40% of your failed submits are missed edge cases on empty input". Failed **Run**s don't count, since they're often half-written code.

1. **Classification** (`POST /api/mistakes`). Gemini returns JSON with a fixed schema:
   - a **category**: off-by-one, edge case, overflow, wrong algorithm, too slow, wrong data structure, misread problem, logic error, runtime error, or other;
   - a **trigger**, the kind of input that broke the code: empty input, a single element, duplicates, negative numbers, zeros, large numbers, large inputs, sorted input, or none;
   - a one-sentence **reason**.
2. **Checking the label.** The category must fit the verdict (a Wrong Answer can't be "too slow"). The reason can't contain code. The trigger is checked against the real failing input: if the model says "empty input" but the input has no empty list or string, it is filed as "none". A broken answer is retried once; if it fails again, a category is taken from the verdict alone.
3. **Memory.** Mistakes are stored in the `mistakes` collection, one per user, problem and code (resubmitting the same code doesn't count twice, and makes no second AI call). If you click **Explain why it failed**, the explainer's category replaces the background one. Each mistake is tagged with the problem's LeetCode topics.
4. **Profile** (`GET /api/mistakes/:username/profile?days=90`). The server counts categories, triggers and topics and writes the headline itself, so every percentage is a real count. A profile needs at least 5 failed submits. Trend arrows compare the last 30 days with the rest of the range.

Where it's used:
- **Stats tab:** the profile card, with tips for your next submit.
- **Failure card:** "Filed as Edge case on empty input. That's your 4th edge case."
- **Hints:** new hints get your top mistakes and add a short warning when one fits the problem.
- **Reminder and monthly emails:** a "Watch out for" box with your headline and tips.
- **Coach:** the `get_mistake_profile` tool.

## License

Copyright (c) 2026 Ankit Mishra. All rights reserved.

This project is source-available under the [PolyForm Strict License 1.0.0](LICENSE). You may read the code and use it for personal, non-commercial purposes, but you may **not** copy, redistribute, modify or build on it, or use it commercially, without written permission.
