# JD/CV AI Interview Application — Implementation Plan

**Project folder:** `/Users/puneetvyas/Documents/triliant-project-2026/JD-CV-Matcher`  
**Last updated:** May 18, 2026  
**Reference demo:** [`local-coding-agent-demo`](../local-coding-agent-demo)

---

## Overview

Build a full-stack application (React + Express + MySQL) that requires JD/CV upload, scores candidate fit via Gemma 4 through Ollama, and runs a configurable timed live AI interview when the match score is **70 or higher**.

### Implementation todos

| ID | Task | Status |
|----|------|--------|
| scaffold | Create monorepo: Express backend, React Vite frontend, docker-compose MySQL, .env.example, README | done |
| db-schema | MySQL migrations for document_pairs, match_results, interview_sessions, interview_messages | done |
| upload-parse | Mandatory JD+CV upload (multer) + PDF/DOCX/TXT parsing + UploadPage UI | done |
| model-selection | modelManager + GET/POST /api/models; ModelSelector in React header; model_name on every AI call; model_verification | done |
| matching | matchingService with per-request Gemma model + MatchResultPage (threshold 70) | done |
| interview-ws | WebSocket interview with session-locked model_name + chat UI + countdown | done |
| polish-docs | Health endpoint, model comparison UX, error handling, README | done |

---

## Goal

Deliver a sibling project to [`local-coding-agent-demo`](../local-coding-agent-demo):

- Mandatory **Job Description (JD)** and **CV** upload (PDF, DOCX, TXT)
- **MySQL-backed** sessions and history
- **Match scoring** via local **Gemma 4 (Ollama)**
- **Real-time text interview** when `score >= 70`, bounded by **configurable duration** (default **5 minutes**)
- **Gemma 4 model selector** on frontend to compare model quality (same pattern as coding-agent demo)

---

## Reference patterns to reuse

From the existing demo, reuse the Ollama contract (not the Python stack):

- `POST {OLLAMA_BASE_URL}/api/generate` with `stream: false`
- Prompt shape: system block + `Human:` / `Assistant:` (see [`app/ollama_client.py`](../local-coding-agent-demo/app/ollama_client.py))
- Model defaults: `gemma4:26b` (quality) with fallback `gemma4:latest` / `gemma2:2b` (speed)
- Timeouts scaled by model size (60–300s per call); interview **session wall-clock** is separate and enforced server-side
- **Multi-model selection** (mirror demo): frontend dropdown from `GET /api/models`; every AI request sends `model_name`; backend returns `model_verification`. See [`model_manager.py`](../local-coding-agent-demo/app/services/model_manager.py), [`frontend/js/app.js`](../local-coding-agent-demo/frontend/js/app.js)

---

## Proposed repository layout

```
JD-CV-Matcher/
├── IMPLEMENTATION_PLAN.md   # this file
├── backend/                 # Express + MySQL
│   ├── src/
│   │   ├── config.js
│   │   ├── server.js
│   │   ├── db/              # mysql2 pool, migrations
│   │   ├── routes/
│   │   ├── services/
│   │   │   ├── documentParser.js
│   │   │   ├── matchingService.js
│   │   │   ├── interviewService.js
│   │   │   ├── modelManager.js
│   │   │   └── ollamaClient.js
│   │   └── middleware/
│   ├── uploads/
│   ├── package.json
│   └── .env.example
├── frontend/                # React (Vite)
│   ├── src/
│   │   ├── pages/
│   │   ├── components/
│   │   └── api/
│   └── package.json
├── docker-compose.yml
└── README.md
```

---

## Architecture

