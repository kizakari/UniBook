-- Clean up premature DRAFT transfer receipt YCN-2026-006 (whose source issue
-- YCX-2026-004 is still PENDING_APPROVAL) and seed a COMPLETED internal transfer
-- issue YCX-2026-006 (WH-DA02 -> WH-BK03, 20 cuốn UB-CTDL-PB đã xuất) so users
-- can immediately test creating an INTERNAL_TRANSFER stock receipt from it.
-- Safe to re-run.

BEGIN;

-- 1. Remove premature draft YCN-2026-006 if still DRAFT
DELETE FROM unibook.stock_receipt_items
WHERE receipt_id IN (
    SELECT id FROM unibook.stock_receipts
    WHERE receipt_code = 'YCN-2026-006' AND status = 'DRAFT'
);
DELETE FROM unibook.stock_receipts
WHERE receipt_code = 'YCN-2026-006' AND status = 'DRAFT';

-- 2. Seed COMPLETED internal transfer issue YCX-2026-006 (WH-DA02 -> WH-BK03)
INSERT INTO unibook.stock_issues (
    issue_code, warehouse_id, destination_warehouse_id, issue_type, status, note,
    created_by, submitted_by, submitted_at, reviewed_by, reviewed_at,
    review_decision, review_note, completed_at, created_at, updated_at
)
SELECT
    'YCX-2026-006', w.id, dest.id, 'INTERNAL_TRANSFER', 'COMPLETED',
    'Chuyển 20 cuốn Cấu trúc dữ liệu & Giải thuật từ cơ sở Dĩ An về Kho Phát hành Bách Khoa.',
    creator.id, creator.id, '2026-05-08T08:30:00+07:00',
    reviewer.id, '2026-05-08T09:00:00+07:00',
    'APPROVED', 'Đồng ý điều chuyển sang kho phát hành.',
    '2026-05-08T14:30:00+07:00',
    '2026-05-08T08:00:00+07:00', '2026-05-08T14:30:00+07:00'
FROM unibook.warehouses w
JOIN unibook.warehouses dest ON dest.code = 'WH-BK03'
JOIN unibook.users creator ON creator.username = 'nvkho'
JOIN unibook.users reviewer ON reviewer.username = 'qlkho'
WHERE w.code = 'WH-DA02'
ON CONFLICT (issue_code) DO NOTHING;

INSERT INTO unibook.stock_issue_items (issue_id, variant_id, requested_qty, approved_qty, note)
SELECT i.id, v.id, 20, 20, 'Chuyển kho bổ sung cho WH-BK03'
FROM unibook.stock_issues i
JOIN unibook.product_variants v ON v.sku = 'UB-CTDL-PB'
WHERE i.issue_code = 'YCX-2026-006'
ON CONFLICT (issue_id, variant_id) DO NOTHING;

INSERT INTO unibook.stock_issue_batches (
    issue_id, batch_code, batch_no, status, note,
    created_by, issued_by, issued_at, completed_by, completed_at,
    created_at, updated_at
)
SELECT
    i.id, 'LX-2026-006-01', 1, 'COMPLETED', 'Đã xuất đủ 20 cuốn chuyển về WH-BK03.',
    u.id, u.id, '2026-05-08T14:00:00+07:00', u.id, '2026-05-08T14:30:00+07:00',
    '2026-05-08T13:30:00+07:00', '2026-05-08T14:30:00+07:00'
FROM unibook.stock_issues i
JOIN unibook.users u ON u.username = 'nvkho'
WHERE i.issue_code = 'YCX-2026-006'
ON CONFLICT (batch_code) DO NOTHING;

INSERT INTO unibook.issue_batch_items (
    issue_id, batch_id, issue_item_id, planned_qty, actual_qty, counted_by, counted_at, note
)
SELECT
    i.id, b.id, it.id, 20, 20, u.id, '2026-05-08T14:00:00+07:00', 'Xuất đủ 20 cuốn chuyển kho'
FROM unibook.stock_issues i
JOIN unibook.stock_issue_batches b ON b.issue_id = i.id AND b.batch_code = 'LX-2026-006-01'
JOIN unibook.stock_issue_items it ON it.issue_id = i.id
JOIN unibook.users u ON u.username = 'nvkho'
WHERE i.issue_code = 'YCX-2026-006'
ON CONFLICT (batch_id, issue_item_id) DO NOTHING;

INSERT INTO unibook.stock_movements (
    warehouse_id, variant_id, movement_type, quantity_change,
    quantity_before, quantity_after, issue_batch_item_id,
    stock_version, note, created_by, created_at
)
SELECT
    i.warehouse_id, it.variant_id, 'ISSUE', -bi.actual_qty,
    205, 185, bi.id,
    COALESCE((
        SELECT MAX(sm.stock_version)
        FROM unibook.stock_movements sm
        WHERE sm.warehouse_id = i.warehouse_id AND sm.variant_id = it.variant_id
    ), 0) + 1,
    'Xuất chuyển kho từ lô LX-2026-006-01 (YCX-2026-006)', u.id, '2026-05-08T14:30:00+07:00'
FROM unibook.stock_issues i
JOIN unibook.stock_issue_batches b ON b.issue_id = i.id AND b.batch_code = 'LX-2026-006-01'
JOIN unibook.issue_batch_items bi ON bi.batch_id = b.id
JOIN unibook.stock_issue_items it ON it.id = bi.issue_item_id
JOIN unibook.users u ON u.username = 'nvkho'
WHERE i.issue_code = 'YCX-2026-006'
ON CONFLICT (issue_batch_item_id) DO NOTHING;

COMMIT;
