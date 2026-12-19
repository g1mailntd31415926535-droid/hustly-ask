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

## Thử demo

POST /api/v1/chat với X-Demo-User là participant_a và Content-Type là application/json.

~~~json
{"competition_id":"1bc0393a-5b01-4608-9a4d-13d2ec9d479e","conversation_id":null,"message":"Hạn nộp là 21h hay 23h59?"}
~~~

1. A thấy các nguồn ghi khác nhau. Câu trả lời nhắc ưu tiên mốc sớm. Tới khi A nhấn yêu cầu xác minh, dùng POST /issues với message_id của câu trả lời.
2. B hỏi “22h nộp bài có còn được không?” rồi POST /issues/{id}/follow. Hai tài khoản chỉ tạo một yêu cầu. Chỉ đếm những người đã gửi hoặc theo dõi, tránh tự động gửi câu hỏi riêng.
3. Organizer đọc GET /issues rồi PATCH /issues/{id}/status. Sau khi xem chứng cứ và biên tập, dùng POST /issues/{id}/resolve, hoặc POST /issues/{id}/reject kèm reason.
4. Kiểm tra GET /notifications với hai vai và hỏi lại. Khi nguồn tương ứng thay đổi, hệ thống kiểm tra phiên bản để không dùng lại quyết định cũ cho câu hỏi mới. Lịch sử quyết định cũ vẫn lưu. Dùng POST /demo/reset với organizer để xóa toàn bộ hoạt động demo và phục hồi trạng thái thử từ đầu.
5. docs/mock-data.json có đủ 16 lệnh mẫu, request và response thực. Không dùng lại UUID hội thoại hay yêu cầu của bản mẫu trên database đang chạy.

## Dữ liệu

- data/public.json chứa dữ liệu công khai được chọn lọc. hustly.db là SQLite đã tạo sẵn, không chứa phiên demo. Khi khởi động, app đọc JSON vào chỉ mục trong RAM và đồng bộ bảng SQLite. Nếu thiếu DB sẽ tự tạo. Chỉ mục tìm kiếm được tạo từ JSON nên cập nhật JSON rồi khởi động lại, tránh sửa nội dung trực tiếp trong DB.
- Gói crawl cung cấp ID để đối chiếu. Phase 2 cung cấp 204 cuộc thi sau lọc, 895 vòng, 201 trường registrationMethod bằng external_form. Phase 3 chỉ có 100 bản ghi ở trang đầu, trùng 87 ID sạch. Chỉ hợp nhất các trường xác định của ID khớp, thời điểm cập nhật không cũ hơn. Đây là dữ liệu lưu ngày 17–18/12/2026, không theo dõi website trực tiếp. Trường status là nhãn gốc có thể đã cũ. Ngày đóng pool không được coi là ngày hết hạn nộp.
- HACK@HUSTLY có 12 trang trích từ PDF người dùng cung cấp. Chưa khẳng định file này là bản mới nhất. Cấu hình 14:00 UTC tương ứng 21:00 UTC+7. Các cuộc khác dùng trường công khai sẵn có, không tự suy ra diễn giả, địa chỉ hay mức phí.
- Tạo lại dữ liệu bằng python ingest.py /duong/dan/thu-muc khi có 3 ZIP gốc và HACK@HUSTLY-Booklet.pdf. Script nhận cả tên có hậu tố (1). Không chạy mã từ ZIP. Sau khi khởi động lại, các bản ghi thay đổi được lập chỉ mục lại. Muốn xây tập hoàn toàn khác, dùng DATABASE_URL mới. Không nhập file gốc chứa thông tin cá nhân vào kho mã.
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

Đây là bản thử, không đưa DEMO_MODE=true lên Internet như hệ thống tài khoản thật. Vai demo do client chọn và dùng chung một DB, gồm cả quyền reset. Nếu cần trình diễn cho nhiều nhóm, tách bản chạy và database từng nhóm, đặt reverse proxy có kiểm soát truy cập, giới hạn chi phí và CORS_ORIGINS đúng miền frontend. Với DEMO_MODE=false, header giả lập bị bỏ qua. Ba biến *_TOKEN phải khác nhau và dài ít nhất 24 ký tự, chỉ gửi dưới dạng Bearer từ máy chủ tin cậy. Đây là chế độ thử có khóa tĩnh, chưa có xác thực tài khoản Hustly hay phân quyền nhiều tổ chức. Dùng một worker với SQLite. PostgreSQL cần cài driver psycopg và kiểm thử riêng. Không chứa .env, khóa API hoặc dữ liệu đăng nhập.
