-- Tự động tạo lô xuất LX-...-01 (DRAFT) cho các phiếu xuất chuyển kho nội bộ
-- đã ở trạng thái APPROVED nhưng chưa có lô xuất nào, đảm bảo đối xứng với lô nhập.

DO $$
DECLARE
  v_issue RECORD;
  v_batch_code TEXT;
  v_batch_id BIGINT;
  v_item RECORD;
BEGIN
  FOR v_issue IN
    SELECT si.id, si.issue_code, si.created_by
    FROM unibook.stock_issues si
    WHERE si.issue_type = 'INTERNAL_TRANSFER'
      AND si.status = 'APPROVED'
      AND NOT EXISTS (
        SELECT 1
        FROM unibook.stock_issue_batches b
        WHERE b.issue_id = si.id
      )
    ORDER BY si.id ASC
  LOOP
    v_batch_code := regexp_replace(v_issue.issue_code, '^YCX-', 'LX-') || '-01';

    INSERT INTO unibook.stock_issue_batches (
      issue_id,
      batch_code,
      batch_no,
      status,
      note,
      created_by
    ) VALUES (
      v_issue.id,
      v_batch_code,
      1,
      'DRAFT',
      'Lô xuất tự động tạo theo phiếu chuyển kho ' || v_issue.issue_code || '.',
      v_issue.created_by
    )
    RETURNING id INTO v_batch_id;

    FOR v_item IN
      SELECT id, requested_qty
      FROM unibook.stock_issue_items
      WHERE issue_id = v_issue.id
      ORDER BY id ASC
    LOOP
      INSERT INTO unibook.issue_batch_items (
        issue_id,
        batch_id,
        issue_item_id,
        planned_qty,
        note
      ) VALUES (
        v_issue.id,
        v_batch_id,
        v_item.id,
        v_item.requested_qty,
        NULL
      );
    END LOOP;
  END LOOP;
END $$;
