# Hustly Ask • Backend cho bản thi

FastAPI, Pydantic, SQLAlchemy và SQLite. Bản này độc lập với máy chủ Hustlyspace. Câu trả lời "verified" chỉ do vai BTC giả lập duyệt trong bản demo. Không gửi email, không nhắn BTC thật. Chỉ nhập dữ liệu công khai hoặc giả lập.

## Chạy ngay

Giải nén thư mục backend. Máy cần Python 3.11 hoặc 3.12 và mạng khi cài thư viện lần đầu. Windows nên dùng Python 3.12. Chạy Start-Windows.bat, giữ cửa sổ đó mở. macOS/Linux dùng sh start.sh. Hai script tạo .venv, sao chép .env.example thành .env nếu chưa có và nghe trên 127.0.0.1:8000. Tắt bằng Ctrl+C.

- Kiểm tra tại http://127.0.0.1:8000/api/v1/health
- Thử API với Swagger UI tại http://127.0.0.1:8000/docs (giao diện Swagger tải tài nguyên CDN). Nhấn Try it out, nhập x-demo-user là participant_a, participant_b hoặc organizer.
- Không cần ZIP gốc, booklet, database server hay khóa AI để chạy luồng demo. Nếu dùng lệnh thủ công, nhớ tạo .env từ .env.example. Khi thiếu .env và không có biến môi trường, quyền demo bị tắt.
- Nếu cần cài thủ công trên Windows, trong PowerShell ở thư mục backend chạy các dòng dưới đây.

~~~powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
~~~

## Ghép Next.js

Đọc docs/API_CONTRACT.md trước, rồi đưa toàn bộ thư mục docs cho người làm frontend. Dùng docs/client.ts, types.ts. Trong .env.local của Next.js, đặt NEXT_PUBLIC_API_URL=http://127.0.0.1:8000/api/v1 và NEXT_PUBLIC_USE_MOCKS=false. Khởi động lại Next.js. Tắt MSW/worker mock của trình duyệt khi kết nối thật. Không đặt khóa LLM vào frontend.

## Thử demo (phiên giám khảo)

Mọi request gửi kèm `X-Demo-Session: <id>` (tạo bằng POST /api/v1/demo/session) và `X-Demo-User`. Mỗi phiên có A, B, Organizer dùng chung một không gian dữ liệu; phiên khác không thấy gì của nhau. Thiếu header → namespace `legacy` (dữ liệu cũ, không trộn với phiên mới). POST /demo/reset (mọi vai trong phiên) chỉ xoá phiên trong header; không có header → 400 `session_required`.

1. B hỏi “Em phải nộp những gì?” → `conflict` (mô tả Build Phase nhắc pitch deck ≤10 slide, hướng dẫn hồ sơ Booklet yêu cầu đúng 2 file). B gửi xác minh (POST /issues).
2. A hỏi “Vòng Build Phase cần nộp pitch deck hay chỉ cần Founder Memo và video?” → `pending_verification` cùng issue → POST /issues/{id}/follow. Inbox: 1 việc, 2 người, 2 câu, 2 người theo dõi.
3. Organizer PATCH status `under_review` → POST resolve. Mỗi người theo dõi nhận đúng 1 thông báo; hỏi lại cùng nghĩa (VI/EN) → `verified`. GET /competitions/{id}/corrections trả kết luận để hiện tại trang thi.
4. Câu ngoài phạm vi “Có được nộp lại hồ sơ để sửa link Drive sau khi đã nộp lần đầu không?” → KHÔNG verified (scope `submission.edit_after_submit`, chưa có nguồn).
5. “Hạn nộp bài?” → `answered`, `basis: official_notice`, 21:00 19/12/2026 + `history` “Bản trước ghi 23:59, đã đính chính”. Không cần gửi BTC.

Quy tắc xác minh: dấu xanh chỉ khi BTC duyệt đúng scope hẹp (vd `submission.required_files`, `due.submission`, `submission.edit_after_submit`, `pitch.slide_limit`, `penalty.*`) trong cùng phiên và version nguồn còn khớp. Câu nhiều ý được tách `parts`; phần thiếu nguồn nằm trong `unanswered_parts`. Câu được định tuyến bởi độ giống/LLM không bao giờ nhận kết luận đã duyệt.

## Dữ liệu

