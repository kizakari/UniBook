-- Seed initial stock receipts (yêu cầu nhập kho) for development & testing.
-- Mirrors the 5 sample records in Stitch (YCN-2026-001..005) using existing
-- warehouses, suppliers, physical product_variants, and dev users.
-- Safe to re-run: ON CONFLICT DO NOTHING and guarded by JOINs on existing rows.

BEGIN;

-- 1. YCN-2026-001: COMPLETED (WH-LTK01, NCC-002, 100 cuốn UB-CTDL-PB)
INSERT INTO unibook.stock_receipts (
    receipt_code, supplier_id, warehouse_id, receipt_type, status, note,
    created_by, submitted_by, submitted_at, reviewed_by, reviewed_at,
    review_decision, review_note, completed_at, created_at, updated_at
)
SELECT
    'YCN-2026-001', s.id, w.id, 'SUPPLIER', 'COMPLETED',
    'Nhập bổ sung giáo trình đầu học kỳ tại kho trung tâm.',
    creator.id, creator.id, '2026-05-01T08:15:00+07:00',
    reviewer.id, '2026-05-01T09:00:00+07:00',
    'APPROVED', 'Đồng ý nhập đủ số lượng theo kế hoạch.',
    '2026-05-02T08:50:00+07:00',
    '2026-05-01T08:00:00+07:00', '2026-05-02T08:50:00+07:00'
FROM unibook.warehouses w
JOIN unibook.suppliers s ON s.code = 'NCC-002'
JOIN unibook.users creator ON creator.username = 'nvkho'
JOIN unibook.users reviewer ON reviewer.username = 'qlkho'
WHERE w.code = 'WH-LTK01'
ON CONFLICT (receipt_code) DO NOTHING;

-- 2. YCN-2026-002: COMPLETED (WH-DA02, NCC-002, 80 cuốn UB-CSDL-PB)
INSERT INTO unibook.stock_receipts (
    receipt_code, supplier_id, warehouse_id, receipt_type, status, note,
    created_by, submitted_by, submitted_at, reviewed_by, reviewed_at,
    review_decision, review_note, completed_at, created_at, updated_at
)
SELECT
    'YCN-2026-002', s.id, w.id, 'SUPPLIER', 'COMPLETED',
    'Nhập sách cơ sở dữ liệu phục vụ cơ sở Dĩ An.',
    creator.id, creator.id, '2026-05-05T09:15:00+07:00',
    reviewer.id, '2026-05-05T10:00:00+07:00',
    'APPROVED', 'Đã kiểm tra định mức tồn kho cơ sở Dĩ An.',
    '2026-05-06T10:45:00+07:00',
    '2026-05-05T09:00:00+07:00', '2026-05-06T10:45:00+07:00'
FROM unibook.warehouses w
JOIN unibook.suppliers s ON s.code = 'NCC-002'
JOIN unibook.users creator ON creator.username = 'nvkho'
JOIN unibook.users reviewer ON reviewer.username = 'qlkho'
WHERE w.code = 'WH-DA02'
ON CONFLICT (receipt_code) DO NOTHING;

-- 3. YCN-2026-003: PARTIAL (WH-LTK01, NCC-001, 150 cuốn UB-CTDL-PB, đã nhập 100/150)
INSERT INTO unibook.stock_receipts (
    receipt_code, supplier_id, warehouse_id, receipt_type, status, note,
    created_by, submitted_by, submitted_at, reviewed_by, reviewed_at,
    review_decision, review_note, created_at, updated_at
)
SELECT
    'YCN-2026-003', s.id, w.id, 'SUPPLIER', 'PARTIAL',
    'Nhập giáo trình Cấu trúc dữ liệu và Giải thuật theo 2 đợt giao.',
    creator.id, creator.id, '2026-05-10T08:45:00+07:00',
    reviewer.id, '2026-05-10T09:30:00+07:00',
    'APPROVED', 'Chấp thuận nhập 2 đợt theo tiến độ in ấn của NCC.',
    '2026-05-10T08:30:00+07:00', '2026-05-12T09:30:00+07:00'
FROM unibook.warehouses w
JOIN unibook.suppliers s ON s.code = 'NCC-001'
JOIN unibook.users creator ON creator.username = 'nvkho'
JOIN unibook.users reviewer ON reviewer.username = 'qlkho'
WHERE w.code = 'WH-LTK01'
ON CONFLICT (receipt_code) DO NOTHING;

-- 4. YCN-2026-004: PENDING_APPROVAL (WH-DA02, NCC-001, 60 cuốn UB-MMT-HC)
INSERT INTO unibook.stock_receipts (
    receipt_code, supplier_id, warehouse_id, receipt_type, status, note,
    created_by, submitted_by, submitted_at, created_at, updated_at
)
SELECT
    'YCN-2026-004', s.id, w.id, 'SUPPLIER', 'PENDING_APPROVAL',
    'Đề xuất nhập bổ sung giáo trình Mạng máy tính cho cơ sở Dĩ An.',
    creator.id, creator.id, '2026-05-12T08:30:00+07:00',
    '2026-05-12T08:00:00+07:00', '2026-05-12T08:30:00+07:00'
