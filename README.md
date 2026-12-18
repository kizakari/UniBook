# Bookstore — bộ khởi tạo FE/BE

Phạm vi hiện tại gồm trang chủ, danh sách sản phẩm và chi tiết sản phẩm. Cả ba trang hỗ trợ SSR, lấy dữ liệu từ API chỉ đọc. Dữ liệu minh họa là sách và giáo trình đại học.

## Công nghệ

| Thành phần   | Công nghệ                                                 |
| ------------ | --------------------------------------------------------- |
| FE           | React 19, TypeScript, Ant Design 5, Tailwind CSS 4        |
| Routing, SSR | TanStack Router, TanStack Start, Nitro                    |
| Lấy dữ liệu  | TanStack Query, Axios                                     |
| BE           | Node.js, TypeScript, Express, Sequelize, PostgreSQL       |
| Kiểm tra     | ESLint, Prettier, TypeScript, Vitest và Supertest cho API |
| Local        | pnpm workspace, Docker Compose cho PostgreSQL             |

## Chạy local

Yêu cầu Node 24, pnpm 12.16.1 và Docker Compose.

    pnpm install --frozen-lockfile
    pnpm setup
    pnpm infra:up
    pnpm dev

- Trang chủ: http://localhost:3000
- Danh sách sản phẩm: http://localhost:3000/products
- Chi tiết mẫu: http://localhost:3000/products/he-quan-tri-co-so-du-lieu
- Kiểm tra BE: http://localhost:4000/health

`setup` tạo `.env` từ `.env.example` nếu chưa có. `pnpm dev` tự động chạy `pnpm db:migrate` để khởi tạo schema `unibook` từ `database.sql` và áp dụng các file mới trong `bookstore-be/migrations/` (lưu lịch sử ở `public.schema_migrations`), giữ nguyên dữ liệu đã tồn tại. Dùng `pnpm db:reset` khi cần dựng lại DB local từ đầu. PostgreSQL chạy ở cổng 55433; `pnpm infra:down` giữ volume dữ liệu.

Chạy riêng từng source:

    pnpm --filter @bookstore/api dev
    pnpm --filter @bookstore/web dev

Chạy bản build (giống production; Docker vẫn chỉ chạy PostgreSQL):

    pnpm build
    pnpm --filter @bookstore/api start
    pnpm --filter @bookstore/web start

`API_INTERNAL_URL` được gắn vào proxy `/api/v1` lúc build. `pnpm build` ghi đè `src/generated/antd.css` bằng bản production; nếu đang chạy `pnpm dev` thì khởi động lại dev server để sinh lại bản dev.

## Cấu trúc và luồng dữ liệu

    bookstore-be/
      main.ts                 # Kết nối database, khởi động HTTP server
      config/
        app.ts                # Đăng ký API, health và xử lý lỗi
        database.ts           # Kết nối Sequelize và model schema unibook
        migrations.ts         # Runner SQL migration (public.schema_migrations)
        env.ts                # Đọc và kiểm tra biến môi trường
        lib/errors.ts         # Cấu trúc lỗi HTTP dùng chung
      modules/catalog/
        controller.ts         # API đọc danh sách và chi tiết
        model.ts              # Truy vấn PostgreSQL
      database.sql            # Schema PostgreSQL UniBook (schema unibook)
      migrations/             # Các file SQL migration tăng dần cho nhóm
      scripts/database.ts     # Chạy migration (db:migrate / db:reset)
      test/app.test.ts         # Kiểm tra API chỉ đọc
    bookstore-fe/
      src/
        routes/               # Khung chung, Home, danh sách, chi tiết
        modules/catalog/      # Component hiển thị danh sách sách
        lib/                  # Kiểu dữ liệu, query và server functions
        router.tsx            # Router và QueryClient riêng cho từng request SSR
        server.ts             # Điểm xử lý SSR
        styles.css            # CSS chung và Tailwind
      scripts/styles.mjs      # Sinh CSS Ant Design cho SSR
      vite.config.ts          # Tích hợp Vite, React, Tailwind, SSR

