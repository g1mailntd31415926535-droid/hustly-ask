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

## 4. Phiên giám khảo, nguồn Final và luồng demo

### Phiên demo (mỗi người thử một không gian riêng)
- Lần đầu mở web, frontend tự tạo một **lượt demo** (`X-Demo-Session`, lưu ở localStorage `hustly-demo-session`). Ba vai Participant A, Participant B, Organizer dùng chung lượt đó nhưng có lịch sử chat và thông báo riêng.
- Backend tách theo lượt: hội thoại, yêu cầu xác minh, người theo dõi, quyết định BTC, thông báo, đính chính. Dữ liệu cuộc thi dùng chung, chỉ đọc. Request không có header thuộc namespace `legacy`.
- **Lượt demo mới**: tạo lượt trống. **Reset Demo**: có xác nhận, chỉ xóa lượt hiện tại.
- Các tab cùng một trình duyệt dùng chung lượt demo. Muốn hai lượt độc lập thì dùng hai profile hoặc hai trình duyệt khác nhau.
- Session id không phải là xác thực: ai biết id thì xem được lượt đó. Vai A/B/BTC là vai mô phỏng.

### Nguồn HACK@HUSTLY
- `backend/data/public.json`: snapshot công khai đã làm sạch (204 cuộc thi). Chỉ HACK@HUSTLY có booklet và updates.
- `backend/data/hack_final_manual.json`: **dữ kiện đối chiếu thủ công** từ Booklet Final và thông báo IMPORTANT DATES 17/12. Đây không phải trích nguyên văn PDF.
  - Hạn nộp bài: 21:00 19/12/2026 (giờ VN). Bản 16/12 ghi 23:59, đã được đính chính và vẫn xem lại được ở mục lịch sử.
  - Hạn đăng ký: 20:00 13/12, khác với hạn nộp bài.
  - Hồ sơ: thư mục Drive đúng 2 file (Founder memo tối đa 1 trang A4, video tối đa 3 phút).
- Mô tả vòng Build Phase vẫn nhắc "pitch deck tối đa 10 slide", trái với yêu cầu 2 file. Đây là xung đột thật để BTC đối chiếu, không phải hai lựa chọn hợp lệ.
- Thông tin tài khoản demo ở trang 12 booklet không được đưa vào chỉ mục.

### Nhãn căn cứ
- **Theo thông báo chính thức**: câu trả lời dựa trên nguồn của BTC đã công bố, ví dụ hạn 21:00.
- **Đã được BTC xác minh**: chỉ hiện khi Organizer đã duyệt đúng phạm vi câu hỏi (ví dụ "Hồ sơ cần nộp (Build Phase)"), trong đúng lượt demo, và bằng chứng chưa đổi phiên bản. Câu hỏi về sửa link sau khi nộp, số slide, trừ điểm hay nộp muộn không được hưởng dấu xanh của quyết định về hồ sơ.

### Luồng demo chính
1. Mở trang HACK@HUSTLY, vai **Participant B**, bấm nút tròn Hustly Ask, hỏi *"Em phải nộp những gì?"*. Bot báo xung đột A/B (2 file hay pitch deck). Bấm **Yêu cầu BTC xác minh**, trạng thái chuyển thành "Đã gửi".
2. Vai **Participant A**, hỏi *"Vòng Build Phase cần nộp pitch deck hay chỉ cần Founder Memo và video?"*, bấm **Thêm câu hỏi của tôi vào nhóm & theo dõi**.
3. Vai **Organizer**, mở **AI Inbox**: 1 việc, 2 người, 2 câu. Đọc nguồn A/B (trích nguyên văn + ảnh cắt từ nguồn thật, bấm ảnh để phóng to), chọn một phương án, sửa bản nháp, bấm **Xem trước thông báo** rồi **Phê duyệt và công bố**.
4. A và B mỗi người nhận 1 thông báo. Hỏi lại cùng ý sẽ nhận câu trả lời "Đã được BTC xác minh". Tab Rounds hiện khối "BTC (vai mô phỏng) đã chốt".
5. Kiểm tra chống xác minh nhầm: hỏi *"Có được nộp lại hồ sơ để sửa link Drive sau khi đã nộp lần đầu không?"*. Kết quả không có dấu xanh.

### Ảnh minh chứng trong AI Inbox

Trích dẫn và ảnh được tạo **offline** bằng `tools/evidence` (pdf.js + Chrome headless), không render lúc chạy server:

```bash
cd tools/evidence && npm install
node build-evidence.mjs hack_hustly.spec.json --doc booklet_final=<đường dẫn Booklet Final.pdf>
```

- Kết quả: ảnh PNG trong `frontend/public/evidence/hack/`, danh mục `backend/data/evidence/hack_hustly.json` (trang, trích nguyên văn, vùng tô sáng, sha256 tài liệu). Mục không đổi sẽ được bỏ qua.
- **Không commit file PDF** (trang 12 có tài khoản demo). Script đối chiếu sha256 với `hack_final_manual.json`.
- Backend kiểm tra lại khi khởi động: nội dung web đổi hoặc sha256 tài liệu khác thì ảnh bị gắn `stale`; nguồn chưa có tài liệu gốc (Booklet 16/12) hiện trạng thái "chưa có ảnh".
- API mới cho Organizer: `Source.evidence[]`, `Source.excerpt_kind`, `Issue.decision_options[]`, `Issue.decision_basis_ids`, `Issue.activity[]`; `POST /issues/{id}/resolve` nhận `option_id` (một id trong `decision_options` hoặc `custom`, sai sẽ trả 422).

## 5. Kiểm thử

```bash
cd backend && .venv/Scripts/python -m pytest -q    # regression P0 nằm ở tests/test_p0_regressions.py
cd frontend && npx tsc --noEmit && npm run lint && npm run build
```
Test backend chạy với `LLM_PROVIDER=local`, đồng hồ được inject, DB tạm riêng. Thứ tự deploy: **backend trước** (CORS phải cho phép `X-Demo-Session`), sau đó mới đến frontend. Kiểm tra `/api/v1/health` có `overlays` chứa id HACK@HUSTLY.

### Giới hạn thực
- Bộ phân loại phạm vi dựa trên quy tắc cộng gợi ý của LLM. Cách hỏi lạ có thể rơi vào "chưa đủ thông tin" nhưng không bao giờ thành "đã xác minh".
- Render gói free ngủ khi không có truy cập. Lần đầu mở sau khi ngủ mất khoảng 30–60 giây, và dữ liệu demo có thể mất khi server khởi động lại.
- Ngoài HACK@HUSTLY, các cuộc thi chưa kết nối BTC nên bot không nói "đã gửi BTC".

---

## 6. Deployment & Security Checklist

- Set `DEMO_MODE=false` in production and provide three distinct `>=24`-character `PARTICIPANT_A_TOKEN`, `PARTICIPANT_B_TOKEN`, `ORGANIZER_TOKEN` server secrets (or plug in real Hustlyspace OAuth/JWT middleware).
- Set `CORS_ORIGINS` strictly to your deployed frontend origin(s).
- Keep SQLite on a persistent volume with a single Uvicorn worker, or switch `DATABASE_URL` to PostgreSQL with `psycopg` for horizontal scaling.
- Never commit `.env`, `.env.local`, API keys, `node_modules`, or `.venv`.
