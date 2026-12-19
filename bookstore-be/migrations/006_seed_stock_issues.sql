-- Seed initial stock issues (yêu cầu xuất kho) for development & testing.
-- Mirrors the 5 sample records in Stitch (YCX-2026-001..005) using existing
-- warehouses, physical product_variants, and dev users.
-- Safe to re-run: ON CONFLICT DO NOTHING and guarded by JOINs.

BEGIN;

-- 1. YCX-2026-001: APPROVED (INTERNAL_ALLOCATION, WH-BK03, Bộ phận Hỗ trợ sinh viên)
INSERT INTO unibook.stock_issues (
    issue_code, warehouse_id, issue_type, status, recipient, purpose, note,
    created_by, submitted_by, submitted_at, reviewed_by, reviewed_at,
    review_decision, review_note, created_at, updated_at
)
SELECT
    'YCX-2026-001', w.id, 'INTERNAL_ALLOCATION', 'APPROVED',
    'Bộ phận Hỗ trợ sinh viên',
    'Cấp phát giáo trình phục vụ hoạt động học tập',
    'Chuẩn bị giáo trình cho tuần sinh hoạt công dân đầu khóa.',
    creator.id, creator.id, '2026-05-09T09:00:00+07:00',
    reviewer.id, '2026-05-09T14:00:00+07:00',
    'APPROVED', 'Đồng ý cấp phát theo định mức học kỳ.',
    '2026-05-09T08:00:00+07:00', '2026-05-09T14:00:00+07:00'
FROM unibook.warehouses w
JOIN unibook.users creator ON creator.username = 'nvkho'
JOIN unibook.users reviewer ON reviewer.username = 'qlkho'
WHERE w.code = 'WH-BK03'
ON CONFLICT (issue_code) DO NOTHING;

-- 2. YCX-2026-002: COMPLETED (DAMAGED_GOODS_DISPOSAL, WH-DA02)
INSERT INTO unibook.stock_issues (
    issue_code, warehouse_id, issue_type, status, disposal_reason, note,
    created_by, submitted_by, submitted_at, reviewed_by, reviewed_at,
    review_decision, review_note, completed_at, created_at, updated_at
)
SELECT
    'YCX-2026-002', w.id, 'DAMAGED_GOODS_DISPOSAL', 'COMPLETED',
    'Ấn phẩm bị ẩm mốc, hư hỏng và không còn khả năng sử dụng',
    'Lập biên bản xuất hủy sau đợt kiểm kê định kỳ tại cơ sở Dĩ An.',
    creator.id, creator.id, '2026-05-03T10:00:00+07:00',
    reviewer.id, '2026-05-03T15:00:00+07:00',
    'APPROVED', 'Đã kiểm tra thực tế và chấp thuận xuất hủy.',
    '2026-05-04T16:20:00+07:00',
    '2026-05-03T09:00:00+07:00', '2026-05-04T16:20:00+07:00'
FROM unibook.warehouses w
JOIN unibook.users creator ON creator.username = 'nvkho'
JOIN unibook.users reviewer ON reviewer.username = 'qlkho'
WHERE w.code = 'WH-DA02'
ON CONFLICT (issue_code) DO NOTHING;

-- 3. YCX-2026-003: PARTIAL (INTERNAL_ALLOCATION, WH-LTK01, Khoa Khoa học Ứng dụng)
INSERT INTO unibook.stock_issues (
    issue_code, warehouse_id, issue_type, status, recipient, purpose, note,
    created_by, submitted_by, submitted_at, reviewed_by, reviewed_at,
    review_decision, review_note, created_at, updated_at
)
SELECT
    'YCX-2026-003', w.id, 'INTERNAL_ALLOCATION', 'PARTIAL',
    'Khoa Khoa học Ứng dụng',
    'Cấp phát giáo trình Giải tích',
    'Cấp phát 60 cuốn chia làm 2 đợt giao cho bộ môn.',
    creator.id, creator.id, '2026-05-10T09:30:00+07:00',
    reviewer.id, '2026-05-10T11:00:00+07:00',
    'APPROVED', 'Chấp thuận xuất 2 đợt theo tiến độ nhận của khoa.',
    '2026-05-10T09:00:00+07:00', '2026-05-11T14:15:00+07:00'