```mermaid
flowchart TB
  subgraph ui [React Frontend]
    ModelSelect[ModelSelector Gemma4 dropdown]
    Upload[Upload JD and CV]
    MatchView[Match Score View]
    Chat[Interview Chat plus Timer]
  end

  subgraph api [Express API]
    ModelMgr[modelManager]
    DocSvc[Document Parser]
    MatchSvc[Matching Service]
    IntSvc[Interview Service]
    Ollama[Ollama Client]
  end

  subgraph data [MySQL]
    Docs[documents]
    Matches[match_results]
    Sessions[interview_sessions]
    Msgs[interview_messages]
  end

  OllamaSvc[Ollama Gemma4]

  ModelSelect -->|model_name on each request| MatchSvc
  ModelSelect -->|model_name locked at interview start| IntSvc
  ModelMgr -->|GET /api/models| ModelSelect
  Upload --> DocSvc
  DocSvc --> Docs
  DocSvc --> MatchSvc
  MatchSvc --> Ollama
  Ollama --> OllamaSvc
  MatchSvc --> Matches
  MatchView --> MatchSvc
  Chat -->|WebSocket| IntSvc
  IntSvc --> Ollama
  IntSvc --> Sessions
  IntSvc --> Msgs
```

---

## User flow (end-to-end)

```mermaid
sequenceDiagram
  participant U as Candidate
  participant R as React
  participant E as Express
  participant M as MySQL
  participant O as Ollama

  U->>R: Select Gemma4 model from dropdown
  R->>E: GET /api/models
  E-->>R: installed Gemma models list
  U->>R: Upload JD file plus CV file
  R->>E: POST /api/documents/upload
  E->>M: Save metadata and extracted text
  R->>E: POST /api/match/:pairId body model_name
  E->>O: Score JD vs CV using selected model
  O-->>E: JSON score plus actual model id
  E->>M: Save match_result with model_used
  E-->>R: score, eligible, model_verification

  alt score >= 70
    U->>R: Start interview
    R->>E: WS start_interview with model_name
    E->>M: Create interview_session model_used locked
    E->>O: Generate opening plus Q1 same model
    E-->>R: assistant message, timer endsAt

    loop Until time limit
      U->>R: Type answer
      R->>E: WS user_message
      E->>M: Save user message
      E->>O: Next question from JD plus CV plus history
      E->>M: Save assistant message
      E-->>R: assistant message, timeRemaining
    end

    E-->>R: session_ended summary
  else score < 70
    R-->>U: Not eligible; show score and gaps
  end
```

---

## Backend design (Express)

### Configuration (`backend/src/config.js`)

| Variable | Default | Purpose |
|----------|---------|---------|
| `PORT` | `3001` | API port |
| `MYSQL_*` | local Docker | DB connection |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Ollama |
| `OLLAMA_MODEL` | `gemma4:26b` | Fallback default only |
| `MATCH_THRESHOLD` | `70` | Interview eligibility |
| `INTERVIEW_DURATION_MINUTES` | `5` | Wall-clock limit |
| `MAX_UPLOAD_MB` | `10` | Per file |
| `UPLOAD_DIR` | `./uploads` | File storage |

### Core services

1. **`documentParser.js`** — PDF (`pdf-parse`), DOCX (`mammoth`), TXT; both JD and CV required
2. **`matchingService.js`** — Gemma JSON scoring; accepts `model_name` from request
3. **`modelManager.js`** — Gemma catalog ∩ Ollama `/api/tags`; verify model availability
4. **`ollamaClient.js`** — Port timeouts/tokens from demo; return `model_verification` on every call
5. **`interviewService.js`** — Timed Q&A; lock `model_used` at session start

### Multi-model selection (Gemma 4) — demo parity

| Demo feature | New app equivalent |
|--------------|-------------------|
| `#modelSelect` in header | `ModelSelector` in `AppHeader` |
| `GET /api/models` | List installed Gemma models |
| `POST /api/models/switch` | Optional UI sync |
| `model_name` in request body | Match + interview WebSocket |
| Verification badge | `model_verification` on match + chat messages |

**Model comparison workflow:**

