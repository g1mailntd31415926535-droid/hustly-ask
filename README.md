# Hustly Ask — Fullstack Integrated Application (HACK@HUSTLY 2026)

Complete fullstack implementation of **Hustly Ask**, an AI-powered competition Q&A, conflict detection, and organizer verification workflow integrated into **Hustlyspace**.

- **Frontend:** Next.js 15 App Router, TypeScript, Tailwind CSS, TanStack Query (5s polling), Zustand, Framer Motion, Lucide React, optional isolated MSW demo mode.
- **Backend:** FastAPI, Python 3.12, SQLAlchemy, persistent SQLite (`hustly.db`), 204 cleaned competitions, 895 rounds, 3,423 evidence sources, 2,813 extracted facts, hybrid Vietnamese/English BM25 + concept-cosine + character-3-gram semantic retrieval, semantic clustering, conflict detection, organizer verification workflow, in-app notifications, and optional server-side Gemini / OpenAI providers.

> **Prototype Disclaimer:** Simulated accounts (`Participant A`, `Participant B`, `Organizer`) use `X-Demo-User` headers in `DEMO_MODE=true`. Official verified answers and in-app notifications operate inside the local demo database and do not send external emails or impersonate production Hustlyspace authentication.

---

## 1. Project Layout

```text
hustly-ask/
├── frontend/             # Next.js 15 App Router frontend (port 3000)
├── backend/              # FastAPI + SQLite + AI retrieval engine (port 8000)
├── .env.example          # Combined environment reference template
├── docker-compose.yml    # Multi-container fullstack deployment with SQLite volume
├── start-windows.bat     # One-command local startup on Windows
├── start.sh              # One-command local startup on macOS / Linux
└── README.md             # This guide
```

---

## 2. One-Command Local Startup

### Windows
```bat
start-windows.bat
```

### macOS / Linux
```bash
sh start.sh
```