FROM unibook.warehouses w
JOIN unibook.suppliers s ON s.code = 'NCC-001'
JOIN unibook.users creator ON creator.username = 'nvkho'
WHERE w.code = 'WH-DA02'
ON CONFLICT (receipt_code) DO NOTHING;

-- 5. YCN-2026-005: DRAFT (WH-LTK01, NCC-001, 120 cuốn UB-KTVM-PB)
INSERT INTO unibook.stock_receipts (
    receipt_code, supplier_id, warehouse_id, receipt_type, status, note,
    created_by, created_at, updated_at
)
SELECT
    'YCN-2026-005', s.id, w.id, 'SUPPLIER', 'DRAFT',
    'Bản nháp yêu cầu nhập giáo trình Kinh tế học vi mô đợt giữa kỳ.',
    creator.id,
    '2026-05-12T10:00:00+07:00', '2026-05-12T10:00:00+07:00'
FROM unibook.warehouses w
JOIN unibook.suppliers s ON s.code = 'NCC-001'
JOIN unibook.users creator ON creator.username = 'nvkho'
WHERE w.code = 'WH-LTK01'
ON CONFLICT (receipt_code) DO NOTHING;

-- Stock Receipt Items
INSERT INTO unibook.stock_receipt_items (
    receipt_id, variant_id, requested_qty, approved_qty, unit_cost, note
)
SELECT r.id, v.id, 100, 100, 85000.00, 'Đợt nhập đầu học kỳ'
FROM unibook.stock_receipts r
JOIN unibook.product_variants v ON v.sku = 'UB-CTDL-PB'
WHERE r.receipt_code = 'YCN-2026-001'
ON CONFLICT (receipt_id, variant_id) DO NOTHING;

INSERT INTO unibook.stock_receipt_items (
    receipt_id, variant_id, requested_qty, approved_qty, unit_cost, note
)
SELECT r.id, v.id, 80, 80, 92000.00, 'Giao đủ 1 đợt tại Dĩ An'
FROM unibook.stock_receipts r
JOIN unibook.product_variants v ON v.sku = 'UB-CSDL-PB'
WHERE r.receipt_code = 'YCN-2026-002'
ON CONFLICT (receipt_id, variant_id) DO NOTHING;

INSERT INTO unibook.stock_receipt_items (
    receipt_id, variant_id, requested_qty, approved_qty, unit_cost, note
)
SELECT r.id, v.id, 150, 150, 85000.00, 'Giao trước 100 cuốn đợt 1'
FROM unibook.stock_receipts r
JOIN unibook.product_variants v ON v.sku = 'UB-CTDL-PB'
WHERE r.receipt_code = 'YCN-2026-003'
ON CONFLICT (receipt_id, variant_id) DO NOTHING;

INSERT INTO unibook.stock_receipt_items (
    receipt_id, variant_id, requested_qty, approved_qty, unit_cost, note
)
SELECT r.id, v.id, 60, NULL, 110000.00, 'Bản bìa cứng tái bản mới'
FROM unibook.stock_receipts r
JOIN unibook.product_variants v ON v.sku = 'UB-MMT-HC'
WHERE r.receipt_code = 'YCN-2026-004'
ON CONFLICT (receipt_id, variant_id) DO NOTHING;

INSERT INTO unibook.stock_receipt_items (
    receipt_id, variant_id, requested_qty, approved_qty, unit_cost, note
)
SELECT r.id, v.id, 120, NULL, 74000.00, 'Chờ xác nhận lịch giao hàng'
FROM unibook.stock_receipts r
JOIN unibook.product_variants v ON v.sku = 'UB-KTVM-PB'
WHERE r.receipt_code = 'YCN-2026-005'
ON CONFLICT (receipt_id, variant_id) DO NOTHING;

-- Completed Receipt Batches for YCN-2026-001, YCN-2026-002, YCN-2026-003
INSERT INTO unibook.stock_receipt_batches (
    receipt_id, batch_code, batch_no, status, note,
    created_by, received_by, received_at, completed_by, completed_at,
    created_at, updated_at
)
SELECT
    r.id, 'LN-2026-001-01', 1, 'COMPLETED', 'Nhận đủ 100 cuốn đợt 1.',
    u.id, u.id, '2026-05-02T08:30:00+07:00', u.id, '2026-05-02T08:50:00+07:00',
    '2026-05-02T08:10:00+07:00', '2026-05-02T08:50:00+07:00'
FROM unibook.stock_receipts r
JOIN unibook.users u ON u.username = 'nvkho'
WHERE r.receipt_code = 'YCN-2026-001'
ON CONFLICT (batch_code) DO NOTHING;

INSERT INTO unibook.stock_receipt_batches (
    receipt_id, batch_code, batch_no, status, note,
    created_by, received_by, received_at, completed_by, completed_at,
    created_at, updated_at
)
SELECT
    r.id, 'LN-2026-002-01', 1, 'COMPLETED', 'Nhận đủ 80 cuốn tại kho Dĩ An.',
    u.id, u.id, '2026-05-06T10:20:00+07:00', u.id, '2026-05-06T10:45:00+07:00',
    '2026-05-06T10:00:00+07:00', '2026-05-06T10:45:00+07:00'