Luồng tải trang: route → TanStack Query → server function trên server FE → Axios gọi BE → controller → model → PostgreSQL. Dữ liệu được dùng để tạo HTML và chuyển sang trình duyệt để React tiếp tục hoạt động.

Trang chi tiết gọi API theo slug riêng, không tìm trong danh sách đã tải. Danh sách hiện giới hạn 100 bản ghi; chưa có phân trang nghiệp vụ.

## Khu quản trị (`/admin`)

- Danh sách kho: http://localhost:3000/admin/warehouses.
- Tồn kho: http://localhost:3000/admin/inventory, chi tiết tại `/admin/inventory/<warehouseId>/<variantId>` (chỉ xem).
- Kiểm kê: http://localhost:3000/admin/stocktakes (danh sách, tạo theo SKU hoặc toàn kho, ghi nhận số đếm, đối chiếu và duyệt).
- Điều chỉnh tồn kho: http://localhost:3000/admin/stock-adjustments (danh sách, tạo, sửa nháp, gửi duyệt, xét duyệt, hủy).
- Lịch sử biến động kho: http://localhost:3000/admin/stock-movements.
- Mỗi module có `types.ts` (DTO theo API_Specification), `api.ts` (gọi `/api/v1`) và `queries.ts` (TanStack Query). Màn hình chỉ dùng `queries.ts`.
- Mọi màn hình quản trị đã gọi API thật (không còn dữ liệu giả).
- Dữ liệu kho và tồn kho mẫu cho máy dev: `pnpm db:seed-dev` (chạy lại nhiều lần không tạo trùng). Tồn kho mẫu được ghi thẳng vào bảng `inventory`, nên chưa có lịch sử biến động.
- Phải đăng nhập mới vào được `/admin` (chưa đăng nhập sẽ chuyển sang `/login?redirect=...`). Khu quản trị cần backend chạy, kể cả khi dữ liệu kho đang là dữ liệu giả.
- Chưa chia vai trò: mọi tài khoản đã đăng nhập dùng được mọi chức năng (`ROLES_ENABLED` trong `modules/admin/current-user.ts`).
- Khu quản trị không SSR (`ssr: false`). Style Ant Design nằm trong `@layer antd`, nên class Tailwind ghi đè được.

## API