1. Upload same JD + CV once
2. Run match with `gemma4:26b`, then `gemma4:31b`, etc.
3. Compare scores in match history table
4. Run separate interviews per model

### REST + WebSocket API

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/documents/upload` | Multipart: `jd`, `cv` (both required) |
| `POST` | `/api/match/:pairId` | Body: `{ "model_name": "gemma4:26b" }` |
| `GET` | `/api/match/:pairId` | Latest result; `?history=true` for all runs |
| `GET` | `/api/health` | API + Ollama health |
| `GET` | `/api/models` | Installed Gemma models |
| `POST` | `/api/models/switch` | Optional default label sync |
| `WS` | `/api/interview/ws` | Live interview |

**WebSocket events:**

- Client → `start_interview` `{ pairId, model_name }`
- Client → `user_message` `{ text }`
- Server → `session_started`, `assistant_message`, `session_ended`, `error`

### MySQL schema

```sql
CREATE TABLE document_pairs (
  id CHAR(36) PRIMARY KEY,
  jd_filename VARCHAR(255) NOT NULL,
  cv_filename VARCHAR(255) NOT NULL,
  jd_text MEDIUMTEXT NOT NULL,
  cv_text MEDIUMTEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE match_results (
  id CHAR(36) PRIMARY KEY,
  pair_id CHAR(36) NOT NULL,
  overall_score INT NOT NULL,
  skills_score INT,
  experience_score INT,
  education_score INT,
  strengths JSON,
  gaps JSON,
  summary TEXT,
  model_used VARCHAR(64),
  raw_response MEDIUMTEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (pair_id) REFERENCES document_pairs(id)
);

CREATE TABLE interview_sessions (
  id CHAR(36) PRIMARY KEY,
  pair_id CHAR(36) NOT NULL,
  match_result_id CHAR(36) NOT NULL,
  status ENUM('active','ended','expired') DEFAULT 'active',
  model_used VARCHAR(64),
  duration_minutes INT NOT NULL,
  started_at TIMESTAMP NOT NULL,
  ends_at TIMESTAMP NOT NULL,
  ended_at TIMESTAMP NULL,
  FOREIGN KEY (pair_id) REFERENCES document_pairs(id)
);

CREATE TABLE interview_messages (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  session_id CHAR(36) NOT NULL,
  role ENUM('system','user','assistant') NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (session_id) REFERENCES interview_sessions(id)
);
```

---

## Frontend design (React + Vite)

### Global model selector

- `ModelSelector` in `AppHeader`; `GET /api/models` on mount
- `ModelContext` + `localStorage` key `selectedGemmaModel`
- Pass `model_name` on match and `start_interview`
- Disable selector during in-flight AI requests

### Pages

1. **UploadPage** — required JD + CV dropzones; model selector in header
2. **MatchResultPage** — score gauge, verification badge, re-run with different model, history table
3. **InterviewPage** — chat UI, locked model label, countdown timer

---

## Implementation phases

1. **Scaffold** — Express, React, MySQL, health check
2. **Upload & parse** — multer, PDF/DOCX/TXT, UploadPage
3. **Model selection + matching** — modelManager, ModelSelector, match API + UI
4. **Timed interview** — WebSocket, interviewService, InterviewPage
5. **Polish** — README, tests, error UX

---

## Key dependencies

**Backend:** express, mysql2, multer, pdf-parse, mammoth, ws, uuid, dotenv, cors, zod  

**Frontend:** react, react-router-dom, axios, WebSocket

---

## Success criteria

- Mandatory JD + CV upload (PDF, DOCX, TXT)
- Gemma 4 model dropdown; backend uses selected `model_name` for all AI calls
- `model_verification` on responses; re-run match to compare models
- Interview when score >= 70 for configurable duration (default 5 min)
- All data persisted in MySQL with `model_used` on match and interview records

---

## Out of scope (MVP)

- User authentication
- Voice/video interview
- PDF interview reports
- Cloud deployment
