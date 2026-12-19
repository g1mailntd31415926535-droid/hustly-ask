# Hustly Ask — API contract v2 (điều phối, 19/12/2026)

Hợp đồng chung giữa Backend và Frontend cho đợt sửa P0/P1. Backend là nguồn sự thật:
nếu cần đổi, sửa file này + `backend/docs/types.ts` và ghi lý do ở cuối file.
Mọi trường mới là **bổ sung** (additive); trường cũ giữ nguyên nghĩa.

## 1. Phiên demo (P0-3)
- Header `X-Demo-Session: <id>`; id khớp `^[A-Za-z0-9_-]{8,64}$`. Gửi kèm **mọi** request (cùng `X-Demo-User`).
- Thiếu header → namespace `legacy` (giữ dữ liệu cũ, không trộn với phiên mới). Header sai định dạng → 400 `invalid_session`.
- Mọi dữ liệu ghi (conversations, messages, issues, khóa gộp active_key, questions, followers, official answers, notifications, audit, corrections) gắn với session. Tài liệu cuộc thi/nguồn dùng chung, chỉ đọc.
- `POST /api/v1/demo/session` → `{ "session_id": "..." }` (tạo id mới ngẫu nhiên, không cần body).
- `POST /api/v1/demo/reset` → chỉ xóa dữ liệu của session trong header. Không có header (legacy) → 400 `session_required`. Không bao giờ xóa phiên khác.
- CORS: cho phép header `X-Demo-Session`.
- Frontend: tạo session id khi chưa có (localStorage `hustly-demo-session`), gửi header, mọi queryKey TanStack chứa `[sessionId, demoUser, ...]`; persisted Zustand key phải theo session (đổi phiên → không mang conversation id cũ). Nút "Bắt đầu lượt demo mới" gọi `/demo/session`; "Reset Demo" có confirm và chỉ reset phiên hiện tại.

## 2. ChatResponse bổ sung (P0-1, P0-2)
```ts
type Basis = "source" | "official_notice" | "btc_verified" | "none";
interface ChatResponse {
  // ... trường cũ: message_id, conversation_id, competition_id, type, answer, sources, recommended_action, issue
  basis: Basis;                 // căn cứ của phần trả lời chính
  scope: string | null;         // khóa phạm vi hẹp, vd "submission.required_files", "due.build", "edit_after_submit"
  scope_label: string | null;   // nhãn tiếng Việt cho phạm vi, vd "Hồ sơ cần nộp (Build Phase)"
  verified_scope_label: string | null; // CHỈ khác null khi type=="verified": đúng phạm vi BTC đã duyệt
  history: Array<{              // đính chính đã biết (không phải xung đột đang mở)
    label: string;              // "Hạn nộp bài"
    previous_value: string;     // "23:59 ngày 19/12/2026"
    previous_source: string;    // "Booklet (bản 16/12) • tr. 6, 10"
    current_value: string;      // "21:00 ngày 19/12/2026"
    current_source: string;     // "Booklet Final • tr. 6, 10; Thông báo IMPORTANT DATES 17/12"
    note: string;               // "Bản trước ghi 23:59, đã đính chính"
  }>;
  unanswered_parts: string[];   // các ý trong câu hỏi chưa có nguồn/chưa được duyệt (câu nhiều ý)
}
```
Quy tắc: `type=="verified"` ⇔ có official answer do Organizer duyệt trong **cùng session**, **cùng scope**, version bằng chứng còn khớp. Mọi trường hợp khác (pending, under_review, rejected, stale, scope khác) không được là verified. Đính chính theo Booklet Final = `basis:"official_notice"`, `type:"answered"`, không phải verified.

## 3. Issue bổ sung
`Issue` thêm `scope`, `scope_label`, `decision_brief` (1–2 câu: BTC cần quyết định điều gì), `suggested_answer` (ngắn, chỉ từ nguồn hợp lệ, có thể null), `question_count` (số câu đã chuyển), giữ `unique_user_count`, `follower_count`. Trạng thái giữ: `pending | under_review | resolved | rejected` (+ stale nếu backend có).

## 4. Đính chính tại trang (P1-1)
`GET /api/v1/competitions/{id}/corrections` (theo session) →
```ts
Array<{
  id: string; scope: string; scope_label: string;
  round_name: string | null;        // vòng áp dụng, vd "Build Phase"
  conclusion: string;               // phần BTC đã duyệt (không chứa câu hỏi/tên người dùng)
  resolved_at: string;              // ISO
  organizer_label: string;          // "BTC (vai mô phỏng)"
  source_titles: string[];
  status: "current" | "needs_recheck";
  previous: Array<{ conclusion: string; resolved_at: string; status: string }>;
}>
```

