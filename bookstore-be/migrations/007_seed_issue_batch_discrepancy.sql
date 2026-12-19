-- Seed disposal_details for YCX-2026-002 and a PENDING_REVIEW issue batch
-- (LX-2026-001-01 on YCX-2026-001) with an issue_discrepancies record so
-- developers can immediately inspect & review discrepancy handling on Chi tiết lô xuất.
-- Safe to re-run: ON CONFLICT DO NOTHING.

BEGIN;

-- 1. Disposal detail for YCX-2026-002 (DAMAGED_GOODS_DISPOSAL)
INSERT INTO unibook.disposal_details (
    issue_item_id, damage_reason_code, damage_reason, handling_note
)
SELECT
    it.id, 'MOLD_DAMAGE',
    'Ấn phẩm bị ẩm mốc, hư hỏng và không còn khả năng sử dụng',
    'Đã lập biên bản tiêu hủy và chuyển đơn vị xử lý giấy vụn.'
FROM unibook.stock_issues i
JOIN unibook.stock_issue_items it ON it.issue_id = i.id
WHERE i.issue_code = 'YCX-2026-002'
ON CONFLICT (issue_item_id) DO NOTHING;

-- 2. Issue batch LX-2026-001-01 (PENDING_REVIEW) on YCX-2026-001 (planned 40, actual 35)
INSERT INTO unibook.stock_issue_batches (
    issue_id, batch_code, batch_no, status, note,
    created_by, issued_by, issued_at, created_at, updated_at
)
SELECT
    i.id, 'LX-2026-001-01', 1, 'PENDING_REVIEW',
    'Soạn hàng đợt 1 cho Bộ phận Hỗ trợ sinh viên, thiếu 5 cuốn do kiểm đếm thực tế.',
    u.id, u.id, '2026-05-10T10:00:00+07:00',
    '2026-05-10T09:15:00+07:00', '2026-05-10T10:15:00+07:00'
FROM unibook.stock_issues i
JOIN unibook.users u ON u.username = 'nvkho'
WHERE i.issue_code = 'YCX-2026-001'
ON CONFLICT (batch_code) DO NOTHING;

INSERT INTO unibook.issue_batch_items (
    issue_id, batch_id, issue_item_id, planned_qty, actual_qty,
    counted_by, counted_at, note
)
SELECT
    i.id, b.id, it.id, 40, 35,
    u.id, '2026-05-10T10:00:00+07:00', 'Thực xuất 35/40 cuốn (5 cuốn rách bìa giữ lại)'
FROM unibook.stock_issues i
JOIN unibook.stock_issue_batches b ON b.issue_id = i.id AND b.batch_code = 'LX-2026-001-01'
JOIN unibook.stock_issue_items it ON it.issue_id = i.id
JOIN unibook.users u ON u.username = 'nvkho'
WHERE i.issue_code = 'YCX-2026-001'
ON CONFLICT (batch_id, issue_item_id) DO NOTHING;

INSERT INTO unibook.issue_discrepancies (
    batch_id, submitted_by, submitted_at, submission_reason
)
SELECT
    b.id, u.id, '2026-05-10T10:15:00+07:00',
    'Khi soạn hàng phát hiện 5 cuốn bị rách bìa không đạt chất lượng cấp phát, đề xuất duyệt thực xuất 35 cuốn.'
FROM unibook.stock_issue_batches b
JOIN unibook.users u ON u.username = 'nvkho'
WHERE b.batch_code = 'LX-2026-001-01'
ON CONFLICT (batch_id) DO NOTHING;

INSERT INTO unibook.issue_discrepancy_items (
    discrepancy_id, batch_id, batch_item_id, note
)
SELECT
    d.id, b.id, bi.id, 'Thiếu 5 cuốn so với kế hoạch ban đầu'
FROM unibook.stock_issue_batches b
JOIN unibook.issue_discrepancies d ON d.batch_id = b.id
JOIN unibook.issue_batch_items bi ON bi.batch_id = b.id
WHERE b.batch_code = 'LX-2026-001-01'
ON CONFLICT (batch_item_id) DO NOTHING;

COMMIT;
