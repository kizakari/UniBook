# Database Migrations (`unibook`)

Mọi thay đổi schema hoặc dữ liệu dùng chung cho nhóm sau bản khởi tạo [`../database.sql`](../database.sql) đều đặt trong thư mục này dưới dạng file `.sql`.

## Quy tắc đặt tên

Đặt tên file theo thứ tự tăng dần để chạy đúng trình tự:

```text
001_add_product_subtitle.sql
002_seed_warehouses.sql
```

## Cách chạy

- Khi chạy `pnpm dev`, hệ thống **tự động chạy `pnpm db:migrate`** để áp dụng các migration chưa chạy trên Docker PostgreSQL local.
- Chạy thủ công: `pnpm db:migrate`
- Dựng lại DB local từ đầu (xóa schema `unibook` và lịch sử migration rồi chạy lại toàn bộ): `pnpm db:reset`

## Lưu ý cho nhóm

- Mỗi file `.sql` trong thư mục này được chạy trong một transaction riêng với `SET LOCAL search_path TO unibook, pg_catalog;`, nên có thể viết trực tiếp `ALTER TABLE products ...` mà không cần ghi tiền tố `unibook.`.
- Lịch sử migration được lưu tại bảng `public.schema_migrations` cùng mã kiểm tra SHA-256.
- **Không sửa file migration đã push/đã chạy**; hãy tạo một file migration mới để thay đổi tiếp.
