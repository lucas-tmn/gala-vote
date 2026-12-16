# Gala Vote

Web app bình chọn tiết mục văn nghệ cho **Year End Gala 2026** (09-Jan-2027). Khách quét QR trên màn hình, chọn đội, gửi phiếu. Không cần đăng nhập. Top 3 đội nhiều phiếu nhất nhận **Gold, Silver, Bronze**.

## Cách hoạt động

```
Máy chiếu (stage.html)  ──hiện QR──►  Điện thoại khách (vote.html)
        │                                      │ chọn 1 đội, gửi
   MC bấm Mở / Đóng / Công bố                  ▼
        └──────────────►  Supabase (database + hàm kiểm tra phiếu)
```

| Trang | Dùng cho | Ai vào |
|---|---|---|
| `stage.html` | Máy chiếu: QR, đếm ngược, số phiếu, công bố giải. Có thanh điều khiển ẩn ở dưới, di chuột để hiện | Bạn (cần mật khẩu) |
| `admin.html` | Đặt tên đội, reset, xem kết quả chi tiết, xuất CSV | Bạn (cần mật khẩu) |
| `vote.html` | Trang bình chọn trên điện thoại | Khách (qua QR) |

## Mỗi người 1 phiếu: chặn thế nào

Dùng **một QR chung** nên không thể chặn tuyệt đối. Có 4 lớp:

1. **ID thiết bị** (ngẫu nhiên, lưu ở localStorage và cookie, khôi phục lẫn nhau). Database đặt `UNIQUE` trên ID này nên mỗi thiết bị tối đa 1 phiếu, kể cả khi gửi trùng đồng thời.
2. **Kiểm tra ở server:** khách không ghi trực tiếp vào bảng được, chỉ gọi hàm `submit_vote` có kiểm tra mở/đóng, mã phiên, đội hợp lệ.
3. **Mã phiên trong QR:** link chụp lại hoặc chuyển tiếp sẽ vô hiệu sau khi bạn bấm **Reset**. Đóng vote thì mọi phiếu mới bị từ chối.
4. **Gắn cờ nghi trùng:** trang admin báo các phiếu có cùng dấu vân tay trình duyệt. Chỉ để tham khảo, app không tự chặn vì nhiều iPhone cùng đời máy có thể trùng.

**Giới hạn đã biết:** ai dùng tab ẩn danh hoặc xóa hết dữ liệu trình duyệt rồi quét lại vẫn vote thêm được. Với cuộc thi nội bộ, mức này là chấp nhận được. Nếu hai đội sát nhau thì xuất CSV để xem trước khi trao giải.

## Cài đặt (làm 1 lần, khoảng 15 phút)

### Bước 1. Tạo Supabase (miễn phí)
1. Vào <https://supabase.com>, đăng ký tài khoản, chọn **New project**. Chọn vùng gần Việt Nam (ví dụ Singapore). Ghi nhớ mật khẩu database.
2. Vào **SQL Editor → New query**, dán toàn bộ file [`supabase/schema.sql`](supabase/schema.sql), bấm **Run**. Chạy lại nhiều lần vẫn an toàn.
3. Mở [`supabase/set_pin.sql`](supabase/set_pin.sql), **sửa `MAT-KHAU-CUA-BAN` thành mật khẩu của bạn** (từ 6 ký tự), dán vào SQL Editor và Run. Đây là mật khẩu vào trang sân khấu và admin. Không ai khác biết, kể cả trong code.
4. Vào **Project Settings → API**, copy **Project URL** và khóa công khai (`anon public` hoặc `publishable`).

### Bước 2. Điền cấu hình
Sửa [`js/config.js`](js/config.js):
```js
SUPABASE_URL: "https://xxxx.supabase.co",
SUPABASE_ANON_KEY: "khóa công khai vừa copy",
PUBLIC_BASE_URL: "https://lucas-tmn.github.io/gala-vote",   // địa chỉ web sau khi đăng
```
Khóa công khai được phép nằm trong code. Quyền truy cập đã bị khóa bằng các hàm trong `schema.sql`.

### Bước 3. Đăng web lên mạng
Cách 1, GitHub Pages: **Repo → Settings → Pages → Deploy from a branch → `main` / root**. Gói miễn phí yêu cầu repo ở chế độ public. Địa chỉ sẽ là `https://lucas-tmn.github.io/gala-vote/`.
Cách 2, Netlify (như lucky draw): kéo thả cả thư mục vào Netlify.

### Bước 4. Kiểm tra
1. Mở `…/stage.html`, đăng nhập, thấy QR.
2. Mở `…/admin.html`, vào mục **Tên các đội**, nhập tên đội thật, bấm **Lưu**.
3. Bấm **Mở bình chọn**, dùng điện thoại quét QR, vote thử, rồi **Đóng** và thử công bố.
4. Bấm **Reset** để xóa phiếu test.

## Thử giao diện ngay, chưa cần Supabase
Để trống `SUPABASE_URL` trong `config.js` là app chạy **chế độ demo**: dữ liệu chỉ lưu trong trình duyệt, mật khẩu admin là `demo`, hiện dải vàng cảnh báo trên đầu trang.
```bash
python3 -m http.server 8000      # rồi mở http://localhost:8000/stage.html
```
Chế độ demo không chia sẻ dữ liệu giữa các máy, chỉ dùng để xem giao diện.

## Quy trình ngày 09-Jan-2027

**Trước 1–2 ngày**
- Tổng duyệt tại hội trường bằng đúng máy chiếu và Wi-Fi/4G sẽ dùng.
- Supabase gói miễn phí **tạm dừng project nếu không có hoạt động trong 7 ngày**. Hãy mở trang admin hoặc vote thử trong tuần diễn ra tiệc. Nếu bị tạm dừng, vào dashboard bấm Restore.

**Trước giờ chạy**
1. Vào `admin.html`: kiểm tra tên đội, bấm **Reset** (xóa phiếu test, đổi mã QR mới).
2. Mở `stage.html` trên máy chiếu, nhấn **F11** (hoặc nút ⛶) để toàn màn hình. QR hiện từ lúc này để khách quét sớm, điện thoại sẽ tự chuyển khi bắt đầu.

**Khi các đội diễn xong**
1. Chọn thời gian (3/5/10 phút), bấm **▶ Mở bình chọn**.
2. Hết giờ app tự đóng. Muốn đóng sớm bấm **⏹ Đóng**.
3. Bấm **🏆 Công bố** ba lần: Bronze, Silver, Gold (có pháo giấy ở Gold).

**Nếu hòa phiếu trong Top 3:** thanh điều khiển hiện cảnh báo ⚠ và nút **⇄**. Ban giám khảo quyết định đội nào xếp trên, bạn bấm ⇄ để đổi chỗ **trước khi** công bố. Lưu ý: thứ tự đã hoán đổi không được lưu, tải lại trang sân khấu sẽ mất.

**Dự phòng:** nếu mạng hội trường yếu, bật hotspot 4G dự phòng. Nếu app lỗi, dùng Microsoft Form để bình chọn. Phiếu trên app vẫn xuất được CSV từ trang admin.

## Cấu trúc
```
index.html  vote.html  stage.html  admin.html
css/style.css
js/config.js          cấu hình (sửa file này)
js/api.js             gọi Supabase hoặc chế độ demo
js/common.js          tiện ích dùng chung
js/vendor/            supabase-js 2.120.1 và qrcode-generator 2.0.4 (MIT), nhúng sẵn, không phụ thuộc CDN
supabase/schema.sql   bảng và hàm cho database
supabase/set_pin.sql  đặt mật khẩu admin
```