FROM unibook.warehouses w
JOIN unibook.users creator ON creator.username = 'nvkho'
JOIN unibook.users reviewer ON reviewer.username = 'qlkho'
WHERE w.code = 'WH-LTK01'
ON CONFLICT (issue_code) DO NOTHING;

-- 4. YCX-2026-004: PENDING_APPROVAL (INTERNAL_TRANSFER, WH-DA02 -> WH-BK03)
INSERT INTO unibook.stock_issues (
    issue_code, warehouse_id, destination_warehouse_id, issue_type, status, note,
    created_by, submitted_by, submitted_at, created_at, updated_at
)
SELECT
    'YCX-2026-004', w.id, dest.id, 'INTERNAL_TRANSFER', 'PENDING_APPROVAL',
    'Điều chuyển 30 cuốn từ Dĩ An về Kho Phát hành Bách Khoa.',
    creator.id, creator.id, '2026-05-12T08:30:00+07:00',
    '2026-05-12T08:00:00+07:00', '2026-05-12T08:30:00+07:00'
FROM unibook.warehouses w
JOIN unibook.warehouses dest ON dest.code = 'WH-BK03'
JOIN unibook.users creator ON creator.username = 'nvkho'
WHERE w.code = 'WH-DA02'
ON CONFLICT (issue_code) DO NOTHING;

-- 5. YCX-2026-005: DRAFT (INTERNAL_ALLOCATION, WH-LTK01, Bộ phận Học liệu Bách Khoa)
INSERT INTO unibook.stock_issues (
    issue_code, warehouse_id, issue_type, status, recipient, purpose, note,
    created_by, created_at, updated_at
)
SELECT
    'YCX-2026-005', w.id, 'INTERNAL_ALLOCATION', 'DRAFT',
    'Bộ phận Học liệu Bách Khoa',
    'Cấp phát giáo trình phục vụ học tập nội bộ',
    'Bản nháp yêu cầu cấp phát tài liệu đọc tại thư viện.',
    creator.id,
    '2026-05-12T11:00:00+07:00', '2026-05-12T11:00:00+07:00'
FROM unibook.warehouses w
JOIN unibook.users creator ON creator.username = 'nvkho'
WHERE w.code = 'WH-LTK01'
ON CONFLICT (issue_code) DO NOTHING;

-- Stock Issue Items (unit_cost MUST be NULL per ck_stock_issue_items_05)
INSERT INTO unibook.stock_issue_items (issue_id, variant_id, requested_qty, approved_qty, note)
SELECT i.id, v.id, 40, 40, 'Cấp phát cho sinh viên năm nhất'
FROM unibook.stock_issues i
JOIN unibook.product_variants v ON v.sku = 'UB-KTVM-PB'
WHERE i.issue_code = 'YCX-2026-001'
ON CONFLICT (issue_id, variant_id) DO NOTHING;

INSERT INTO unibook.stock_issue_items (issue_id, variant_id, requested_qty, approved_qty, note)
SELECT i.id, v.id, 10, 10, 'Sách bị thấm nước hư hỏng nặng'
FROM unibook.stock_issues i
JOIN unibook.product_variants v ON v.sku = 'UB-MMT-HC'
WHERE i.issue_code = 'YCX-2026-002'
ON CONFLICT (issue_id, variant_id) DO NOTHING;

INSERT INTO unibook.stock_issue_items (issue_id, variant_id, requested_qty, approved_qty, note)
SELECT i.id, v.id, 60, 60, 'Xuất trước 40 cuốn đợt 1'
FROM unibook.stock_issues i
JOIN unibook.product_variants v ON v.sku = 'UB-CTDL-PB'
WHERE i.issue_code = 'YCX-2026-003'
ON CONFLICT (issue_id, variant_id) DO NOTHING;