- data/public.json chứa dữ liệu công khai được chọn lọc. hustly.db là SQLite đã tạo sẵn, không chứa phiên demo. Khi khởi động, app đọc JSON vào chỉ mục trong RAM và đồng bộ bảng SQLite. Nếu thiếu DB sẽ tự tạo. Chỉ mục tìm kiếm được tạo từ JSON nên cập nhật JSON rồi khởi động lại, tránh sửa nội dung trực tiếp trong DB.
- Gói crawl cung cấp ID để đối chiếu. Phase 2 cung cấp 204 cuộc thi sau lọc, 895 vòng, 201 trường registrationMethod bằng external_form. Phase 3 chỉ có 100 bản ghi ở trang đầu, trùng 87 ID sạch. Chỉ hợp nhất các trường xác định của ID khớp, thời điểm cập nhật không cũ hơn. Đây là dữ liệu lưu ngày 17–18/12/2026, không theo dõi website trực tiếp. Trường status là nhãn gốc có thể đã cũ. Ngày đóng pool không được coi là ngày hết hạn nộp.
- HACK@HUSTLY: 12 trang trong public.json là Booklet bản 16/12. Booklet Final (PDF không có trong repo) được nhập thành bản trích có cấu trúc `data/hack_final_manual.json` — dữ kiện đối chiếu thủ công từ Booklet Final + thông báo IMPORTANT DATES 17/12, không phải trích nguyên văn. Overlay chỉ thay trường `due.submission` (23:59 → 21:00, giữ lịch sử); các dữ kiện khác của bản 16/12 giữ nguyên. Phần tài khoản demo trang 12 bị lược khỏi chỉ mục (`index.scrub`). Mâu thuẫn pitch deck (mô tả Build Phase) vs 2 file (Booklet) vẫn là xung đột thật cần BTC chốt.
- Tạo lại dữ liệu bằng `python ingest.py <thư-mục-zip> --booklet <file.pdf> --booklet-label "Booklet (bản 16/12)"` khi có 3 ZIP gốc. Không còn chọn PDF bằng glob hay assert mốc giờ. Không chạy mã từ ZIP. Sau khi khởi động lại, các bản ghi thay đổi được lập chỉ mục lại. Muốn xây tập hoàn toàn khác, dùng DATABASE_URL mới. Không nhập file gốc chứa thông tin cá nhân vào kho mã.
- Thêm tài liệu có lớp chữ bằng hàm pages() trong ingest.py, gắn pages cho đúng item.id, bổ sung title, updated_at theo ISO nếu có, round_id khi có nhiều vòng. Đánh dấu superseded=true cho trang đã bị thay thế rõ ràng. Chưa có OCR ảnh hay tự phát hiện mọi bản đính chính. Kiểm tra trích dẫn trước khi trình bày.

## Truy vấn và AI

Mặc định LLM_PROVIDER=local. Truy vấn tiếng Việt có hoặc không dấu, tiếng Anh, chuẩn hóa một số từ đồng nghĩa, nhận diện ý định và tìm nguồn với BM25 cùng cosine trên từ khóa. Gom theo cuộc thi, chủ đề, vòng, phiên bản nguồn. Câu hỏi lạ chưa phân loại chỉ gộp nếu chuẩn hóa giống nhau. Không dùng câu trả lời cố định giả làm kết quả mô hình. Mốc giờ và điều kiện được trích bằng quy tắc, vì vậy các diễn đạt tự do hoặc câu nhiều ý có thể cần tách câu. Nên thử trước các câu hỏi ngoài bộ mẫu. Kết quả chỉ có giá trị theo nguồn và thời điểm đã lưu.

LLM tùy chọn. Trong .env đặt LLM_PROVIDER=gemini hoặc openai, LLM_API_KEY và LLM_MODEL theo tài khoản rồi khởi động lại. Mô hình hỗ trợ định tuyến câu hỏi chưa nhận diện và chọn trích dẫn cho các nội dung mở. Chỉ nhận đoạn khớp nguồn. Không cho mô hình quyết định thay BTC. Hệ thống xử lý quy tắc xác định trực tiếp, không gọi LLM cho mọi câu. Khi lỗi nhà cung cấp, hệ thống trở về tra cứu cục bộ. Nếu bật, câu hỏi đã lọc cơ bản và các đoạn liên quan có thể được gửi tới nhà cung cấp. Bộ lọc không đảm bảo ẩn mọi dữ liệu cá nhân. Chỉ dùng câu hỏi giả lập khi trình diễn.

Tùy chọn semantic embeddings cần cài riêng sentence-transformers và đặt EMBEDDING_MODEL trỏ vào đường dẫn model đa ngôn ngữ có sẵn trên máy, ví dụ bản local của paraphrase-multilingual-MiniLM-L12-v2. Không tự tải. Không bắt buộc khi chạy demo. Đường dẫn sai làm khởi động thất bại, để trống nếu không có model.

## Kiểm thử và chạy thử trên máy chủ

- python -m pytest -q
- python export_contract.py để tạo lại OpenAPI, type và dữ liệu mẫu trên DB tạm.
- Dùng node docs/smoke.mjs khi server chạy bằng DB thử nghiệm trống. Lệnh ghi và duyệt một yêu cầu. Node 22.18+ hỗ trợ TypeScript. Có thể đổi biến API_URL.
- Docker local, có volume SQLite bền vững

~~~sh
docker build -t hustly-ask .
docker run --rm -p 127.0.0.1:8000:8000 --env-file .env -v hustly-state:/state -e DATABASE_URL=sqlite:////state/hustly.db hustly-ask
~~~

Đây là bản thử, không đưa DEMO_MODE=true lên Internet như hệ thống tài khoản thật. Vai demo do client chọn; dữ liệu ghi được tách theo `X-Demo-Session` (không phải xác thực — ai biết session id thì vào được phiên đó). DB cũ được nâng cấp bổ sung cột khi khởi động (`db.migrate`, chỉ ADD COLUMN, dữ liệu cũ vào `legacy`); sao lưu file DB trước khi deploy, hoàn tác bằng cách khôi phục bản sao. Nếu cần trình diễn cho nhiều nhóm, tách bản chạy và database từng nhóm, đặt reverse proxy có kiểm soát truy cập, giới hạn chi phí và CORS_ORIGINS đúng miền frontend. Với DEMO_MODE=false, header giả lập bị bỏ qua. Ba biến *_TOKEN phải khác nhau và dài ít nhất 24 ký tự, chỉ gửi dưới dạng Bearer từ máy chủ tin cậy. Đây là chế độ thử có khóa tĩnh, chưa có xác thực tài khoản Hustly hay phân quyền nhiều tổ chức. Dùng một worker với SQLite. PostgreSQL cần cài driver psycopg và kiểm thử riêng. Không chứa .env, khóa API hoặc dữ liệu đăng nhập.
