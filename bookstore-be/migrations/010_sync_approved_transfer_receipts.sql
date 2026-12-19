-- Đồng bộ các yêu cầu xuất chuyển kho nội bộ đã duyệt trở lên chưa có phiếu nhập liên kết:
-- tự động tạo phiếu nhập kho nội bộ trạng thái PENDING_APPROVAL kèm lô nhập tương ứng (DRAFT).

DO $$
DECLARE
  v_issue RECORD;
  v_year TEXT := to_char(NOW(), 'YYYY');
  v_seq INTEGER;
  v_receipt_code TEXT;
  v_batch_code TEXT;
  v_receipt_id BIGINT;
  v_batch_id BIGINT;
  v_item RECORD;
  v_receipt_item_id BIGINT;
BEGIN
  FOR v_issue IN
    SELECT si.id,
           si.issue_code,
           si.destination_warehouse_id,
           si.note,
           si.created_by,
           COALESCE(si.submitted_by, si.created_by) AS submitted_by,
           COALESCE(si.reviewed_at, NOW()) AS submitted_at
    FROM unibook.stock_issues si
    WHERE si.issue_type = 'INTERNAL_TRANSFER'
      AND si.destination_warehouse_id IS NOT NULL
      AND si.status IN ('APPROVED', 'PARTIAL', 'COMPLETED', 'CLOSED')
      AND NOT EXISTS (
        SELECT 1
        FROM unibook.stock_receipts r
        WHERE r.source_issue_id = si.id
          AND r.status NOT IN ('REJECTED', 'CANCELLED')
      )
    ORDER BY si.id ASC
  LOOP
    SELECT COALESCE(MAX(
      CASE
        WHEN receipt_code ~ ('^YCN-' || v_year || '-[0-9]+$')
        THEN substring(receipt_code FROM '[0-9]+$')::int
        ELSE 0
      END
    ), 0) + 1
    INTO v_seq
    FROM unibook.stock_receipts
    WHERE receipt_code LIKE ('YCN-' || v_year || '-%');

    v_receipt_code := 'YCN-' || v_year || '-' || lpad(v_seq::text, 3, '0');
    v_batch_code := 'LN-' || v_year || '-' || lpad(v_seq::text, 3, '0') || '-01';

    INSERT INTO unibook.stock_receipts (
      receipt_code,
      supplier_id,
      source_issue_id,
      warehouse_id,
      receipt_type,
      status,
      note,
      created_by,
      submitted_by,
      submitted_at
    ) VALUES (
      v_receipt_code,
      NULL,
      v_issue.id,
      v_issue.destination_warehouse_id,
      'INTERNAL_TRANSFER',
      'PENDING_APPROVAL',
      CASE
        WHEN v_issue.note IS NOT NULL AND btrim(v_issue.note) <> ''
        THEN 'Tự động tạo từ yêu cầu xuất chuyển kho ' || v_issue.issue_code || '. ' || v_issue.note
        ELSE 'Tự động tạo từ yêu cầu xuất chuyển kho ' || v_issue.issue_code || '.'
      END,
      v_issue.created_by,
      v_issue.submitted_by,
      v_issue.submitted_at
    )
    RETURNING id INTO v_receipt_id;

    INSERT INTO unibook.stock_receipt_batches (
      receipt_id,
      batch_code,
      batch_no,
      status,
      note,
      created_by
    ) VALUES (
      v_receipt_id,
      v_batch_code,
      1,
      'DRAFT',
      'Lô nhập tự động tạo theo phiếu xuất chuyển kho ' || v_issue.issue_code || '.',
      v_issue.created_by
    )
    RETURNING id INTO v_batch_id;

    FOR v_item IN
      SELECT sii.id, sii.variant_id, sii.requested_qty, sii.note
      FROM unibook.stock_issue_items sii
      WHERE sii.issue_id = v_issue.id
      ORDER BY sii.id ASC
    LOOP
      INSERT INTO unibook.stock_receipt_items (
        receipt_id,
        variant_id,
        source_issue_item_id,
        requested_qty,
        unit_cost,
        note
      ) VALUES (
        v_receipt_id,
        v_item.variant_id,
        v_item.id,
        v_item.requested_qty,
        NULL,
        v_item.note
      )
      RETURNING id INTO v_receipt_item_id;

      INSERT INTO unibook.receipt_batch_items (
        receipt_id,
        batch_id,
        receipt_item_id,
        planned_qty,
        note
      ) VALUES (
        v_receipt_id,
        v_batch_id,
        v_receipt_item_id,
        v_item.requested_qty,
        NULL
      );
    END LOOP;
  END LOOP;
END $$;