## Nhật ký thay đổi hợp đồng
- 19/12 Backend: bổ sung (additive) `ChatResponse.parts: Array<{scope: string|null; scope_label: string; type: <như ChatResponse.type>; answer: string}>` — từng phần của câu nhiều ý. Quy tắc `type` cho câu nhiều ý: có phần `pending_verification` → pending; else có `conflict` → conflict; else có `insufficient_information` → insufficient (và `unanswered_parts` liệt kê nhãn các phần đó); chỉ khi MỌI phần đã duyệt → `verified`. Nếu chỉ một phần được duyệt: type KHÔNG là verified, phần đó có `parts[i].type=="verified"`. `scope`/`scope_label` của response = phần chính (phần đầu tiên còn cần BTC, nếu không thì phần đầu).
- 19/12 Backend: scope id thực tế: `due.submission`, `due.registration`, `due.late_policy`, `due.late_exception`, `submission.required_files`, `submission.method`, `submission.folder`, `submission.edit_after_submit`, `submission.memo`, `submission.prototype`, `submission.repo`, `pitch.slide_limit`, `pitch.duration`, `penalty.slide_limit`, `penalty.late`, `penalty.other`, `video.duration`, `team.size`; các chủ đề khác dùng tên chủ đề (vd `code`, `speaker`); câu chưa phân loại → `scope: null`. Vòng thi nằm trong `scope_label`, vd "Hồ sơ cần nộp (Build Phase)".
- 19/12 Backend: `Issue.decision_brief` và `suggested_answer` chỉ có giá trị cho vai organizer (thí sinh nhận null). `question_count` = `message_count`. Không thêm trạng thái `stale` vào Issue; nguồn đổi sau khi duyệt thể hiện qua `corrections[].status == "needs_recheck"`.
- 19/12 Backend: `POST /demo/session` và `/demo/reset` chỉ hoạt động khi DEMO_MODE=true (403 `demo_only`). `/demo/reset` trả `{ok: true, session_id}` (xem mục cập nhật bên dưới về quyền). `GET /competitions/{id}/corrections` chỉ cần `X-Demo-Session` (không cần X-Demo-User).
- 19/12 Backend: câu hỏi trạng thái ("Mình đã gửi câu hỏi chưa?") trong hội thoại mới trả `answered`, `scope: null`, liệt kê các yêu cầu người đó đang theo dõi trong phiên (hoặc "chưa có yêu cầu đang mở").
- 19/12 Backend: `GET /api/v1/health` trả thêm `overlays: string[]` (id cuộc thi đã nạp bản trích Final, vd `["1bc0393a-…"]`) để kiểm tra deploy; `status` giữ nguyên `"ok"`.
- Lưu ý triển khai: deploy backend TRƯỚC frontend gửi `X-Demo-Session` (backend cũ không cho header này trong CORS preflight). Image Docker phải chứa `data/*_manual.json` (đã sửa Dockerfile/.dockerignore).
- 19/12 Backend (theo yêu cầu Frontend): `Issue.viewer_has_joined: boolean` (người gọi đã có câu hỏi trong nhóm) và `Issue.viewer_is_following: boolean` (người gọi đang theo dõi), tính theo X-Demo-User của request; có trong mọi Issue (ChatResponse.issue, GET /issues, follow, report). Frontend bỏ đoán bằng chuỗi.
- 19/12 Backend: `/demo/reset` cho MỌI vai demo trong phiên (bỏ organizer_only) vì phạm vi đã giới hạn đúng phiên trong `X-Demo-Session`; không header → 400 `session_required`. Frontend vẫn phải confirm trước khi gọi.
- 19/12 Backend: `GET /issues` với vai participant chỉ trả issue người đó đã gửi hoặc theo dõi trong phiên hiện tại (gửi = tự động theo dõi); organizer thấy mọi issue của phiên.
- 19/12 Coordinator: `parts[]` thêm (additive) `basis`, `source_ids` (tập con của `sources[].id`), `issue_id`, `issue_status`, `question` (đoạn câu hỏi của ý đó). Frontend hiển thị "Trạng thái từng ý" khi `parts.length > 1`; dấu xanh chỉ ở ý có `type == "verified"`.
- 19/12 Coordinator: `POST /issues/{id}/resolve` trả 422 `unedited_draft` nếu `official_answer` vẫn là nháp liệt kê phương án ("Nháp để BTC chọn một…").
- 19/12 Coordinator: khi bản Final có cùng chủ đề + cùng giá trị với booklet 16/12, chỉ bản Final làm nguồn; bản 16/12 chỉ còn trong `history` khi giá trị bị thay thế.