INSERT INTO unibook.stock_issue_items (issue_id, variant_id, requested_qty, approved_qty, note)
SELECT i.id, v.id, 30, NULL, 'Bổ sung tồn kho phát hành Bách Khoa'
FROM unibook.stock_issues i
JOIN unibook.product_variants v ON v.sku = 'UB-CTDL-PB'
WHERE i.issue_code = 'YCX-2026-004'
ON CONFLICT (issue_id, variant_id) DO NOTHING;

INSERT INTO unibook.stock_issue_items (issue_id, variant_id, requested_qty, approved_qty, note)
SELECT i.id, v.id, 25, NULL, 'Dự kiến xuất cho phòng đọc'
FROM unibook.stock_issues i
JOIN unibook.product_variants v ON v.sku = 'UB-CSDL-PB'
WHERE i.issue_code = 'YCX-2026-005'
ON CONFLICT (issue_id, variant_id) DO NOTHING;

-- Issue Batches
INSERT INTO unibook.stock_issue_batches (
    issue_id, batch_code, batch_no, status, note,
    created_by, issued_by, issued_at, completed_by, completed_at,
    created_at, updated_at
)
SELECT
    i.id, 'LX-2026-002-01', 1, 'COMPLETED', 'Đã xuất hủy đủ 10 cuốn hư hỏng.',
    u.id, u.id, '2026-05-04T15:50:00+07:00', u.id, '2026-05-04T16:20:00+07:00',
    '2026-05-04T15:00:00+07:00', '2026-05-04T16:20:00+07:00'
FROM unibook.stock_issues i
JOIN unibook.users u ON u.username = 'nvkho'
WHERE i.issue_code = 'YCX-2026-002'
ON CONFLICT (batch_code) DO NOTHING;

INSERT INTO unibook.stock_issue_batches (
    issue_id, batch_code, batch_no, status, note,
    created_by, issued_by, issued_at, completed_by, completed_at,
    created_at, updated_at
)
SELECT
    i.id, 'LX-2026-003-01', 1, 'COMPLETED', 'Xuất đợt 1 (40 cuốn) cho Khoa Khoa học Ứng dụng.',
    u.id, u.id, '2026-05-11T13:45:00+07:00', u.id, '2026-05-11T14:15:00+07:00',
    '2026-05-11T13:00:00+07:00', '2026-05-11T14:15:00+07:00'
FROM unibook.stock_issues i
JOIN unibook.users u ON u.username = 'nvkho'
WHERE i.issue_code = 'YCX-2026-003'
ON CONFLICT (batch_code) DO NOTHING;

INSERT INTO unibook.stock_issue_batches (
    issue_id, batch_code, batch_no, status, note,
    created_by, created_at, updated_at
)
SELECT
    i.id, 'LX-2026-003-02', 2, 'DRAFT', 'Lô xuất đợt 2 dự kiến 20 cuốn còn lại.',
    u.id, '2026-05-12T09:00:00+07:00', '2026-05-12T09:00:00+07:00'
FROM unibook.stock_issues i
JOIN unibook.users u ON u.username = 'nvkho'
WHERE i.issue_code = 'YCX-2026-003'
ON CONFLICT (batch_code) DO NOTHING;

-- Issue Batch Items
INSERT INTO unibook.issue_batch_items (
    issue_id, batch_id, issue_item_id, planned_qty, actual_qty, counted_by, counted_at, note
)
SELECT
    i.id, b.id, it.id, 10, 10, u.id, '2026-05-04T15:50:00+07:00', 'Đã tiêu hủy đúng biên bản'
FROM unibook.stock_issues i
JOIN unibook.stock_issue_batches b ON b.issue_id = i.id AND b.batch_code = 'LX-2026-002-01'
JOIN unibook.stock_issue_items it ON it.issue_id = i.id
JOIN unibook.users u ON u.username = 'nvkho'
WHERE i.issue_code = 'YCX-2026-002'
ON CONFLICT (batch_id, issue_item_id) DO NOTHING;

