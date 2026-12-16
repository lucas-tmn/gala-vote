// =====================================================================
// Cấu hình Gala Vote
// - Để trống SUPABASE_URL / SUPABASE_ANON_KEY  => chạy CHẾ ĐỘ DEMO (dữ liệu chỉ nằm
//   trong trình duyệt, dùng để bấm thử giao diện, mật khẩu admin là "demo").
// - Điền đủ 2 giá trị Supabase => chạy thật. Anon key là khóa công khai, được phép
//   nằm trong code; quyền truy cập đã bị khóa bằng các hàm trong supabase/schema.sql.
// =====================================================================
window.GALA_CONFIG = {
  SUPABASE_URL: "",        // ví dụ: "https://abcdxyz.supabase.co"
  SUPABASE_ANON_KEY: "",   // Project Settings -> API -> anon public key

  // Địa chỉ gốc của web khi chạy thật, ví dụ "https://lucas-tmn.github.io/gala-vote".
  // Để trống = lấy theo địa chỉ trang đang mở. Điền vào nếu bạn mở trang sân khấu
  // từ localhost hoặc file, để QR luôn trỏ về địa chỉ công khai.
  PUBLIC_BASE_URL: "",

  EVENT_NAME: "Year End Gala 2026"
};
