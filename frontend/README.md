# Hustly Ask — Frontend (HACK@HUSTLY 2026)

Frontend implementation of **Hustly Ask**, an AI-powered competition information and organizer verification assistant integrated natively into **Hustlyspace**.

> **Prototype Notice:** This frontend includes a subtle prototype toolbar with simulated accounts (`Participant A`, `Participant B`, `Organizer`) and a Mock Service Worker (MSW) layer for standalone demonstration. It does **not** collect real credentials or impersonate production authentication.

---

## 1. Quick Start

### Prerequisites
- Node.js 20+ (tested on Node 24)
- npm 10+

### Run Standalone (with Mock API / MSW)
```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Production Build
```bash
npm run build
npm run start
```

---

## 2. Environment Variables & Backend Integration

All configuration is controlled via `.env.local` (template in `.env.example`):

```env
NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
NEXT_PUBLIC_USE_MOCKS=true
```

### Switching to the Real Backend
1. Set `NEXT_PUBLIC_USE_MOCKS=false` and point `NEXT_PUBLIC_API_URL` to your running backend (default `http://localhost:8000/api/v1`).
2. Restart `npm run dev` (or rebuild with `npm run build`).
3. **Zero UI changes are required.** Every screen and hook talks exclusively through the single centralized API client in `src/lib/api-client.ts`, attaching `X-Demo-User: participant_a | participant_b | organizer`. When `NEXT_PUBLIC_USE_MOCKS=false`, MSW is never loaded or started.

---

## 3. Shared API Contract Implemented

All TypeScript interfaces live in `src/types/api.ts` and match the shared contract without renaming or inventing fields:

| Method & Path | Usage |
|---|---|
| `GET /competitions?q=&page=1&page_size=10` | Home discovery feed & search |
| `GET /competitions/{competition_id}` | Competition detail page (HACK@HUSTLY ID: `1bc0393a-5b01-4608-9a4d-13d2ec9d479e`) |
| `POST /chat` | Floating Hustly Ask AI assistant |
| `GET /conversations` | Conversation history drawer & Notification Center |
| `GET /conversations/{conversation_id}` | Conversation thread messages |
| `POST /issues` | Request organizer verification from a conflict or insufficient-info answer |
| `GET /issues?competition_id=&status=` | Organizer AI Inbox list (polled every 5s) |
| `GET /issues/{issue_id}` | Active issue detail updates |
| `POST /issues/{issue_id}/follow` | Follow a verification issue to receive official updates |
| `PATCH /issues/{issue_id}/status` | Mark issue as `under_review` |
| `POST /issues/{issue_id}/resolve` | Publish official verified organizer answer & notify followers |
| `POST /issues/{issue_id}/reject` | Reject an invalid verification request with reason |
| `GET /notifications` | Notification bell popover & Notification Center (polled every 5s) |
| `PATCH /notifications/{notification_id}/read` | Mark notification as read |
| `POST /demo/reset` | Reset mock demo state |
| `GET /health` | Health probe |

- All timestamps use ISO 8601 and are formatted in **`Asia/Ho_Chi_Minh`** (`src/lib/date.ts`).
- Polling interval for notifications and active issues: **5 seconds** (`POLLING_INTERVAL_MS = 5000`).
- Error format handled: `{"error":{"code":"string","message":"string"}}`.

---

## 4. End-to-End 12-Step Demo Walkthrough

With `NEXT_PUBLIC_USE_MOCKS=true`, state persists in `localStorage` (`hustly_ask_mock_db_v1`) across page refreshes. Click **Reset Demo** in the top prototype toolbar at any time to restore the initial state.

