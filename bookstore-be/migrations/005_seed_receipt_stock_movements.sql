-- Seed stock_movements for the remaining completed receipt batches
-- (LN-2026-001-01 on YCN-2026-001 and LN-2026-002-01 on YCN-2026-002)
-- so all completed stock receipts & batches display stock movement results.
-- Ensures matching inventory rows exist first (FK fk_29_stock_movements).
-- Safe to re-run: ON CONFLICT DO NOTHING.

BEGIN;

-- Ensure inventory row exists for (WH-DA02, UB-CSDL-PB)
INSERT INTO unibook.inventory (warehouse_id, variant_id, quantity_on_hand, reorder_point, stock_version)
SELECT r.warehouse_id, i.variant_id, 185, 50, 1
FROM unibook.stock_receipts r
JOIN unibook.stock_receipt_items i ON i.receipt_id = r.id
WHERE r.receipt_code IN ('YCN-2026-001', 'YCN-2026-002')
ON CONFLICT (warehouse_id, variant_id) DO NOTHING;

INSERT INTO unibook.stock_movements (
    warehouse_id, variant_id, movement_type, quantity_change,
    quantity_before, quantity_after, receipt_batch_item_id,
    stock_version, note, created_by, created_at
)
SELECT
    r.warehouse_id, i.variant_id, 'RECEIPT', bi.actual_qty,
    220, 320, bi.id,
    COALESCE((
        SELECT MAX(sm.stock_version)
        FROM unibook.stock_movements sm
        WHERE sm.warehouse_id = r.warehouse_id AND sm.variant_id = i.variant_id
    ), 0) + 1,
    'Nhập kho từ lô LN-2026-001-01 (YCN-2026-001)', u.id, '2026-05-02T08:50:00+07:00'
FROM unibook.stock_receipts r
JOIN unibook.stock_receipt_batches b ON b.receipt_id = r.id AND b.batch_code = 'LN-2026-001-01'
JOIN unibook.receipt_batch_items bi ON bi.batch_id = b.id
JOIN unibook.stock_receipt_items i ON i.id = bi.receipt_item_id
JOIN unibook.users u ON u.username = 'nvkho'
WHERE r.receipt_code = 'YCN-2026-001'
ON CONFLICT (receipt_batch_item_id) DO NOTHING;

INSERT INTO unibook.stock_movements (
    warehouse_id, variant_id, movement_type, quantity_change,
    quantity_before, quantity_after, receipt_batch_item_id,
    stock_version, note, created_by, created_at
)
SELECT
    r.warehouse_id, i.variant_id, 'RECEIPT', bi.actual_qty,
    105, 185, bi.id,
    COALESCE((
        SELECT MAX(sm.stock_version)
        FROM unibook.stock_movements sm
        WHERE sm.warehouse_id = r.warehouse_id AND sm.variant_id = i.variant_id
    ), 0) + 1,
    'Nhập kho từ lô LN-2026-002-01 (YCN-2026-002)', u.id, '2026-05-06T10:45:00+07:00'
FROM unibook.stock_receipts r
JOIN unibook.stock_receipt_batches b ON b.receipt_id = r.id AND b.batch_code = 'LN-2026-002-01'
JOIN unibook.receipt_batch_items bi ON bi.batch_id = b.id
JOIN unibook.stock_receipt_items i ON i.id = bi.receipt_item_id
JOIN unibook.users u ON u.username = 'nvkho'
WHERE r.receipt_code = 'YCN-2026-002'
ON CONFLICT (receipt_batch_item_id) DO NOTHING;

COMMIT;
