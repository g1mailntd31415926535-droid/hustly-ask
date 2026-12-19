# Hustly Ask • Handoff cho frontend

Chép client.ts và types.ts cùng thư mục vào frontend, ví dụ src/lib/hustly/. Tạo client mới khi đổi vai. SDK dùng fetch và không có dependency. Không cần chạy Python khi phát triển bằng mock.

- types.ts do export_contract.py sinh từ schema FastAPI. openapi.json là hợp đồng đầy đủ.
- mock-data.json là danh sách 16 bước gọi thử với role, method, path, body và response đã ghi lại từ một DB tạm. Các ID sinh trong lần chạy đó chỉ dùng trong mock. Hãy dùng ID trả về từ backend thật khi tích hợp.
- competitions.json là mảng bản ghi công khai cho 204 cuộc thi, cùng kiểu với items của GET /competitions. Ảnh là URL gốc, có thể không còn hiệu lực. Dùng ảnh dự phòng. Đây là snapshot tháng 12/2026. Không dựa vào status thô để kết luận còn nhận đăng ký.
- smoke.mjs kiểm tra SDK trên DB thử nghiệm riêng. Node 22.18+ với hỗ trợ TypeScript. Script tạo dữ liệu và duyệt một câu trả lời, không chạy với dữ liệu thật.

## Prompt cho Gemini

Hãy giữ giao diện hiện tại. Dùng types.ts và client.ts đính kèm làm chuẩn. Khi NEXT_PUBLIC_USE_MOCKS=true, dùng MSW xử lý request dựa trên mock-data.json và competitions.json, lưu trạng thái theo vai. Khi false, tắt worker giả lập và truyền NEXT_PUBLIC_API_URL tới hustlyApi. Không sửa tên trường, không thay lỗi kết nối bằng câu trả lời giả. Chỉ dùng X-Demo-User trong demo. Không gửi API key đến trình duyệt. Khi đổi vai, hủy truy vấn đang chờ và tách cache theo role, competition_id và conversation_id. UI nên hiển thị nguồn cũ bên dưới quyết định mới của BTC, ghi rõ đây là bản thử nghiệm. Hiện thông báo xác minh thành công sau phản hồi HTTP 200.

## Cấu hình Next.js

```dotenv
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000/api/v1
NEXT_PUBLIC_USE_MOCKS=false
```

```ts
import { hustlyApi, HACK_ID } from './lib/hustly/client'
const api = hustlyApi('participant_a', process.env.NEXT_PUBLIC_API_URL)
const result = await api.chat({
  competition_id: HACK_ID, conversation_id: null, message: '21h hay 23h59 mới hết hạn?'
})
// Sau khi người dùng nhấn nút chuyển BTC
if (result.type === 'conflict') await api.report(result.message_id)
```

## Quy tắc tích hợp

- Base URL local http://127.0.0.1:8000/api/v1. Body JSON. Lỗi có dạng {"error":{"code":"string","message":"string"}}.
- Header X-Demo-User nhận participant_a, participant_b hoặc organizer. GET health và danh mục không cần header. Cả ba vai đều giả lập, không dùng làm đăng nhập công khai.
- HACK@HUSTLY có UUID 1bc0393a-5b01-4608-9a4d-13d2ec9d479e. Thời gian ISO 8601, hiển thị Asia/Ho_Chi_Minh.
- Nếu chat từ trang chủ, có thể gửi competition_id=null. Kết quả tìm kiếm chứa sources loại competition, id là UUID cuộc thi. Mở hội thoại mới với ID cụ thể khi chọn sự kiện. Chat nối tiếp dùng conversation_id cũ. Khi chuyển sang cuộc thi khác, gửi conversation_id=null.
- answered là trả lời theo tài liệu. conflict là có thông tin khác nhau. insufficient_information là chưa đủ căn cứ. Hai trạng thái cuối có thể hiển thị nút chuyển BTC khi đã chọn cuộc thi. Chưa hiển thị “đã gửi” đến khi POST /issues thành công.
- pending_verification nghĩa là vấn đề đã được gửi trước đó. Nếu người hỏi chưa theo dõi, hiển thị nút theo dõi. Dùng GET /issues với vai thí sinh để lấy danh sách mình theo dõi. POST /issues/{id}/follow gắn câu hỏi mới nhất của người đó khi lần đầu tham gia. Để thêm câu hỏi riêng đã hỏi tiếp, gọi POST /issues với message_id của phản hồi mới. Gửi lại cùng message_id không tăng số đếm.
- verified hiển thị câu trả lời đã duyệt trong demo, kèm nguồn official_answer. Không suy rộng thành xác nhận thật của Hustly. Nếu issue.status=rejected hiển thị lý do trong official_answer và cho phép hỏi lại.
- BTC thấy related_questions và suggested_answer. Hai trường này được ẩn trong phản hồi cho thí sinh. Trang BTC hiển thị riêng số người, số tin và số theo dõi. Khi xác nhận chỉ gửi source_ids có trong issue.sources. Không hiển thị câu đề xuất như phán quyết cuối.
- Poll 5 giây cho GET /notifications, danh sách vấn đề và GET /conversations/{id} đang mở. Không hỏi lại bằng POST /chat để cập nhật. Khi resolve hoặc reject, thông báo trong app được lưu cho từng người theo dõi. Không gửi ra ngoài.
- GET /competitions hỗ trợ q, page (từ 1), page_size (1–250). Có thể tải 204 mục và lọc bằng giao diện. GET /issues hỗ trợ competition_id và status. Bỏ qua tham số khi chưa lọc.
- Phiên demo: gửi `X-Demo-Session` (khớp `^[A-Za-z0-9_-]{8,64}$`, tạo bằng POST /demo/session) cùng X-Demo-User cho mọi request. Thiếu header → namespace `legacy`; sai định dạng → 400 `invalid_session`. POST /demo/reset cho mọi vai demo của phiên và chỉ xóa dữ liệu của phiên trong header (thiếu header → 400 `session_required`). Giữ nguyên dữ liệu cuộc thi.
- ChatResponse bổ sung `basis`, `scope`, `scope_label`, `verified_scope_label`, `history`, `unanswered_parts`, `parts`; Issue bổ sung `scope`, `scope_label`, `decision_brief` (chỉ organizer), `question_count`. GET /competitions/{id}/corrections trả kết luận đã duyệt của phiên. Chi tiết: CONTRACT_V2.md ở gốc repo.
- Các thao tác theo dõi và xử lý đều dùng issue.id. PATCH /issues/{id}/status nhận {"status":"under_review"}. POST /issues/{id}/resolve nhận {"official_answer":"...","source_ids":[]}. POST /issues/{id}/reject nhận {"reason":"..."}. PATCH /notifications/{id}/read không cần body.

## Luồng kiểm tra khi ráp

B hỏi “Em phải nộp những gì?” → B gửi xác minh → A hỏi “Vòng Build Phase cần nộp pitch deck hay chỉ cần Founder Memo và video?” → A theo dõi → BTC thấy 1 vấn đề, 2 người, 2 câu, 2 theo dõi → BTC chuyển đang xử lý → BTC duyệt → A và B mỗi người 1 thông báo → hỏi lại cùng nghĩa nhận verified. Hỏi “sửa link Drive sau khi nộp” hoặc “vượt số slide có bị trừ điểm” KHÔNG được verified. “Hạn nộp bài?” trả 21:00 19/12 (official_notice + history 23:59). “Hạn đăng ký?” trả 13/12 20:00.