| Phương thức | Đường dẫn                                              | Chức năng                                                    |
| ----------- | ------------------------------------------------------ | ------------------------------------------------------------ |
| GET         | `/api/products`                                        | Danh sách sản phẩm                                           |
| GET         | `/api/products/:slug`                                  | Chi tiết sản phẩm                                            |
| GET         | `/health`                                              | Kiểm tra kết nối database                                    |
| POST        | `/api/v1/auth/login`                                   | Đăng nhập, đặt cookie phiên                                  |
| POST        | `/api/v1/auth/logout`                                  | Đăng xuất                                                    |
| GET         | `/api/v1/auth/me`                                      | Người dùng đang đăng nhập                                    |
| GET         | `/api/v1/inventory`                                    | Danh sách tồn kho (API-031)                                  |
| GET         | `/api/v1/warehouses/:warehouseId/inventory/:variantId` | Tồn của một SKU tại một kho (API-032)                        |
| GET         | `/api/v1/stocktakes`                                   | Danh sách phiếu kiểm kê (API-033)                            |
| POST        | `/api/v1/stocktakes`                                   | Tạo phiếu kiểm kê, server chốt snapshot (API-034)            |
| GET         | `/api/v1/stocktakes/:id`                               | Chi tiết và chênh lệch, `?discrepancies_only=true` (API-036) |
| PATCH       | `/api/v1/stocktakes/:id`                               | Sửa phạm vi, danh sách SKU, ghi chú bản nháp (API-046)       |
| PATCH       | `/api/v1/stocktakes/:id/counts`                        | Ghi nhận số thực đếm (API-035)                               |
| POST        | `/api/v1/stocktakes/:id/submit`                        | Gửi duyệt (API-037)                                          |
| POST        | `/api/v1/stocktakes/:id/review`                        | Duyệt hoặc từ chối (API-038)                                 |
| POST        | `/api/v1/stocktakes/:id/cancel`                        | Hủy phiếu (API-047)                                          |
| GET         | `/api/v1/stock-adjustments`                            | Danh sách đề xuất điều chỉnh (API-039)                       |
| POST        | `/api/v1/stock-adjustments`                            | Tạo đề xuất ở trạng thái nháp (API-040)                      |
| GET         | `/api/v1/stock-adjustments/:id`                        | Chi tiết, kèm các dòng và biến động (API-041)                |
| PATCH       | `/api/v1/stock-adjustments/:id`                        | Sửa bản nháp (API-048)                                       |
| POST        | `/api/v1/stock-adjustments/:id/submit`                 | Gửi duyệt (API-042)                                          |
| POST        | `/api/v1/stock-adjustments/:id/review`                 | Duyệt hoặc từ chối (API-043)                                 |
| POST        | `/api/v1/stock-adjustments/:id/cancel`                 | Hủy đề xuất (API-049)                                        |
| GET         | `/api/v1/stock-movements`                              | Lịch sử biến động kho (API-044)                              |
| GET         | `/api/v1/stock-movements/:id`                          | Chi tiết một biến động (API-045)                             |

Response thành công có `data`; lỗi có `error.message` và `requestId` (health có thông báo lỗi riêng). `/api/v1` theo API_Specification: lỗi dạng `{ error: { code, message, details, request_id } }`.

Sửa kho dùng `If-Match` là `updated_at` lấy từ lần đọc trước (đủ micro giây, gửi nguyên chuỗi): thiếu → 428, đã bị người khác sửa → 412. Không ngừng hoạt động được kho còn hàng tồn hoặc còn phiếu nhập/xuất, kiểm kê, điều chỉnh đang mở (409). Tạo, sửa, đổi trạng thái kho đều ghi `audit_logs`.

Tồn kho chỉ đọc qua API, chỉ gồm biến thể vật lý. Khả dụng = Tồn thực tế − Giữ chỗ; dưới ngưỡng khi khả dụng < `reorder_point`. Lọc danh sách: `warehouse_id`, `variant_id`, `keyword` (SKU hoặc tên), `format`, `low_stock=true|false`. Cặp kho–SKU vật lý chưa có dòng tồn vẫn trả 200 với số lượng 0 và `id: null`; SKU số hoặc kho/SKU không tồn tại trả 404.

Điều chỉnh tồn kho: DRAFT → PENDING_APPROVAL → APPROVED hoặc REJECTED; hủy được khi DRAFT hoặc REJECTED. Mã đề xuất tự cấp dạng `DC-YYYY-NNN`. Thao tác ghi gửi `version` trong body; sai version trả 412. Server tự lấy "tồn lúc lập" (snapshot) khi tạo/sửa; nếu tồn đã đổi so với snapshot thì không gửi duyệt hoặc duyệt được (409 `SNAPSHOT_CHANGED`). Người lập và người gửi duyệt không được tự duyệt (409 `SELF_REVIEW`), nên cần thử bằng hai tài khoản. Duyệt cập nhật `inventory` và ghi `stock_movements` trong cùng một transaction; `stock_movements` chỉ thêm, không sửa/xóa. Mã lý do đang tạm dùng 4 mã theo thiết kế Stitch vì database chưa chốt danh mục.