1. Ensure the role switcher is set to **Participant A** and open **HACK@HUSTLY** (`/competitions/1bc0393a-5b01-4608-9a4d-13d2ec9d479e` or `/c/6Egf9ne6yu`).
2. Click the circular **Hustly Ask** button at the bottom-right and ask: *"Hạn nộp bài là khi nào?"*
3. Hustly Ask displays a **CONFLICT** comparison card: Booklet Trang 6 (`19/12/2026 — 23:59`) vs Build Phase Cấu hình cuộc thi (`19/12/2026 — 21:00`).
4. Click **"Yêu cầu BTC xác minh"** (`POST /issues`). The message transitions to **PENDING_VERIFICATION** with the 4-step stepper (`Phát hiện → Đã gửi BTC → Đang xem xét → Đã xác minh`).
5. Switch the top role selector to **Participant B**, open the assistant, and ask with different wording: *"Tại sao deadline trong booklet và website khác nhau?"*
6. Both questions are automatically grouped into **one issue** in the Organizer AI Inbox.
7. Unique affected user count updates to **2** (`unique_user_count: 2`).
8. Switch back to **Participant A** and ask about the deadline again — `message_count` increments, while **`unique_user_count` remains 2** (deduplicated per user).
9. Switch role to **Organizer**, open **AI Inbox** (`/organizer`), and inspect the grouped deadline issue (AI Summary, both anonymized questions, Source A vs Source B, impact, suggested response, activity history).
10. Optionally click **"Đánh dấu đang xem xét"**, edit/review the official answer, click **"Công bố câu trả lời"**, confirm the modal (`"Bạn sắp gửi câu trả lời chính thức tới 2 người đang theo dõi vấn đề này."`), and publish (`POST /issues/{id}/resolve`).
11. Switch to **Participant A** and **Participant B** — both receive unread notifications in the Navbar bell popover and `/notifications` linking directly back to their conversation.
12. Ask *"Hạn nộp bài là khi nào?"* again — Hustly Ask now returns the **VERIFIED** official answer card immediately.

> **Testing additional AI states:**
> - *"Có bắt buộc phải biết lập trình không?"* → `ANSWERED`
> - *"Tôi cần nộp những gì?"* → `CONFLICT` (pre-seeded issue with 17 followers)
> - *"Một đội được có bao nhiêu thành viên?"* → `PENDING_VERIFICATION` (`under_review`)
> - *"BTC có tài trợ cloud credit không?"* → `INSUFFICIENT_INFORMATION` (creates a custom issue on demand)
> - *"test error"* → `ERROR` state with preserved user input and retry button

---

## 5. Architecture & Visual Asset Notes

```text
src/
├── app/                     # Next.js App Router pages (/, /competitions/[id], /c/[shortCode], /organizer, /notifications)
├── components/
│   ├── assistant/           # FloatingAssistant, ResponseCard (all 6 states), VerificationStepper, SourcesAccordion
│   ├── competitions/        # HomeDiscovery, CompetitionCard, CompetitionDetail, CompetitionImage
│   ├── layout/              # DemoToolbar, Navbar, HustlyLogo, Footer
│   ├── notifications/       # NotificationPopover, NotificationCenter
│   ├── organizer/           # OrganizerDashboard, IssueCard, IssueDetailPanel, PublishConfirmModal
│   └── providers/           # AppProviders (MSW + TanStack Query), ToastProvider
├── data/                    # Sanitized public competitions dataset (zero PII, test records removed)
├── hooks/                   # TanStack Query hooks with 5s polling
├── lib/                     # Centralized api-client.ts, date.ts (Asia/Ho_Chi_Minh), constants.ts, utils.ts
├── mocks/                   # MSW handlers, localStorage state engine, HACK@HUSTLY knowledge base
├── store/                   # Zustand stores (demo role + assistant UI state)
└── types/                   # Shared API contract TypeScript definitions
```

### Asset & Data Sanitization Notes
- Competition data is derived exclusively from public sanitized records (`03_COMPETITIONS_CLEAN.json`), removing test entries (`HT Test 1`, `mega cooking`, `testing2`, etc.) and stripping any personal contact details or private user profiles.
- The Hustlyspace geometric fan mark (`src/components/layout/HustlyLogo.tsx`) and offline fallback key visuals (`src/components/competitions/CompetitionImage.tsx`) are rebuilt as lightweight inline vector components; public competition images load from `files.hustlyspace.com` with graceful fallback.
- Participant avatar strips on competition detail cards use stylized letter chips instead of real user avatars.
