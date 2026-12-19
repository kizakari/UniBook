-- Seed an additional DRAFT receipt batch (LN-2026-003-02) on YCN-2026-003
-- so developers can immediately test recording actual quantities, submitting
-- discrepancy review, cancelling, or completing a batch on REC-05.
-- Safe to re-run: ON CONFLICT DO NOTHING.

BEGIN;

INSERT INTO unibook.stock_receipt_batches (
    receipt_id, batch_code, batch_no, status, note,
    created_by, created_at, updated_at
)
SELECT
    r.id, 'LN-2026-003-02', 2, 'DRAFT',
    'Đợt giao hàng thứ 2 dự kiến 30 cuốn từ NCC-001 (đang chờ kiểm đếm).',
    u.id, '2026-05-12T10:15:00+07:00', '2026-05-12T10:15:00+07:00'
FROM unibook.stock_receipts r
JOIN unibook.users u ON u.username = 'nvkho'
WHERE r.receipt_code = 'YCN-2026-003'
ON CONFLICT (batch_code) DO NOTHING;

INSERT INTO unibook.receipt_batch_items (
    receipt_id, batch_id, receipt_item_id, planned_qty, note
)
SELECT
    r.id, b.id, i.id, 30, 'Dự kiến giao đợt 2 (30/50 cuốn còn lại)'
FROM unibook.stock_receipts r
JOIN unibook.stock_receipt_batches b ON b.receipt_id = r.id AND b.batch_code = 'LN-2026-003-02'
JOIN unibook.stock_receipt_items i ON i.receipt_id = r.id
WHERE r.receipt_code = 'YCN-2026-003'
ON CONFLICT (batch_id, receipt_item_id) DO NOTHING;

COMMIT;