INSERT INTO unibook.issue_batch_items (
    issue_id, batch_id, issue_item_id, planned_qty, actual_qty, counted_by, counted_at, note
)
SELECT
    i.id, b.id, it.id, 40, 40, u.id, '2026-05-11T13:45:00+07:00', 'Bàn giao đủ 40 cuốn đợt 1'
FROM unibook.stock_issues i
JOIN unibook.stock_issue_batches b ON b.issue_id = i.id AND b.batch_code = 'LX-2026-003-01'
JOIN unibook.stock_issue_items it ON it.issue_id = i.id
JOIN unibook.users u ON u.username = 'nvkho'
WHERE i.issue_code = 'YCX-2026-003'
ON CONFLICT (batch_id, issue_item_id) DO NOTHING;

INSERT INTO unibook.issue_batch_items (
    issue_id, batch_id, issue_item_id, planned_qty, note
)
SELECT
    i.id, b.id, it.id, 20, 'Chờ soạn hàng đợt 2'
FROM unibook.stock_issues i
JOIN unibook.stock_issue_batches b ON b.issue_id = i.id AND b.batch_code = 'LX-2026-003-02'
JOIN unibook.stock_issue_items it ON it.issue_id = i.id
WHERE i.issue_code = 'YCX-2026-003'
ON CONFLICT (batch_id, issue_item_id) DO NOTHING;

-- Stock Movements for Completed Issue Batches (movement_type = 'ISSUE', quantity_change < 0)
INSERT INTO unibook.stock_movements (
    warehouse_id, variant_id, movement_type, quantity_change,
    quantity_before, quantity_after, issue_batch_item_id,
    stock_version, note, created_by, created_at
)
SELECT
    i.warehouse_id, it.variant_id, 'ISSUE', -bi.actual_qty,
    38, 28, bi.id,
    COALESCE((
        SELECT MAX(sm.stock_version)
        FROM unibook.stock_movements sm
        WHERE sm.warehouse_id = i.warehouse_id AND sm.variant_id = it.variant_id
    ), 0) + 1,
    'Xuất kho từ lô LX-2026-002-01 (YCX-2026-002)', u.id, '2026-05-04T16:20:00+07:00'
FROM unibook.stock_issues i
JOIN unibook.stock_issue_batches b ON b.issue_id = i.id AND b.batch_code = 'LX-2026-002-01'
JOIN unibook.issue_batch_items bi ON bi.batch_id = b.id
JOIN unibook.stock_issue_items it ON it.id = bi.issue_item_id
JOIN unibook.users u ON u.username = 'nvkho'
WHERE i.issue_code = 'YCX-2026-002'
ON CONFLICT (issue_batch_item_id) DO NOTHING;

INSERT INTO unibook.stock_movements (
    warehouse_id, variant_id, movement_type, quantity_change,
    quantity_before, quantity_after, issue_batch_item_id,
    stock_version, note, created_by, created_at
)
SELECT
    i.warehouse_id, it.variant_id, 'ISSUE', -bi.actual_qty,
    460, 420, bi.id,
    COALESCE((
        SELECT MAX(sm.stock_version)
        FROM unibook.stock_movements sm
        WHERE sm.warehouse_id = i.warehouse_id AND sm.variant_id = it.variant_id
    ), 0) + 1,
    'Xuất kho từ lô LX-2026-003-01 (YCX-2026-003)', u.id, '2026-05-11T14:15:00+07:00'
FROM unibook.stock_issues i
JOIN unibook.stock_issue_batches b ON b.issue_id = i.id AND b.batch_code = 'LX-2026-003-01'
JOIN unibook.issue_batch_items bi ON bi.batch_id = b.id
JOIN unibook.stock_issue_items it ON it.id = bi.issue_item_id
JOIN unibook.users u ON u.username = 'nvkho'
WHERE i.issue_code = 'YCX-2026-003'
ON CONFLICT (issue_batch_item_id) DO NOTHING;

COMMIT;
