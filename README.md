# Jarvis Mini • Bot AI Đôi Mắt Biểu Cảm (Di động / PWA)

Phần mềm trợ lý AI tối ưu cho màn hình điện thoại, thiết kế theo đúng đôi mắt xanh cyan phát sáng cùng 7 chấm sóng âm bên dưới.

## Tính năng chính
- **Đôi mắt biểu cảm 10 cảm xúc**: Bình thường, Vui vẻ, Buồn, Ngạc nhiên, Suy nghĩ, Nghiêm nghị, Buồn ngủ, Yêu thích (trái tim), Lắng nghe, Đang nói — tự động chớp mắt, nhìn theo ngón tay và chuyển cảm xúc theo hội thoại.
- **Tương tác Mic, Loa & Video**:
  - Nút **Bật/Tắt Mic** (nhận diện giọng nói tiếng Việt `vi-VN` + 7 chấm sóng âm nhấp nháy theo âm thanh thật).
  - Nút **Bật/Tắt Loa** kèm **nút Tăng (`+`) / Giảm (`−`) âm lượng**, thanh trượt, chỉnh tốc độ nói và chọn giọng đọc.
  - Nút **Bật/Tắt Camera Video**: khi bật, **video hiện đúng ở một nửa màn hình phía dưới (50%)**, đôi mắt Jarvis nằm ở nửa trên (50%). Có nút đổi camera trước/sau, chụp & phân tích khung hình và chế độ xem trước.
- **Bộ nhớ thư mục điện thoại (IndexedDB)**:
  - Thêm tệp (`+ Thêm tệp`), thêm thư mục (`+ Thêm thư mục`), thêm ghi chú nhanh (`+ Ghi chú`), cập nhật/đồng bộ thư mục (`↻ Cập nhật`).
  - Tìm kiếm, xem trước nội dung, bật/tắt sử dụng từng tệp cho AI, **nút xóa từng nội dung / từng thư mục / xóa hết**.
- **Kết nối Internet & nguồn thông tin**:
  - Nút **Bật/Tắt Internet** riêng biệt (chuyển rõ giữa `AI Online` và `Offline`).
  - Khi bật mạng: tra cứu **Wikipedia tiếng Việt**, **thời tiết trực tuyến Open-Meteo**, thêm/xóa **nguồn web tùy chỉnh**, và tùy chọn gắn **Google Gemini API** hoặc **OpenAI-compatible API** (key lưu riêng trên thiết bị).
  - Khi tắt mạng: chỉ sử dụng dữ liệu trên máy.
- **Danh sách các mục trò chuyện**:
  - Tạo nhiều mục trò chuyện, đổi tên mục, tự động lưu mọi câu hỏi và câu trả lời kèm nhãn nguồn.
  - **Nút xóa cho từng câu hỏi, từng mục trò chuyện, và xóa tất cả**.
- **Sắp xếp gọn trong nút bánh răng ⚙**: Giữ màn hình chính sạch sẽ đúng như mẫu đôi mắt.
- **Xuất tạo ra màn hình chính**: Hỗ trợ cài đặt thành ứng dụng PWA (`manifest.webmanifest`, `sw.js`, bộ icon PNG đôi mắt cyan), tải file `jarvis-mini.html` độc lập, và sao lưu/khôi phục JSON.

## Cấu trúc thư mục
- `index.html` — Giao diện chính (chạy PWA)
- `styles.css` — Hệ thống giao diện tối OLED, biểu cảm đôi mắt, bố cục chia đôi 50/50
- `app.js` — Bộ xử lý cảm xúc, mic/loa/camera, IndexedDB, tra cứu bộ nhớ & Internet, quản lý trò chuyện
- `manifest.webmanifest` & `sw.js` — Cấu hình PWA & chạy offline
- `icons/` — Bộ biểu tượng đôi mắt xanh cyan phát sáng (`192`, `512`, `maskable`, `apple-touch-icon`, `svg`)
- `jarvis-mini-standalone.html` — Phiên bản gộp tất cả trong **1 file HTML duy nhất**

## Cách đưa lên điện thoại & xuất ra màn hình chính
1. **Cách tốt nhất (dùng đầy đủ Mic, Camera, PWA):**
   - Đưa thư mục `jarvis-mini/` lên một host **HTTPS** miễn phí (ví dụ: GitHub Pages, Netlify, Cloudflare Pages hoặc Vercel).
   - Mở đường dẫn `https://...` bằng **Chrome (Android)** → nhấn `⋮` → **Thêm vào màn hình chính / Cài đặt ứng dụng**.
   - Trên **iPhone (Safari)** → nhấn **Chia sẻ (□↑)** → **Thêm vào MH chính**.
2. **Cách dùng nhanh 1 file:**
   - Mở `jarvis-mini-standalone.html` bằng trình duyệt.
   - *Lưu ý:* Nếu mở trực tiếp qua đường dẫn `content://` trên Android, Chrome sẽ chặn quyền Micro & Camera (`not-allowed`). Dùng `https://` hoặc `localhost` để mở khóa đầy đủ Mic & Camera.
