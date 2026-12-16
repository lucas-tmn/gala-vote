// =====================================================================
// Cấu hình Gala Vote
// - Để trống SUPABASE_URL / SUPABASE_ANON_KEY  => chạy CHẾ ĐỘ DEMO (dữ liệu chỉ nằm
//   trong trình duyệt, dùng để bấm thử giao diện, mật khẩu admin là "demo").
// - Điền đủ 2 giá trị Supabase => chạy thật. Anon key là khóa công khai, được phép
//   nằm trong code; quyền truy cập đã bị khóa bằng các hàm trong supabase/schema.sql.
// =====================================================================
window.GALA_CONFIG = {
  SUPABASE_URL: "https://aztxpgtnzbwkgezvjxtv.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_Aap4p2r9bWHJ0kXN-X4Z4Q_dFyJ2vO4",   // khóa publishable (công khai, an toàn để nằm trong code)

  // Địa chỉ gốc của web khi chạy thật, ví dụ "https://lucas-tmn.github.io/gala-vote".
  // Để trống = lấy theo địa chỉ trang đang mở. Điền vào nếu bạn mở trang sân khấu
  // từ localhost hoặc file, để QR luôn trỏ về địa chỉ công khai.
  PUBLIC_BASE_URL: "",

  EVENT_NAME: "Year End Gala 2026"
};