FROM unibook.stock_receipts r
JOIN unibook.users u ON u.username = 'nvkho'
WHERE r.receipt_code = 'YCN-2026-002'
ON CONFLICT (batch_code) DO NOTHING;

INSERT INTO unibook.stock_receipt_batches (
    receipt_id, batch_code, batch_no, status, note,
    created_by, received_by, received_at, completed_by, completed_at,
    created_at, updated_at
)
SELECT
    r.id, 'LN-2026-003-01', 1, 'COMPLETED', 'Đã nhận 100 cuốn đợt 1, còn lại 50 cuốn giao đợt 2.',
    u.id, u.id, '2026-05-12T09:10:00+07:00', u.id, '2026-05-12T09:30:00+07:00',
    '2026-05-12T08:45:00+07:00', '2026-05-12T09:30:00+07:00'
FROM unibook.stock_receipts r
JOIN unibook.users u ON u.username = 'nvkho'
WHERE r.receipt_code = 'YCN-2026-003'
ON CONFLICT (batch_code) DO NOTHING;

-- Batch Items
INSERT INTO unibook.receipt_batch_items (
    receipt_id, batch_id, receipt_item_id, planned_qty, actual_qty, counted_by, counted_at, note
)
SELECT
    r.id, b.id, i.id, 100, 100, u.id, '2026-05-02T08:30:00+07:00', 'Kiểm đếm khớp chứng từ'
FROM unibook.stock_receipts r
JOIN unibook.stock_receipt_batches b ON b.receipt_id = r.id AND b.batch_code = 'LN-2026-001-01'
JOIN unibook.stock_receipt_items i ON i.receipt_id = r.id
JOIN unibook.users u ON u.username = 'nvkho'
WHERE r.receipt_code = 'YCN-2026-001'
ON CONFLICT (batch_id, receipt_item_id) DO NOTHING;

INSERT INTO unibook.receipt_batch_items (
    receipt_id, batch_id, receipt_item_id, planned_qty, actual_qty, counted_by, counted_at, note
)
SELECT
    r.id, b.id, i.id, 80, 80, u.id, '2026-05-06T10:20:00+07:00', 'Kiểm đếm đủ số lượng'
FROM unibook.stock_receipts r
JOIN unibook.stock_receipt_batches b ON b.receipt_id = r.id AND b.batch_code = 'LN-2026-002-01'
JOIN unibook.stock_receipt_items i ON i.receipt_id = r.id
JOIN unibook.users u ON u.username = 'nvkho'
WHERE r.receipt_code = 'YCN-2026-002'
ON CONFLICT (batch_id, receipt_item_id) DO NOTHING;

INSERT INTO unibook.receipt_batch_items (
    receipt_id, batch_id, receipt_item_id, planned_qty, actual_qty, counted_by, counted_at, note
)
SELECT
    r.id, b.id, i.id, 100, 100, u.id, '2026-05-12T09:10:00+07:00', 'Giao đủ đợt 1 (100 cuốn)'
FROM unibook.stock_receipts r
JOIN unibook.stock_receipt_batches b ON b.receipt_id = r.id AND b.batch_code = 'LN-2026-003-01'
JOIN unibook.stock_receipt_items i ON i.receipt_id = r.id
JOIN unibook.users u ON u.username = 'nvkho'
WHERE r.receipt_code = 'YCN-2026-003'
ON CONFLICT (batch_id, receipt_item_id) DO NOTHING;

-- Stock Movement for the completed batch LN-2026-003-01 (idempotent by receipt_batch_item_id)
INSERT INTO unibook.stock_movements (
    warehouse_id, variant_id, movement_type, quantity_change,
    quantity_before, quantity_after, receipt_batch_item_id,
    stock_version, note, created_by, created_at
)
SELECT
    r.warehouse_id, i.variant_id, 'RECEIPT', bi.actual_qty,
    320, 420, bi.id,
    COALESCE((
        SELECT MAX(sm.stock_version)
        FROM unibook.stock_movements sm
        WHERE sm.warehouse_id = r.warehouse_id AND sm.variant_id = i.variant_id
    ), 0) + 1,
    'Nhập kho từ lô LN-2026-003-01 (YCN-2026-003)', u.id, '2026-05-12T09:30:00+07:00'
FROM unibook.stock_receipts r
JOIN unibook.stock_receipt_batches b ON b.receipt_id = r.id AND b.batch_code = 'LN-2026-003-01'
JOIN unibook.receipt_batch_items bi ON bi.batch_id = b.id
JOIN unibook.stock_receipt_items i ON i.id = bi.receipt_item_id
JOIN unibook.users u ON u.username = 'nvkho'
WHERE r.receipt_code = 'YCN-2026-003'
ON CONFLICT (receipt_batch_item_id) DO NOTHING;

COMMIT;