Both scripts automatically create `.env` / `.env.local` if missing, install backend Python dependencies into `backend/.venv`, install frontend npm dependencies into `frontend/node_modules`, and start:
- **Frontend:** [http://localhost:3000](http://localhost:3000)
- **Backend API:** [http://localhost:8000/api/v1/health](http://localhost:8000/api/v1/health)
- **Swagger / OpenAPI Docs:** [http://localhost:8000/docs](http://localhost:8000/docs)

### Manual Startup

**Terminal 1 — Backend (port 8000):**
```bash
cd backend
python -m venv .venv
# Windows: .\.venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

**Terminal 2 — Frontend (port 3000):**
```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

### Docker Compose Deployment
```bash
docker compose up --build
```
SQLite state persists in the named Docker volume `hustly_db_state` (`/state/hustly.db`).

---

## 3. Environment Variables & Optional Gemini Integration

### Backend (`backend/.env`)
```env
DATABASE_URL=sqlite:///./hustly.db
DEMO_MODE=true
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
LLM_PROVIDER=local
LLM_API_KEY=
GEMINI_API_KEY=
LLM_MODEL=gemini-2.5-flash
LLM_TIMEOUT=12
```

- **Default (`LLM_PROVIDER=local`):** Works completely offline with zero API keys using deterministic evidence extraction, hybrid BM25 + concept-cosine + character-3-gram retrieval, Vietnamese/English synonym normalization, conflict detection, and semantic question clustering.
- **Enabling Gemini (server-side only):** Set `LLM_PROVIDER=gemini` and `GEMINI_API_KEY=<your-server-key>` (or `LLM_API_KEY`) in `backend/.env`, then restart the backend. The Gemini provider assists with ambiguous intent routing, verbatim evidence quote selection, and semantic equivalence checks while strictly preserving deterministic conflict detection and automatic fallback to local retrieval on network/provider errors. **Never** place any LLM key in `frontend/.env.local` or `NEXT_PUBLIC_*` variables.
- **Note on live LLM testing:** Gemini request formatting, markdown-fence JSON parsing, and timeout fallback are verified in automated pytest unit tests using mocked HTTP responses; live external Gemini network calls require supplying your own server-side `GEMINI_API_KEY`.

### Frontend (`frontend/.env.local`)
```env
NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
NEXT_PUBLIC_USE_MOCKS=false
```

- **Live Integrated Mode (default):** `NEXT_PUBLIC_USE_MOCKS=false` connects every UI screen directly to the FastAPI backend.
- **Optional Isolated Demo Mode:** Setting `NEXT_PUBLIC_USE_MOCKS=true` enables the browser-side MSW mock layer without needing the Python backend running.

---

## 4. End-to-End 15-Step Demo Flow

1. Open [http://localhost:3000](http://localhost:3000) as **Participant A** and open **HACK@HUSTLY** (`/competitions/1bc0393a-5b01-4608-9a4d-13d2ec9d479e` or `/c/6Egf9ne6yu`).
2. Click the circular **Hustly Ask** button at the bottom-right.
3. Ask: *"Hạn nộp bài là khi nào?"*
4. Hustly Ask detects the real discrepancy between **21:00 ngày 19/12/2026** (Build Phase settings & BTC update) and **23:59 ngày 19/12/2026** (Booklet tr. 6 & tr. 10) and presents both conflicting sources side-by-side.
5. Click **"Yêu cầu BTC xác minh"** (`POST /api/v1/issues`). The message updates to `pending_verification` with a 4-step progress tracker.
6. Switch the top prototype bar role to **Participant B**, open Hustly Ask, and ask with different wording: *"22h nộp bài có còn được không?"* (or *"Tại sao deadline trong booklet và website khác nhau?"*).
7. Hustly Ask recognizes the open issue (`pending_verification`); click **"Tham gia & Theo dõi"** (`POST /api/v1/issues/{id}/follow`).
8. Switch to **Organizer** and open **AI Inbox** (`/organizer`). Verify there is **1 aggregated issue** with **2 unique users**, **2 followers**, and both participants' anonymized questions alongside Source A vs Source B.
9. Optionally click **"Đánh dấu đang xem xét"** (`PATCH /api/v1/issues/{id}/status`), review or edit the official answer (avoid pasting raw URLs/emails/phone numbers per PII protection), and click **"Công bố câu trả lời (2 người nhận)"**.
10. Confirm the modal (`"Bạn sắp gửi câu trả lời chính thức tới 2 người đang theo dõi vấn đề này."`) and publish (`POST /api/v1/issues/{id}/resolve`).
11. Switch to **Participant A** and **Participant B** — both receive unread notifications in the Navbar bell and `/notifications` (auto-polled every 5s), and their conversation histories update automatically to `verified`.
12. Ask *"When is the submission deadline?"* in a new conversation — Hustly Ask immediately returns the **VERIFIED** official answer with previous conflicting sources preserved underneath.
13. Ask an unrelated question (e.g. *"Hạn đăng ký là khi nào?"* → `20:00 ngày 13/12/2026`, or *"Giám khảo chấm điểm theo tiêu chí nào?"* → `25% Tính thực tế...`, or *"Diễn giả là ai?"* → `insufficient_information`) and confirm it stays completely independent.

Use **Reset Demo** in the top bar anytime to restore a clean database state (`POST /api/v1/demo/reset`).

---

## 5. Verification & Automated Testing

### Backend Tests (52 passing)
```bash
cd backend
./.venv/bin/python -m pytest -v
```

### Frontend Type-Check, Lint & Production Build
```bash
cd frontend
npx tsc --noEmit
npm run lint
npm run build
```

---

## 6. Deployment & Security Checklist

- Set `DEMO_MODE=false` in production and provide three distinct `>=24`-character `PARTICIPANT_A_TOKEN`, `PARTICIPANT_B_TOKEN`, `ORGANIZER_TOKEN` server secrets (or plug in real Hustlyspace OAuth/JWT middleware).
- Set `CORS_ORIGINS` strictly to your deployed frontend origin(s).
- Keep SQLite on a persistent volume with a single Uvicorn worker, or switch `DATABASE_URL` to PostgreSQL with `psycopg` for horizontal scaling.
- Never commit `.env`, `.env.local`, API keys, `node_modules`, or `.venv`.
