-- =====================================================================
-- Đặt (hoặc đổi) mật khẩu admin cho trang sân khấu và trang admin.
-- Cách dùng: sửa dòng 'MAT-KHAU-CUA-BAN' bên dưới thành mật khẩu của bạn
-- (nên dài từ 6 ký tự), rồi chạy trong Supabase SQL Editor.
-- Mật khẩu được lưu dạng băm, không nằm trong code giao diện.
-- Chưa chạy file này thì không ai vào được trang admin.
-- =====================================================================
insert into public.admin_config (id, pin_hash)
values (1, extensions.crypt('MAT-KHAU-CUA-BAN', extensions.gen_salt('bf')))
on conflict (id) do update set pin_hash = excluded.pin_hash;