Kiểm kê: cùng vòng đời và quy tắc không tự duyệt như điều chỉnh; mã phiếu dạng `KK-YYYY-NNN`. Phạm vi `FULL` lấy mọi SKU vật lý đang có dòng tồn tại kho; `PARTIAL` lấy đúng các SKU đã chọn. Server chốt snapshot tồn và `stock_version` cho từng dòng. Ô đếm trống là chưa đếm, 0 là đã đếm và không có hàng; gửi duyệt cần đếm đủ mọi dòng. Đổi phạm vi thì chốt lại snapshot và xóa số đã đếm; thêm/bớt SKU trong phạm vi `PARTIAL` giữ nguyên dòng cũ. Nếu tồn đổi sau mốc snapshot thì không gửi duyệt hoặc duyệt được (409 `SNAPSHOT_CHANGED`). Kiểm kê không đổi tồn kho.

Đề xuất điều chỉnh lập từ phiếu kiểm kê (`stocktake_id`): phiếu phải đã duyệt và cùng kho; mỗi dòng phải là SKU có chênh lệch, `delta` bằng đúng chênh lệch, và tồn chưa biến động từ mốc snapshot. Mỗi phiếu kiểm kê chỉ có một đề xuất đang xử lý hoặc đã duyệt (409 nếu lập thêm).

Lịch sử biến động lọc được theo `warehouse_id`, `variant_id`, `sku` (khớp một phần), `movement_type`, `from`, `to` (YYYY-MM-DD theo giờ Việt Nam, gồm cả hai ngày).

## Đăng nhập và tài khoản

- Phiên lưu trong bảng `user_sessions` (PostgreSQL). Cookie `unibook_sid` là HttpOnly, SameSite=Lax; DB chỉ lưu SHA-256 của token. Phiên hết hạn sau 12 giờ, hoặc 30 ngày nếu chọn "Ghi nhớ đăng nhập".
- Mật khẩu băm bằng bcrypt. Sai 5 lần trong 15 phút thì tạm khóa username đó 15 phút (đếm trong bộ nhớ của tiến trình API, khởi động lại là mất).
- Tài khoản `INACTIVE` không đăng nhập được, và các phiên đang mở bị hủy.
- FE chuyển tiếp `/api/v1/*` sang `API_INTERNAL_URL`, nên cookie là first-party. Thao tác ghi từ origin ngoài `APP_ORIGINS` bị từ chối (403 `CSRF_REJECTED`). Khi chạy HTTPS, đặt `COOKIE_SECURE=true`.
- Không có màn hình quản lý user. Dùng dòng lệnh:

      pnpm user seed-dev                          # tạo admin, qlkho, nvkho, qlsp (mật khẩu: DEV_SEED_PASSWORD trong .env)
      pnpm user create <username> "<Tên hiển thị>" # hỏi mật khẩu
      pnpm user password <username>
      pnpm user disable <username>                # hoặc enable

## Kiểm tra và build

    pnpm lint
    pnpm typecheck
    pnpm test
    pnpm format:check
    pnpm build

TanStack sinh `routeTree.gen.ts`; script styles sinh CSS Ant Design khi dev/build. Với checkout mới, chạy dev hoặc build trước typecheck để tạo các file này.

Chạy bản build ở hai terminal:

    pnpm --filter @bookstore/api start
    API_INTERNAL_URL=http://127.0.0.1:4000 pnpm --filter @bookstore/web start

BE chạy `build/main.js`, FE chạy `.output/server/index.mjs`. Khi triển khai, cấu hình kết nối PostgreSQL cho BE và `API_INTERNAL_URL` cho server FE. Trình duyệt lấy dữ liệu qua server functions của FE.

`database.sql` là bản khởi tạo nền (`000_database.sql`); mọi thay đổi schema về sau thêm file `.sql` mới vào `bookstore-be/migrations/` để cả nhóm tự đồng bộ khi chạy `pnpm dev`. Nitro hiện được khóa ở bản RC 3.0.261103-rc; cần kiểm tra lại SSR khi nâng phiên bản.
