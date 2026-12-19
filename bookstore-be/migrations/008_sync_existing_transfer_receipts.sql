-- Backfill synchronized INTERNAL_TRANSFER stock_receipts for any existing
-- INTERNAL_TRANSFER stock_issues (e.g. YCX-2026-004 from WH-DA02 to WH-BK03)
-- that do not yet have a live linked transfer receipt.
-- Safe to re-run: guarded by NOT EXISTS on uq_live_transfer_receipt.

BEGIN;

INSERT INTO unibook.stock_receipts (
    receipt_code, supplier_id, warehouse_id, source_issue_id, receipt_type,
    status, note, created_by, created_at, updated_at
)
SELECT
    'YCN-2026-006',
    NULL,
    i.destination_warehouse_id,
    i.id,
    'INTERNAL_TRANSFER',
    'DRAFT',
    'Yêu cầu nhập chuyển kho tự động từ phiếu xuất ' || i.issue_code || '.',
    i.created_by,
    i.created_at,
    i.updated_at
FROM unibook.stock_issues i
WHERE i.issue_code = 'YCX-2026-004'
  AND i.issue_type = 'INTERNAL_TRANSFER'
  AND i.destination_warehouse_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM unibook.stock_receipts r
      WHERE r.source_issue_id = i.id
        AND r.status NOT IN ('REJECTED', 'CANCELLED')
  )
ON CONFLICT (receipt_code) DO NOTHING;

INSERT INTO unibook.stock_receipt_items (
    receipt_id, variant_id, source_issue_item_id, requested_qty, note
)
SELECT
    r.id,
    it.variant_id,
    it.id,
    it.requested_qty,
    it.note
FROM unibook.stock_receipts r
JOIN unibook.stock_issues i ON i.id = r.source_issue_id
JOIN unibook.stock_issue_items it ON it.issue_id = i.id
WHERE i.issue_code = 'YCX-2026-004'
  AND r.receipt_type = 'INTERNAL_TRANSFER'
ON CONFLICT (receipt_id, variant_id) DO NOTHING;

COMMIT;
