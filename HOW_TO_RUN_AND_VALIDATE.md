# How to Run & Validate — JD-CV Matcher

Step-by-step guide to start the application, run a full JD/CV match + interview flow, and confirm results are correct.

**Project path:** `/Users/puneetvyas/Documents/triliant-project-2026/JD-CV-Matcher`

---

## Table of contents

1. [Prerequisites](#prerequisites)
2. [One-time setup](#one-time-setup)
3. [Start all services](#start-all-services)
4. [Run via web UI](#run-via-web-ui)
5. [Validate results](#validate-results)
6. [Validate via API (optional)](#validate-via-api-optional)
7. [Validate in MySQL (optional)](#validate-in-mysql-optional)
8. [Model comparison test](#model-comparison-test)
9. [Troubleshooting](#troubleshooting)
10. [Success checklist](#success-checklist)

---

## Prerequisites

| Requirement | Check command | Expected |
|-------------|---------------|----------|
| Node.js 18+ | `node --version` | v18+ |
| Docker | `docker --version` | Installed |
| Ollama | `ollama --version` | Installed |
| Ollama running | Open Ollama app or `ollama serve` | Running |
| Gemma models | `ollama list` | At least one `gemma4:*` or `gemma2:2b` |

### Pull recommended models

```bash
ollama pull gemma2:2b        # Fast — best for first demo
ollama pull gemma4:latest    # Balanced
ollama pull gemma4:26b       # Best quality — slower
```

---

## One-time setup

### 1. Install backend dependencies

```bash
cd /Users/puneetvyas/Documents/triliant-project-2026/JD-CV-Matcher/backend
npm install
cp .env.example .env    # skip if .env already exists
npm run db:migrate
```

### 2. Install frontend dependencies

```bash
cd /Users/puneetvyas/Documents/triliant-project-2026/JD-CV-Matcher/frontend
npm install
```

### 3. Start MySQL (Docker)

```bash
cd /Users/puneetvyas/Documents/triliant-project-2026/JD-CV-Matcher
docker compose up -d
```

Wait ~10 seconds, then verify:

```bash
docker ps | grep jd-cv-matcher-mysql
```

MySQL is on host port **3307**.

---

## Start all services

Use **three terminals** (or run backend/frontend in background).

### Terminal 1 — Ollama (if not already running)

```bash
ollama serve
```

Or use the **Ollama desktop app** (macOS).

### Terminal 2 — Backend (port 3001)

```bash
cd /Users/puneetvyas/Documents/triliant-project-2026/JD-CV-Matcher/backend
node src/server.js
```

Expected output:

```
JD-CV Matcher API running on http://localhost:3001
WebSocket: ws://localhost:3001/api/interview/ws
Match threshold: 70 | Interview: 5 min
```

> **Do not** run two backends on port 3001. If you see `EADDRINUSE`, run:
> `lsof -ti :3001 | xargs kill -9` then start again.

### Terminal 3 — Frontend (port 5173)

```bash
cd /Users/puneetvyas/Documents/triliant-project-2026/JD-CV-Matcher/frontend
npm run dev
```

Open: **http://localhost:5173**

### Quick health check

```bash
curl -s http://localhost:3001/api/health | python3 -m json.tool
```

Validate:

- `"status": "ok"`
- `"ollama_online": true`
- `"available_gemma_models"` lists your installed models
- `"match_threshold": 70`
- `"interview_duration_minutes": 5`

---

## Run via web UI

### Step 1 — Open app and check header

1. Go to http://localhost:5173
2. Confirm **green dot** next to Gemma model dropdown (Ollama online)
3. Select a model:
   - **First test:** `Gemma 2 2B` (fastest)
   - **Quality test:** `Gemma 4 Latest` or `Gemma 4 26B`

### Step 2 — Upload JD and CV

Use bundled sample files or your own:

| File | Sample path |
|------|-------------|
| Job Description | `JD/AI-JD.txt` |
| CV | `CV/Puneet_Kumar_FlowCV_Resume_2026-05-07-V15.pdf` |

1. Choose **JD** file (required)
2. Choose **CV** file (required)
3. Click **Upload & Run Match**
4. Wait for analysis (15 sec – 3 min depending on model)

### Step 3 — Review match results

On the **Match Results** page, confirm:

| Check | Pass criteria |
|-------|----------------|
| Overall score | Number 0–100 displayed |
| Sub-scores | Skills, experience, education shown |
| Strengths / gaps | Lists populated |
| Model badge | Shows model used + green **Model VERIFIED** |
| Eligibility | Score ≥ 70 → **Start AI Interview** button visible |
| Score &lt; 70 | Message that interview is not available |

### Step 4 — Run AI interview (if eligible)

1. Click **Start AI Interview**
2. **Connecting…** (few seconds) — session registers
3. Timer appears (e.g. **5:00**) — countdown started
4. **Generating first question…** (1–3 min on large models; ~15–30 sec on Gemma 2 2B)
5. First AI question appears in chat
6. Type an answer → click **Send**
7. AI asks next question (repeat until timer ends)
8. Session ends with summary when timer hits **0:00**

### Step 5 — Re-run match with another model (optional)

1. Go back via **Back to results** or change model in header
2. Click **Re-run with [model]**
3. Compare scores in **Match history** table

---

## Validate results

### A. Match scoring validation

| What to check | Good result | Problem |
|---------------|-------------|---------|
| Score range | 0–100 only | Negative or &gt; 100 |
| JSON error | No red error banner | `No JSON in model response` → restart backend |
| Verification | Green ✓ Model VERIFIED | Red mismatch (note actual model) |
| Relevance | Strengths/gaps mention JD skills (e.g. LLM, RAG, Python) | Generic nonsense unrelated to files |
| Eligibility logic | Interview only if score ≥ 70 | Button shown when score &lt; 70 |

**Example (sample JD + Puneet CV):** Overall score typically **65–95** depending on model; eligible at **≥ 70**.

### B. Interview validation

| What to check | Good result | Problem |
|---------------|-------------|---------|
| Session start | Timer visible within ~10 sec | Stuck on "Connecting" &gt; 30 sec |
| First question | Appears within 1–3 min (large model) | Blank chat after 5+ min |
| Question quality | References JD role / CV experience | Totally generic, no JD/CV context |
| Verification badge | ✓ on AI messages | Missing or mismatch |
| Timer | Counts down from 5:00 | Stuck at 0:00 before start |
| User input | Enabled after first question | "Start interview first" error |
| End of session | Summary when timer ends | Hangs or no summary |

### C. Model selection validation

1. Select **gemma2:2b** → run match → note `model_used` on result
2. Select **gemma4:latest** → **Re-run match** → different score possible
3. Match history shows **two rows** with different models and timestamps

### D. Data persistence validation

After upload + match + interview:

- Refresh match page URL — score still loads
- Interview messages were stored (see MySQL section below)

---

## Validate via API (optional)

### Health

```bash
curl -s http://localhost:3001/api/health | python3 -m json.tool
```

### List models

```bash
curl -s http://localhost:3001/api/models | python3 -m json.tool
```

### Upload documents

```bash
curl -s -X POST http://localhost:3001/api/documents/upload \
  -F "jd=@/Users/puneetvyas/Documents/triliant-project-2026/JD-CV-Matcher/JD/AI-JD.txt" \
  -F "cv=@/Users/puneetvyas/Documents/triliant-project-2026/JD-CV-Matcher/CV/Puneet_Kumar_FlowCV_Resume_2026-05-07-V15.pdf"
```

Save `pair_id` from response, e.g. `71601288-7239-427c-b0ff-7ec7b319a897`.

### Run match

```bash
PAIR_ID="<your-pair-id>"
curl -s -X POST "http://localhost:3001/api/match/${PAIR_ID}" \
  -H "Content-Type: application/json" \
  -d '{"model_name":"gemma2:2b"}' | python3 -m json.tool
```

Validate response:

```json
{
  "success": true,
  "overall_score": 90,
  "eligible": true,
  "threshold": 70,
  "model_used": "gemma2:2b",
  "model_verification": { "verified": true, ... }
}
```

### Match history

```bash
curl -s "http://localhost:3001/api/match/${PAIR_ID}?history=true" | python3 -m json.tool
```

### WebSocket interview (Node test)

```bash
cd /Users/puneetvyas/Documents/triliant-project-2026/JD-CV-Matcher/backend
node -e "
import WebSocket from 'ws';
const pairId = '${PAIR_ID}';
const ws = new WebSocket('ws://localhost:3001/api/interview/ws');
ws.on('open', () => {
  ws.send(JSON.stringify({ type: 'start_interview', pairId, model_name: 'gemma2:2b' }));
});
ws.on('message', (d) => {
  const m = JSON.parse(d.toString());
  console.log(m.type, m.type === 'assistant_message' ? m.text?.slice(0,80) : '');
  if (m.type === 'assistant_message') process.exit(0);
});
"
```

Expected: `session_started` then `assistant_message` within ~30 seconds (gemma2:2b).

---

## Validate in MySQL (optional)

```bash
docker exec -it jd-cv-matcher-mysql mysql -uroot -proot jd_cv_interview -e "
SELECT id, jd_filename, cv_filename, created_at FROM document_pairs ORDER BY created_at DESC LIMIT 3;
SELECT pair_id, overall_score, model_used, created_at FROM match_results ORDER BY created_at DESC LIMIT 5;
SELECT id, pair_id, model_used, status, duration_minutes, started_at, ends_at FROM interview_sessions ORDER BY started_at DESC LIMIT 3;
SELECT session_id, role, LEFT(content, 60) AS preview FROM interview_messages ORDER BY id DESC LIMIT 10;
"
```

| Table | What confirms success |
|-------|------------------------|
| `document_pairs` | Your JD/CV filenames and row exists |
| `match_results` | Score, `model_used`, timestamp |
| `interview_sessions` | `status` active/ended/expired, `model_used` |
| `interview_messages` | user + assistant rows with content |

---

## Model comparison test

Use this to demo **different Gemma models** on the same JD/CV:

| Step | Model | Action | Record |
|------|-------|--------|--------|
| 1 | `gemma2:2b` | Upload + match | Score A, time taken |
| 2 | `gemma4:latest` | Re-run match | Score B |
| 3 | `gemma4:26b` | Re-run match | Score C |
| 4 | Any | Start interview | Question quality, response time |

Compare in **Match history** table on the UI.

---

## Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| `EADDRINUSE :3001` | Two backends running | `lsof -ti :3001 \| xargs kill -9` → `node src/server.js` |
| Blank interview page | Stale frontend / WS issue | Hard refresh `Cmd+Shift+R` |
| Stuck "Connecting…" | Backend down or WS failed | Check `curl localhost:3001/api/health` |
| `No JSON in model response` | Old backend | Restart `node src/server.js` |
| No models in dropdown | Ollama offline | `ollama serve`, `ollama pull gemma4:latest` |
| MySQL error | Docker not running | `docker compose up -d` → `npm run db:migrate` |
| Very slow match/interview | Large model | Use `gemma2:2b` for demos |
| Timer runs during question gen | By design | First question may arrive at ~4:30 left on 5 min timer |

### Kill and restart everything

```bash
lsof -ti :3001 | xargs kill -9 2>/dev/null
lsof -ti :5173 | xargs kill -9 2>/dev/null

cd /Users/puneetvyas/Documents/triliant-project-2026/JD-CV-Matcher/backend && node src/server.js &
cd /Users/puneetvyas/Documents/triliant-project-2026/JD-CV-Matcher/frontend && npm run dev &
```

---

## Success checklist

Use this before a demo or handoff:

- [ ] `curl localhost:3001/api/health` → `status: ok`, `ollama_online: true`
- [ ] Frontend http://localhost:5173 loads with green Ollama dot
- [ ] Model dropdown shows at least one Gemma model
- [ ] Upload JD + CV completes without error
- [ ] Match shows score, strengths, gaps, verification badge
- [ ] Interview starts when score ≥ 70
- [ ] Timer counts down; first question appears
- [ ] Q&A works; verification on AI replies
- [ ] Session ends with summary at 0:00
- [ ] Re-run match with second model updates history table
- [ ] MySQL tables contain rows (optional check)

---

## Related docs

- [README.md](./README.md) — features and API overview
- [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md) — architecture and schema
- [local-coding-agent-demo](../local-coding-agent-demo) — reference Ollama integration

---

*Last updated: May 2026*
