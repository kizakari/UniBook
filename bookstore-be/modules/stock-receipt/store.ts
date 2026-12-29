// Lưu trữ & giao dịch Yêu cầu nhập kho trên PostgreSQL (unibook.stock_receipts).
import { QueryTypes, type Transaction } from 'sequelize'
import type { Database } from '../../config/database.js'
import { DATABASE_SCHEMA } from '../../config/database.js'
import {
  assertCanCancel,
  assertCanCloseRemaining,
  assertCanCreateBatch,
  assertCanEdit,
  assertCanReview,
  assertCanSubmit,
  formatBatchCode,
  formatReceiptCode,
  receiptErrors,
} from './rules.js'
import type {
  BatchDetailItem,
  BatchDiscrepancy,
  BatchDiscrepancyItem,
  CancelBatchInput,
  CancelStockReceiptInput,
  CloseStockReceiptInput,
  CompleteBatchInput,
  CreateBatchInput,
  CreateStockReceiptInput,
  EligibleTransferIssue,
  EligibleTransferIssueItem,
  PhysicalVariantOption,
  ReceiptStatus,
  ReviewDiscrepancyInput,
  ReviewStockReceiptInput,
  SaveBatchCountsInput,
  StockReceiptBatch,
  StockReceiptBatchDetail,
  StockReceiptBatchItem,
  StockReceiptDetail,
  StockReceiptItem,
  StockReceiptListQuery,
  StockReceiptMovement,
  StockReceiptSummary,
  SubmitDiscrepancyInput,
  UpdateStockReceiptInput,
} from './types.js'

const S = DATABASE_SCHEMA
const ISO = (col: string) =>
  `to_char(${col} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`
const ISO_OPT = (col: string) =>
  `CASE WHEN ${col} IS NULL THEN NULL ELSE ${ISO(col)} END`

export interface StockReceiptStore {
  list(
    query: StockReceiptListQuery,
  ): Promise<{ rows: StockReceiptSummary[]; total: number }>
  get(id: string): Promise<StockReceiptDetail | null>
  listPhysicalVariants(keyword?: string): Promise<PhysicalVariantOption[]>
  listEligibleTransferIssues(): Promise<EligibleTransferIssue[]>
  create(
    input: CreateStockReceiptInput,
    actorId: string,
  ): Promise<StockReceiptDetail>
  update(
    id: string,
    input: UpdateStockReceiptInput,
    actorId: string,
  ): Promise<StockReceiptDetail>
  submit(
    id: string,
    version: number,
    actorId: string,
  ): Promise<StockReceiptDetail>
  review(
    id: string,
    input: ReviewStockReceiptInput,
    actorId: string,
  ): Promise<StockReceiptDetail>
  cancel(
    id: string,
    input: CancelStockReceiptInput,
    actorId: string,
  ): Promise<StockReceiptDetail>
  closeRemaining(
    id: string,
    input: CloseStockReceiptInput,
    actorId: string,
  ): Promise<StockReceiptDetail>
  stopTransfer(
    id: string,
    input: CloseStockReceiptInput,
    actorId: string,
  ): Promise<StockReceiptDetail>
  createBatch(
    id: string,
    input: CreateBatchInput,
    actorId: string,
  ): Promise<StockReceiptDetail>
  completeBatch(
    id: string,
    batchId: string,
    input: CompleteBatchInput,
    actorId: string,
  ): Promise<StockReceiptDetail>
  getBatch(id: string, batchId: string): Promise<StockReceiptBatchDetail | null>
  saveBatchCounts(
    id: string,
    batchId: string,
    input: SaveBatchCountsInput,
    actorId: string,
  ): Promise<StockReceiptBatchDetail>
  submitDiscrepancy(
    id: string,
    batchId: string,
    input: SubmitDiscrepancyInput,
    actorId: string,
  ): Promise<StockReceiptBatchDetail>
  reviewDiscrepancy(
    id: string,
    batchId: string,
    input: ReviewDiscrepancyInput,
    actorId: string,
  ): Promise<StockReceiptBatchDetail>
  cancelBatch(
    id: string,
    batchId: string,
    input: CancelBatchInput,
    actorId: string,
  ): Promise<StockReceiptBatchDetail>
}

interface ReceiptRow extends StockReceiptSummary {
  submitted_by: string | null
  submitted_by_name: string | null
  submitted_at: string | null
  reviewed_by: string | null
  reviewed_by_name: string | null
  reviewed_at: string | null
  review_decision: 'APPROVED' | 'REJECTED' | null
  review_note: string | null
  cancelled_by: string | null
  cancelled_by_name: string | null
  cancelled_at: string | null
  cancellation_reason: string | null
  closed_by: string | null
  closed_by_name: string | null
  closed_at: string | null
  closure_reason: string | null
  completed_at: string | null
}

interface RawItemRow {
  id: string
  variant_id: string
  sku: string
  product_title: string
  product_slug: string
  format: string
  requested_qty: number
  approved_qty: number | null
  received_qty: number
  in_progress_qty: number
  closed_qty: number | null
  unit_cost: string | null
  note: string | null
}

interface RawBatchRow {
  id: string
  batch_code: string
  batch_no: number
  status: StockReceiptBatch['status']
  note: string | null
  created_by: string
  created_by_name: string
  received_by: string | null
  received_by_name: string | null
  received_at: string | null
  completed_by: string | null
  completed_by_name: string | null
  completed_at: string | null
  version: number
  created_at: string
  updated_at: string
}

interface RawBatchItemRow extends StockReceiptBatchItem {
  batch_id: string
}

export function createStockReceiptStore(db: Database): StockReceiptStore {
  const { sequelize } = db

  const select = <T>(
    sql: string,
    replacements: Record<string, unknown>,
    transaction?: Transaction,
  ) =>
    sequelize.query(sql, {
      replacements,
      type: QueryTypes.SELECT,
      transaction,
    }) as Promise<T[]>

  const exec = (
    sql: string,
    replacements: Record<string, unknown>,
    transaction: Transaction,
  ) => sequelize.query(sql, { replacements, transaction })

  async function audit(
    t: Transaction,
    actorId: string,
    entityId: string,
    action: string,
    oldValues: unknown,
    newValues: unknown,
  ) {
    await exec(
      `INSERT INTO ${S}.audit_logs (actor_id, entity_type, entity_id, action, old_values, new_values)
       VALUES (:actorId, 'STOCK_RECEIPT', :entityId, :action, CAST(:oldValues AS jsonb), CAST(:newValues AS jsonb))`,
      {
        actorId,
        entityId,
        action,
        oldValues: oldValues === null ? null : JSON.stringify(oldValues),
        newValues: newValues === null ? null : JSON.stringify(newValues),
      },
      t,
    )
  }

  async function loadDetail(
    id: string,
    t?: Transaction,
  ): Promise<StockReceiptDetail | null> {
    const [head] = await select<ReceiptRow>(
      `SELECT
         r.id::text AS id,
         r.receipt_code,
         r.receipt_type,
         r.warehouse_id::text AS warehouse_id,
         w.code AS warehouse_code,
         w.name AS warehouse_name,
         r.supplier_id::text AS supplier_id,
         s.code AS supplier_code,
         s.name AS supplier_name,
         r.source_issue_id::text AS source_issue_id,
         si.issue_code AS source_issue_code,
         sw.code AS source_warehouse_code,
         sw.name AS source_warehouse_name,
         r.status,
         r.note,
         r.created_by::text AS created_by,
         COALESCE(uc.display_name, uc.username) AS created_by_name,
         r.submitted_by::text AS submitted_by,
         COALESCE(us.display_name, us.username) AS submitted_by_name,
         ${ISO_OPT('r.submitted_at')} AS submitted_at,
         r.reviewed_by::text AS reviewed_by,
         COALESCE(ur.display_name, ur.username) AS reviewed_by_name,
         ${ISO_OPT('r.reviewed_at')} AS reviewed_at,
         r.review_decision,
         r.review_note,
         r.cancelled_by::text AS cancelled_by,
         COALESCE(ux.display_name, ux.username) AS cancelled_by_name,
         ${ISO_OPT('r.cancelled_at')} AS cancelled_at,
         r.cancellation_reason,
         r.closed_by::text AS closed_by,
         COALESCE(ucl.display_name, ucl.username) AS closed_by_name,
         ${ISO_OPT('r.closed_at')} AS closed_at,
         r.closure_reason,
         ${ISO_OPT('r.completed_at')} AS completed_at,
         r.version,
         ${ISO('r.created_at')} AS created_at,
         ${ISO('r.updated_at')} AS updated_at
       FROM ${S}.stock_receipts r
       JOIN ${S}.warehouses w ON w.id = r.warehouse_id
       LEFT JOIN ${S}.suppliers s ON s.id = r.supplier_id
       LEFT JOIN ${S}.stock_issues si ON si.id = r.source_issue_id
       LEFT JOIN ${S}.warehouses sw ON sw.id = si.warehouse_id
       JOIN ${S}.users uc ON uc.id = r.created_by
       LEFT JOIN ${S}.users us ON us.id = r.submitted_by
       LEFT JOIN ${S}.users ur ON ur.id = r.reviewed_by
       LEFT JOIN ${S}.users ux ON ux.id = r.cancelled_by
       LEFT JOIN ${S}.users ucl ON ucl.id = r.closed_by
       WHERE r.id = :id`,
      { id },
      t,
    )
    if (!head) return null

    const rawItems = await select<RawItemRow>(
      `SELECT
         i.id::text AS id,
         i.variant_id::text AS variant_id,
         v.sku,
         p.title AS product_title,
         p.slug AS product_slug,
         v.format,
         i.requested_qty,
         i.approved_qty,
         COALESCE((
           SELECT SUM(bi.actual_qty)::int
           FROM ${S}.receipt_batch_items bi
           JOIN ${S}.stock_receipt_batches b ON b.id = bi.batch_id
           WHERE bi.receipt_item_id = i.id AND b.status = 'COMPLETED'
         ), 0) AS received_qty,
         COALESCE((
           SELECT SUM(bi.planned_qty)::int
           FROM ${S}.receipt_batch_items bi
           JOIN ${S}.stock_receipt_batches b ON b.id = bi.batch_id
           WHERE bi.receipt_item_id = i.id
             AND b.status IN ('DRAFT', 'PENDING_REVIEW', 'APPROVED')
         ), 0) AS in_progress_qty,
         i.closed_qty,
         i.unit_cost::text AS unit_cost,
         i.note
       FROM ${S}.stock_receipt_items i
       JOIN ${S}.product_variants v ON v.id = i.variant_id
       JOIN ${S}.products p ON p.id = v.product_id
       WHERE i.receipt_id = :id
       ORDER BY i.id ASC`,
      { id },
      t,
    )

    const items: StockReceiptItem[] = rawItems.map((row) => {
      const approved = row.approved_qty
      const received = Number(row.received_qty) || 0
      const inProgress = Number(row.in_progress_qty) || 0
      const closed = row.closed_qty ?? 0
      const remaining =
        approved === null ? 0 : Math.max(0, approved - received - closed)
      return {
        id: row.id,
        variant_id: row.variant_id,
        sku: row.sku,
        product_title: row.product_title,
        product_slug: row.product_slug,
        format: row.format,
        requested_qty: row.requested_qty,
        approved_qty: approved,
        received_qty: received,
        in_progress_qty: inProgress,
        closed_qty: closed,
        remaining_qty: remaining,
        unit_cost: row.unit_cost === null ? null : Number(row.unit_cost),
        note: row.note,
      }
    })

    const rawBatches = await select<RawBatchRow>(
      `SELECT
         b.id::text AS id,
         b.batch_code,
         b.batch_no,
         b.status,
         b.note,
         b.created_by::text AS created_by,
         COALESCE(uc.display_name, uc.username) AS created_by_name,
         b.received_by::text AS received_by,
         COALESCE(ur.display_name, ur.username) AS received_by_name,
         ${ISO_OPT('b.received_at')} AS received_at,
         b.completed_by::text AS completed_by,
         COALESCE(uco.display_name, uco.username) AS completed_by_name,
         ${ISO_OPT('b.completed_at')} AS completed_at,
         b.version,
         ${ISO('b.created_at')} AS created_at,
         ${ISO('b.updated_at')} AS updated_at
       FROM ${S}.stock_receipt_batches b
       JOIN ${S}.users uc ON uc.id = b.created_by
       LEFT JOIN ${S}.users ur ON ur.id = b.received_by
       LEFT JOIN ${S}.users uco ON uco.id = b.completed_by
       WHERE b.receipt_id = :id
       ORDER BY b.batch_no DESC`,
      { id },
      t,
    )

    const rawBatchItems = await select<RawBatchItemRow>(
      `SELECT
         bi.id::text AS id,
         bi.batch_id::text AS batch_id,
         bi.receipt_item_id::text AS receipt_item_id,
         i.variant_id::text AS variant_id,
         v.sku,
         p.title AS product_title,
         bi.planned_qty,
         bi.actual_qty,
         bi.note
       FROM ${S}.receipt_batch_items bi
       JOIN ${S}.stock_receipt_items i ON i.id = bi.receipt_item_id
       JOIN ${S}.product_variants v ON v.id = i.variant_id
       JOIN ${S}.products p ON p.id = v.product_id
       WHERE bi.receipt_id = :id
       ORDER BY bi.id ASC`,
      { id },
      t,
    )

    const batchItemsMap = new Map<string, StockReceiptBatchItem[]>()
    for (const bi of rawBatchItems) {
      const list = batchItemsMap.get(bi.batch_id) ?? []
      list.push({
        id: bi.id,
        receipt_item_id: bi.receipt_item_id,
        variant_id: bi.variant_id,
        sku: bi.sku,
        product_title: bi.product_title,
        planned_qty: bi.planned_qty,
        actual_qty: bi.actual_qty,
        note: bi.note,
      })
      batchItemsMap.set(bi.batch_id, list)
    }

    const batches: StockReceiptBatch[] = rawBatches.map((b) => {
      const bItems = batchItemsMap.get(b.id) ?? []
      return {
        ...b,
        total_planned_qty: bItems.reduce((sum, x) => sum + x.planned_qty, 0),
        total_actual_qty: bItems.reduce(
          (sum, x) => sum + (x.actual_qty ?? 0),
          0,
        ),
        items: bItems,
      }
    })

    const movements = await select<StockReceiptMovement>(
      `SELECT
         sm.id::text AS id,
         b.id::text AS batch_id,
         b.batch_code,
         sm.variant_id::text AS variant_id,
         v.sku,
         p.title AS product_title,
         sm.quantity_change,
         sm.quantity_before,
         sm.quantity_after,
         COALESCE(u.display_name, u.username) AS created_by_name,
         sm.note,
         ${ISO('sm.created_at')} AS created_at
       FROM ${S}.stock_movements sm
       JOIN ${S}.receipt_batch_items bi ON bi.id = sm.receipt_batch_item_id
       JOIN ${S}.stock_receipt_batches b ON b.id = bi.batch_id
       JOIN ${S}.product_variants v ON v.id = sm.variant_id
       JOIN ${S}.products p ON p.id = v.product_id
       JOIN ${S}.users u ON u.id = sm.created_by
       WHERE bi.receipt_id = :id
       ORDER BY sm.created_at DESC, sm.id DESC`,
      { id },
      t,
    )

    let sourceIssued: number | undefined
    let inTransit: number | undefined
    let sourceUnissued: number | undefined
    if (head.source_issue_id) {
      const [issuedRow] = await select<{ total_issued: number }>(
        `SELECT COALESCE(SUM(CASE WHEN b.status = 'COMPLETED' THEN bi.actual_qty ELSE 0 END), 0)::int AS total_issued
         FROM ${S}.issue_batch_items bi
         JOIN ${S}.stock_issue_batches b ON b.id = bi.batch_id
         WHERE bi.issue_id = :sourceIssueId`,
        { sourceIssueId: head.source_issue_id },
        t,
      )
      sourceIssued = issuedRow?.total_issued ?? 0
      inTransit = Math.max(
        0,
        sourceIssued - items.reduce((s, i) => s + i.received_qty, 0),
      )
      const [unissuedRow] = await select<{ total_unissued: number }>(
        `SELECT CASE
           WHEN si.status IN ('APPROVED', 'PARTIAL') THEN COALESCE((
             SELECT SUM(GREATEST(0, COALESCE(sii.approved_qty, 0) - sii.closed_qty - COALESCE((
               SELECT SUM(bi.actual_qty)::int
               FROM ${S}.issue_batch_items bi
               JOIN ${S}.stock_issue_batches b ON b.id = bi.batch_id
               WHERE bi.issue_item_id = sii.id AND b.status = 'COMPLETED'
             ), 0)))::int
             FROM ${S}.stock_issue_items sii
             WHERE sii.issue_id = si.id
           ), 0)
           ELSE 0
         END AS total_unissued
         FROM ${S}.stock_issues si
         WHERE si.id = :sourceIssueId`,
        { sourceIssueId: head.source_issue_id },
        t,
      )
      sourceUnissued = unissuedRow?.total_unissued ?? 0
    }

    const summary = {
      total_requested: items.reduce((s, i) => s + i.requested_qty, 0),
      total_approved: items.reduce((s, i) => s + (i.approved_qty ?? 0), 0),
      total_received: items.reduce((s, i) => s + i.received_qty, 0),
      total_in_progress: items.reduce((s, i) => s + i.in_progress_qty, 0),
      total_closed: items.reduce((s, i) => s + i.closed_qty, 0),
      total_remaining: items.reduce((s, i) => s + i.remaining_qty, 0),
      ...(sourceIssued !== undefined
        ? {
            source_issued: sourceIssued,
            in_transit: inTransit,
            source_unissued: sourceUnissued,
          }
        : {}),
    }

    return { ...head, summary, items, batches, movements }
  }

  /** Tính số lượng hàng đang trên đường vận chuyển (đã xuất kho nguồn nhưng kho đích chưa nhận). */
  async function getInTransitQty(
    t: Transaction,
    receiptId: string,
    sourceIssueId: string | null,
  ): Promise<number> {
    if (!sourceIssueId) return 0
    const [issuedRow] = await select<{ total_issued: number }>(
      `SELECT COALESCE(SUM(CASE WHEN b.status = 'COMPLETED' THEN bi.actual_qty ELSE 0 END), 0)::int AS total_issued
       FROM ${S}.issue_batch_items bi
       JOIN ${S}.stock_issue_batches b ON b.id = bi.batch_id
       WHERE bi.issue_id = :sourceIssueId`,
      { sourceIssueId },
      t,
    )
    const [receivedRow] = await select<{ total_received: number }>(
      `SELECT COALESCE(SUM(CASE WHEN b.status = 'COMPLETED' THEN bi.actual_qty ELSE 0 END), 0)::int AS total_received
       FROM ${S}.receipt_batch_items bi
       JOIN ${S}.stock_receipt_batches b ON b.id = bi.batch_id
       WHERE bi.receipt_id = :receiptId`,
      { receiptId },
      t,
    )
    return Math.max(
      0,
      (issuedRow?.total_issued ?? 0) - (receivedRow?.total_received ?? 0),
    )
  }

  /** Tự động hủy phiếu xuất chuyển kho đối ứng nếu đầu kho nguồn chưa phát sinh lô nào. */
  async function cancelLinkedIssueIfUnused(
    t: Transaction,
    sourceIssueId: string | null,
    actorId: string,
    reason: string,
  ) {
    if (!sourceIssueId) return
    const [linked] = await select<{ id: string; status: string }>(
      `SELECT i.id::text AS id, i.status
       FROM ${S}.stock_issues i
       WHERE i.id = :sourceIssueId
         AND i.issue_type = 'INTERNAL_TRANSFER'
         AND i.status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED')
         AND NOT EXISTS (
           SELECT 1 FROM ${S}.stock_issue_batches b
           WHERE b.issue_id = i.id AND b.status <> 'CANCELLED'
         )
       FOR UPDATE`,
      { sourceIssueId },
      t,
    )
    if (!linked) return
    await exec(
      `UPDATE ${S}.stock_issues
       SET status = 'CANCELLED',
           cancelled_by = :actorId,
           cancelled_at = NOW(),
           cancellation_reason = :reason,
           version = version + 1,
           updated_at = NOW()
       WHERE id = :issueId`,
      { issueId: linked.id, actorId, reason },
      t,
    )
    await exec(
      `INSERT INTO ${S}.audit_logs (actor_id, entity_type, entity_id, action, old_values, new_values)
       VALUES (:actorId, 'STOCK_ISSUE', :issueId, 'AUTO_CANCEL_TRANSFER', CAST(:oldVal AS jsonb), CAST(:newVal AS jsonb))`,
      {
        actorId,
        issueId: linked.id,
        oldVal: JSON.stringify({ status: linked.status }),
        newVal: JSON.stringify({ status: 'CANCELLED', reason }),
      },
      t,
    )
  }

  /** Tự động đóng phần chưa xuất của phiếu xuất chuyển kho đối ứng khi kho đích đóng phần còn lại. */
  async function closeLinkedIssueRemaining(
    t: Transaction,
    sourceIssueId: string | null,
    actorId: string,
    reason: string,
  ) {
    if (!sourceIssueId) return
    const [linked] = await select<{ id: string; status: string }>(
      `SELECT i.id::text AS id, i.status
       FROM ${S}.stock_issues i
       WHERE i.id = :sourceIssueId
         AND i.issue_type = 'INTERNAL_TRANSFER'
         AND i.status = 'PARTIAL'
         AND NOT EXISTS (
           SELECT 1 FROM ${S}.stock_issue_batches b
           WHERE b.issue_id = i.id
             AND b.status IN ('DRAFT', 'PENDING_REVIEW', 'APPROVED')
         )
       FOR UPDATE`,
      { sourceIssueId },
      t,
    )
    if (!linked) return

    await exec(
      `UPDATE ${S}.stock_issue_items sii
       SET closed_qty = GREATEST(
             0,
             COALESCE(sii.approved_qty, 0) - COALESCE((
               SELECT SUM(bi.actual_qty)::int
               FROM ${S}.issue_batch_items bi
               JOIN ${S}.stock_issue_batches b ON b.id = bi.batch_id
               WHERE bi.issue_item_id = sii.id AND b.status = 'COMPLETED'
             ), 0)
           ),
           updated_at = NOW()
       WHERE sii.issue_id = :issueId`,
      { issueId: linked.id },
      t,
    )
    await exec(
      `UPDATE ${S}.stock_issues
       SET status = 'CLOSED',
           closed_by = :actorId,
           closed_at = NOW(),
           closure_reason = :reason,
           version = version + 1,
           updated_at = NOW()
       WHERE id = :issueId`,
      { issueId: linked.id, actorId, reason },
      t,
    )
    await exec(
      `INSERT INTO ${S}.audit_logs (actor_id, entity_type, entity_id, action, old_values, new_values)
       VALUES (:actorId, 'STOCK_ISSUE', :issueId, 'AUTO_CLOSE_TRANSFER', CAST(:oldVal AS jsonb), CAST(:newVal AS jsonb))`,
      {
        actorId,
        issueId: linked.id,
        oldVal: JSON.stringify({ status: linked.status }),
        newVal: JSON.stringify({ status: 'CLOSED', reason }),
      },
      t,
    )
  }

  async function lockReceipt(t: Transaction, id: string, version?: number) {
    const [row] = await select<{
      id: string
      receipt_code: string
      warehouse_id: string
      supplier_id: string | null
      source_issue_id: string | null
      status: ReceiptStatus
      created_by: string
      submitted_by: string | null
      version: number
    }>(
      `SELECT id::text AS id, receipt_code, warehouse_id::text AS warehouse_id,
              supplier_id::text AS supplier_id, source_issue_id::text AS source_issue_id,
              status, created_by::text AS created_by, submitted_by::text AS submitted_by, version
       FROM ${S}.stock_receipts
       WHERE id = :id
       FOR UPDATE`,
      { id },
      t,
    )
    if (!row) throw receiptErrors.notFound()
    if (version !== undefined && row.version !== version)
      throw receiptErrors.stale()
    return row
  }

  async function validateReferences(
    t: Transaction,
    warehouseId: string,
    supplierId: string | null,
    variantIds?: string[],
  ) {
    const [wh] = await select<{ id: string; status: string }>(
      `SELECT id::text AS id, status FROM ${S}.warehouses WHERE id = :warehouseId`,
      { warehouseId },
      t,
    )
    if (!wh)
      throw receiptErrors.validation('warehouse_id', 'Kho nhập không tồn tại.')
    if (wh.status !== 'ACTIVE')
      throw receiptErrors.validation(
        'warehouse_id',
        'Chỉ có thể chọn kho đang hoạt động.',
      )

    if (supplierId) {
      const [sup] = await select<{ id: string; status: string }>(
        `SELECT id::text AS id, status FROM ${S}.suppliers WHERE id = :supplierId`,
        { supplierId },
        t,
      )
      if (!sup)
        throw receiptErrors.validation(
          'supplier_id',
          'Nhà cung cấp không tồn tại.',
        )
      if (sup.status !== 'ACTIVE')
        throw receiptErrors.validation(
          'supplier_id',
          'Chỉ có thể chọn nhà cung cấp đang hoạt động.',
        )
    }

    if (variantIds && variantIds.length > 0) {
      const valid = await select<{ id: string }>(
        `SELECT id::text AS id
         FROM ${S}.product_variants
         WHERE id IN (:variantIds) AND variant_type = 'PHYSICAL' AND status = 'ACTIVE'`,
        { variantIds },
        t,
      )
      if (valid.length !== variantIds.length) {
        throw receiptErrors.validation(
          'items',
          'Một hoặc nhiều SKU không tồn tại hoặc không phải ấn phẩm vật lý đang hoạt động.',
        )
      }
    }
  }

  async function nextReceiptCode(t: Transaction): Promise<string> {
    const year = new Date().getFullYear()
    const prefix = `YCN-${year}-`
    const [row] = await select<{ max_seq: number }>(
      `SELECT COALESCE(MAX(
         CASE
           WHEN receipt_code ~ :pattern
           THEN substring(receipt_code FROM '[0-9]+$')::int
           ELSE 0
         END
       ), 0) AS max_seq
       FROM ${S}.stock_receipts
       WHERE receipt_code LIKE :like`,
      { pattern: `^YCN-${year}-[0-9]+$`, like: `${prefix}%` },
      t,
    )
    return formatReceiptCode(year, (row?.max_seq ?? 0) + 1)
  }

  async function nextTransferIssueCode(t: Transaction): Promise<string> {
    const year = new Date().getFullYear()
    const prefix = `YCX-${year}-`
    const [row] = await select<{ max_seq: number }>(
      `SELECT COALESCE(MAX(
         CASE
           WHEN issue_code ~ :pattern
           THEN substring(issue_code FROM '[0-9]+$')::int
           ELSE 0
         END
       ), 0) AS max_seq
       FROM ${S}.stock_issues
       WHERE issue_code LIKE :like`,
      { pattern: `^YCX-${year}-[0-9]+$`, like: `${prefix}%` },
      t,
    )
    return `YCX-${year}-${String((row?.max_seq ?? 0) + 1).padStart(3, '0')}`
  }

  return {
    async list({
      keyword,
      warehouse_id,
      receipt_type,
      supplier_id,
      status,
      from,
      to,
      page,
      limit,
      allowed_warehouse_ids,
    }) {
      const where: string[] = []
      const params: Record<string, unknown> = {
        limit,
        offset: (page - 1) * limit,
      }
      if (keyword) {
        where.push(
          `(r.receipt_code ILIKE :q OR w.code ILIKE :q OR w.name ILIKE :q OR COALESCE(s.name, '') ILIKE :q OR COALESCE(si.issue_code, '') ILIKE :q OR COALESCE(sw.code, '') ILIKE :q OR COALESCE(sw.name, '') ILIKE :q)`,
        )
        params.q = `%${keyword}%`
      }
      if (warehouse_id) {
        where.push('r.warehouse_id = :warehouse_id')
        params.warehouse_id = warehouse_id
      }
      if (allowed_warehouse_ids && allowed_warehouse_ids.length > 0) {
        where.push('r.warehouse_id IN (:allowed_warehouse_ids)')
        params.allowed_warehouse_ids = allowed_warehouse_ids
      }
      if (receipt_type) {
        where.push('r.receipt_type = :receipt_type')
        params.receipt_type = receipt_type
      }
      if (supplier_id) {
        where.push('r.supplier_id = :supplier_id')
        params.supplier_id = supplier_id
      }
      if (status) {
        where.push('r.status = :status')
        params.status = status
      }
      if (from) {
        where.push(
          `(r.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= :from::date`,
        )
        params.from = from
      }
      if (to) {
        where.push(
          `(r.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <= :to::date`,
        )
        params.to = to
      }
      const clause = where.length ? `WHERE ${where.join(' AND ')}` : ''
      const [totalRow] = await select<{ total: number }>(
        `SELECT count(*)::int AS total
         FROM ${S}.stock_receipts r
         JOIN ${S}.warehouses w ON w.id = r.warehouse_id
         LEFT JOIN ${S}.suppliers s ON s.id = r.supplier_id
         LEFT JOIN ${S}.stock_issues si ON si.id = r.source_issue_id
         LEFT JOIN ${S}.warehouses sw ON sw.id = si.warehouse_id
         ${clause}`,
        params,
      )
      const total = totalRow?.total ?? 0
      const rows = await select<StockReceiptSummary>(
        `SELECT
           r.id::text AS id,
           r.receipt_code,
           r.receipt_type,
           r.warehouse_id::text AS warehouse_id,
           w.code AS warehouse_code,
           w.name AS warehouse_name,
           r.supplier_id::text AS supplier_id,
           s.code AS supplier_code,
           s.name AS supplier_name,
           r.source_issue_id::text AS source_issue_id,
           si.issue_code AS source_issue_code,
           sw.code AS source_warehouse_code,
           sw.name AS source_warehouse_name,
           r.status,
           r.note,
           r.created_by::text AS created_by,
           COALESCE(u.display_name, u.username) AS created_by_name,
           r.version,
           ${ISO('r.created_at')} AS created_at,
           ${ISO('r.updated_at')} AS updated_at
         FROM ${S}.stock_receipts r
         JOIN ${S}.warehouses w ON w.id = r.warehouse_id
         LEFT JOIN ${S}.suppliers s ON s.id = r.supplier_id
         LEFT JOIN ${S}.stock_issues si ON si.id = r.source_issue_id
         LEFT JOIN ${S}.warehouses sw ON sw.id = si.warehouse_id
         JOIN ${S}.users u ON u.id = r.created_by
         ${clause}
         ORDER BY r.created_at DESC, r.id DESC
         LIMIT :limit OFFSET :offset`,
        params,
      )
      return { rows, total }
    },

    async get(id) {
      return loadDetail(id)
    },

    async listPhysicalVariants(keyword) {
      const params: Record<string, unknown> = {}
      const where = [`v.variant_type = 'PHYSICAL'`, `v.status = 'ACTIVE'`]
      if (keyword) {
        where.push(`(v.sku ILIKE :q OR p.title ILIKE :q)`)
        params.q = `%${keyword}%`
      }
      const rows = await select<{
        variant_id: string
        sku: string
        product_title: string
        product_slug: string
        format: string
        price: string
      }>(
        `SELECT
           v.id::text AS variant_id,
           v.sku,
           p.title AS product_title,
           p.slug AS product_slug,
           v.format,
           v.price::text AS price
         FROM ${S}.product_variants v
         JOIN ${S}.products p ON p.id = v.product_id
         WHERE ${where.join(' AND ')}
         ORDER BY p.title ASC, v.sku ASC
         LIMIT 100`,
        params,
      )
      return rows.map((r) => ({ ...r, price: Number(r.price) }))
    },

    async listEligibleTransferIssues() {
      const issues = await select<
        Omit<EligibleTransferIssue, 'total_issued_qty' | 'items'>
      >(
        `SELECT
           si.id::text AS id,
           si.issue_code,
           si.warehouse_id::text AS source_warehouse_id,
           sw.code AS source_warehouse_code,
           sw.name AS source_warehouse_name,
           si.destination_warehouse_id::text AS destination_warehouse_id,
           dw.code AS destination_warehouse_code,
           dw.name AS destination_warehouse_name,
           si.status,
           si.note,
           ${ISO('si.created_at')} AS created_at,
           ${ISO_OPT('si.completed_at')} AS completed_at
         FROM ${S}.stock_issues si
         JOIN ${S}.warehouses sw ON sw.id = si.warehouse_id
         JOIN ${S}.warehouses dw ON dw.id = si.destination_warehouse_id
         WHERE si.issue_type = 'INTERNAL_TRANSFER'
           AND si.status IN ('COMPLETED', 'CLOSED')
           AND si.destination_warehouse_id IS NOT NULL
           AND NOT EXISTS (
             SELECT 1 FROM ${S}.stock_receipts r
             WHERE r.source_issue_id = si.id
               AND r.status NOT IN ('REJECTED', 'CANCELLED')
           )
         ORDER BY COALESCE(si.completed_at, si.updated_at, si.created_at) DESC, si.id DESC`,
        {},
      )
      if (issues.length === 0) return []

      const rawItems = await select<
        EligibleTransferIssueItem & { issue_id: string }
      >(
        `SELECT
           sii.issue_id::text AS issue_id,
           sii.id::text AS source_issue_item_id,
           sii.variant_id::text AS variant_id,
           v.sku,
           p.title AS product_title,
           p.slug AS product_slug,
           v.format,
           sii.requested_qty,
           COALESCE(SUM(CASE WHEN b.status = 'COMPLETED' THEN bi.actual_qty ELSE 0 END), 0)::int AS actual_issued_qty
         FROM ${S}.stock_issue_items sii
         JOIN ${S}.product_variants v ON v.id = sii.variant_id
         JOIN ${S}.products p ON p.id = v.product_id
         LEFT JOIN ${S}.issue_batch_items bi ON bi.issue_item_id = sii.id
         LEFT JOIN ${S}.stock_issue_batches b ON b.id = bi.batch_id
         WHERE sii.issue_id IN (:issueIds)
         GROUP BY sii.issue_id, sii.id, sii.variant_id, v.sku, p.title, p.slug, v.format, sii.requested_qty
         HAVING COALESCE(SUM(CASE WHEN b.status = 'COMPLETED' THEN bi.actual_qty ELSE 0 END), 0) > 0
         ORDER BY sii.id ASC`,
        { issueIds: issues.map((i) => i.id) },
      )

      const itemsByIssue = new Map<string, EligibleTransferIssueItem[]>()
      for (const row of rawItems) {
        const { issue_id, ...item } = row
        const list = itemsByIssue.get(issue_id) ?? []
        list.push(item)
        itemsByIssue.set(issue_id, list)
      }

      return issues
        .map((issue) => {
          const items = itemsByIssue.get(issue.id) ?? []
          return {
            ...issue,
            total_issued_qty: items.reduce(
              (sum, i) => sum + i.actual_issued_qty,
              0,
            ),
            items,
          }
        })
        .filter((issue) => issue.items.length > 0)
    },

    async create(input, actorId) {
      return sequelize.transaction(async (t) => {
        await validateReferences(
          t,
          input.warehouse_id,
          input.supplier_id,
          input.items.map((i) => i.variant_id),
        )

        const sourceItemMap = new Map<
          string,
          { id: string; actual_issued_qty: number }
        >()
        let effectiveSourceIssueId: string | null = input.source_issue_id

        if (input.receipt_type === 'INTERNAL_TRANSFER') {
          if (!input.source_issue_id && input.source_warehouse_id) {
            if (input.source_warehouse_id === input.warehouse_id) {
              throw receiptErrors.validation(
                'source_warehouse_id',
                'Kho xuất nguồn phải khác kho nhập.',
              )
            }
            const [srcWh] = await select<{ id: string; status: string }>(
              `SELECT id::text AS id, status FROM ${S}.warehouses WHERE id = :srcId`,
              { srcId: input.source_warehouse_id },
              t,
            )
            if (!srcWh) {
              throw receiptErrors.validation(
                'source_warehouse_id',
                'Kho xuất nguồn không tồn tại.',
              )
            }
            if (srcWh.status !== 'ACTIVE') {
              throw receiptErrors.validation(
                'source_warehouse_id',
                'Chỉ có thể chọn kho xuất nguồn đang hoạt động.',
              )
            }

            const issueCode = await nextTransferIssueCode(t)
            const issueNote = input.note
              ? `Yêu cầu điều chuyển từ kho đích. ${input.note}`
              : 'Yêu cầu điều chuyển từ kho đích.'

            const [createdIssue] = await select<{ id: string }>(
              `INSERT INTO ${S}.stock_issues
                 (issue_code, warehouse_id, destination_warehouse_id, issue_type,
                  status, note, created_by, submitted_by, submitted_at)
               VALUES (:issueCode, :sourceWarehouseId, :destWarehouseId, 'INTERNAL_TRANSFER',
                  'PENDING_APPROVAL', :note, :actorId, :actorId, NOW())
               RETURNING id::text AS id`,
              {
                issueCode,
                sourceWarehouseId: input.source_warehouse_id,
                destWarehouseId: input.warehouse_id,
                note: issueNote,
                actorId,
              },
              t,
            )
            effectiveSourceIssueId = createdIssue!.id

            for (const item of input.items) {
              const [sii] = await select<{ id: string }>(
                `INSERT INTO ${S}.stock_issue_items
                   (issue_id, variant_id, requested_qty, note)
                 VALUES (:issueId, :variantId, :requestedQty, :note)
                 RETURNING id::text AS id`,
                {
                  issueId: effectiveSourceIssueId,
                  variantId: item.variant_id,
                  requestedQty: item.requested_qty,
                  note: item.note,
                },
                t,
              )
              sourceItemMap.set(item.variant_id, {
                id: sii!.id,
                actual_issued_qty: item.requested_qty,
              })
            }

            await exec(
              `INSERT INTO ${S}.audit_logs (actor_id, entity_type, entity_id, action, old_values, new_values)
               VALUES (:actorId, 'STOCK_ISSUE', :issueId, 'CREATE_TRANSFER', NULL, CAST(:newValues AS jsonb))`,
              {
                actorId,
                issueId: effectiveSourceIssueId,
                newValues: JSON.stringify({
                  issue_code: issueCode,
                  source_warehouse_id: input.source_warehouse_id,
                  destination_warehouse_id: input.warehouse_id,
                  status: 'PENDING_APPROVAL',
                }),
              },
              t,
            )
          } else {
            if (!input.source_issue_id) {
              throw receiptErrors.validation(
                'source_issue_id',
                'Vui lòng chọn kho xuất nguồn hoặc yêu cầu xuất chuyển kho nguồn.',
              )
            }
            const [sourceIssue] = await select<{
              id: string
              issue_code: string
              issue_type: string
              status: string
              destination_warehouse_id: string | null
            }>(
              `SELECT id::text AS id, issue_code, issue_type, status,
                      destination_warehouse_id::text AS destination_warehouse_id
               FROM ${S}.stock_issues
               WHERE id = :sourceIssueId
               FOR UPDATE`,
              { sourceIssueId: input.source_issue_id },
              t,
            )
            if (!sourceIssue) {
              throw receiptErrors.validation(
                'source_issue_id',
                'Yêu cầu xuất chuyển kho nguồn không tồn tại.',
              )
            }
            if (sourceIssue.issue_type !== 'INTERNAL_TRANSFER') {
              throw receiptErrors.validation(
                'source_issue_id',
                'Chỉ có thể liên kết với yêu cầu xuất loại Chuyển kho nội bộ.',
              )
            }
            if (!['COMPLETED', 'CLOSED'].includes(sourceIssue.status)) {
              throw receiptErrors.validation(
                'source_issue_id',
                'Chỉ có thể tạo phiếu nhập từ yêu cầu xuất chuyển kho đã hoàn tất hoặc đã đóng phần còn lại.',
              )
            }
            if (sourceIssue.destination_warehouse_id !== input.warehouse_id) {
              throw receiptErrors.validation(
                'warehouse_id',
                'Kho nhập phải trùng khớp với kho đích của yêu cầu xuất chuyển kho.',
              )
            }

            const [existingLinked] = await select<{ receipt_code: string }>(
              `SELECT receipt_code
               FROM ${S}.stock_receipts
               WHERE source_issue_id = :sourceIssueId
                 AND status NOT IN ('REJECTED', 'CANCELLED')
               LIMIT 1`,
              { sourceIssueId: input.source_issue_id },
              t,
            )
            if (existingLinked) {
              throw receiptErrors.invalidState(
                `Yêu cầu xuất ${sourceIssue.issue_code} đã có yêu cầu nhập kho liên kết (${existingLinked.receipt_code}).`,
              )
            }

            const shippedRows = await select<{
              id: string
              variant_id: string
              actual_issued_qty: number
            }>(
              `SELECT
                 sii.id::text AS id,
                 sii.variant_id::text AS variant_id,
                 COALESCE(SUM(CASE WHEN b.status = 'COMPLETED' THEN bi.actual_qty ELSE 0 END), 0)::int AS actual_issued_qty
               FROM ${S}.stock_issue_items sii
               LEFT JOIN ${S}.issue_batch_items bi ON bi.issue_item_id = sii.id
               LEFT JOIN ${S}.stock_issue_batches b ON b.id = bi.batch_id
               WHERE sii.issue_id = :sourceIssueId
               GROUP BY sii.id, sii.variant_id`,
              { sourceIssueId: input.source_issue_id },
              t,
            )
            for (const row of shippedRows) {
              if (row.actual_issued_qty > 0) {
                sourceItemMap.set(row.variant_id, {
                  id: row.id,
                  actual_issued_qty: row.actual_issued_qty,
                })
              }
            }
            if (sourceItemMap.size === 0) {
              throw receiptErrors.validation(
                'source_issue_id',
                'Yêu cầu xuất chuyển kho nguồn chưa có số lượng thực xuất hợp lệ.',
              )
            }

            for (const item of input.items) {
              const shipped = sourceItemMap.get(item.variant_id)
              if (!shipped) {
                throw receiptErrors.validation(
                  'items',
                  'Danh sách SKU phải khớp với các ấn phẩm đã thực xuất từ yêu cầu chuyển kho nguồn.',
                )
              }
              if (item.requested_qty > shipped.actual_issued_qty) {
                throw receiptErrors.validation(
                  'items',
                  'Số lượng yêu cầu nhập không được vượt quá số lượng thực xuất từ kho nguồn.',
                )
              }
            }
          }
        }

        const receiptCode = await nextReceiptCode(t)
        const [inserted] = await select<{ id: string }>(
          `INSERT INTO ${S}.stock_receipts
             (receipt_code, supplier_id, source_issue_id, warehouse_id, receipt_type, status, note, created_by)
           VALUES (:receiptCode, :supplierId, :sourceIssueId, :warehouseId, :receiptType, 'DRAFT', :note, :actorId)
           RETURNING id::text AS id`,
          {
            receiptCode,
            supplierId:
              input.receipt_type === 'SUPPLIER' ? input.supplier_id : null,
            sourceIssueId:
              input.receipt_type === 'INTERNAL_TRANSFER'
                ? effectiveSourceIssueId
                : null,
            warehouseId: input.warehouse_id,
            receiptType: input.receipt_type,
            note: input.note,
            actorId,
          },
          t,
        )
        const receiptId = inserted!.id
        for (const item of input.items) {
          const sourceIssueItemId =
            input.receipt_type === 'INTERNAL_TRANSFER'
              ? (sourceItemMap.get(item.variant_id)?.id ?? null)
              : null
          await exec(
            `INSERT INTO ${S}.stock_receipt_items
               (receipt_id, variant_id, source_issue_item_id, requested_qty, unit_cost, note)
             VALUES (:receiptId, :variantId, :sourceIssueItemId, :requestedQty, :unitCost, :note)`,
            {
              receiptId,
              variantId: item.variant_id,
              sourceIssueItemId,
              requestedQty: item.requested_qty,
              unitCost:
                input.receipt_type === 'INTERNAL_TRANSFER'
                  ? null
                  : item.unit_cost,
              note: item.note,
            },
            t,
          )
        }
        await audit(t, actorId, receiptId, 'CREATE', null, {
          receipt_code: receiptCode,
          ...input,
        })
        return (await loadDetail(receiptId, t))!
      })
    },

    async update(id, input, actorId) {
      return sequelize.transaction(async (t) => {
        const current = await lockReceipt(t, id, input.version)
        assertCanEdit(current.status)

        const nextWarehouse = input.warehouse_id ?? current.warehouse_id
        const nextSupplier =
          input.supplier_id !== undefined
            ? input.supplier_id
            : current.supplier_id

        await validateReferences(
          t,
          nextWarehouse,
          nextSupplier,
          input.items?.map((i) => i.variant_id),
        )

        const sets = ['version = version + 1', 'updated_at = NOW()']
        const params: Record<string, unknown> = { id }
        if (input.warehouse_id !== undefined) {
          sets.push('warehouse_id = :warehouse_id')
          params.warehouse_id = input.warehouse_id
        }
        if (input.supplier_id !== undefined) {
          sets.push('supplier_id = :supplier_id')
          params.supplier_id = input.supplier_id
        }
        if (input.note !== undefined) {
          sets.push('note = :note')
          params.note = input.note
        }
        await exec(
          `UPDATE ${S}.stock_receipts SET ${sets.join(', ')} WHERE id = :id`,
          params,
          t,
        )

        if (input.items) {
          await exec(
            `DELETE FROM ${S}.stock_receipt_items WHERE receipt_id = :id`,
            { id },
            t,
          )
          for (const item of input.items) {
            await exec(
              `INSERT INTO ${S}.stock_receipt_items
                 (receipt_id, variant_id, requested_qty, unit_cost, note)
               VALUES (:id, :variantId, :requestedQty, :unitCost, :note)`,
              {
                id,
                variantId: item.variant_id,
                requestedQty: item.requested_qty,
                unitCost: item.unit_cost,
                note: item.note,
              },
              t,
            )
          }
        }
        await audit(t, actorId, id, 'UPDATE', { status: current.status }, input)
        return (await loadDetail(id, t))!
      })
    },

    async submit(id, version, actorId) {
      return sequelize.transaction(async (t) => {
        const current = await lockReceipt(t, id, version)
        const [countRow] = await select<{ count: number }>(
          `SELECT count(*)::int AS count FROM ${S}.stock_receipt_items WHERE receipt_id = :id`,
          { id },
          t,
        )
        assertCanSubmit(current.status, countRow?.count ?? 0)
        await exec(
          `UPDATE ${S}.stock_receipts
           SET status = 'PENDING_APPROVAL',
               submitted_by = :actorId,
               submitted_at = NOW(),
               version = version + 1,
               updated_at = NOW()
           WHERE id = :id`,
          { id, actorId },
          t,
        )
        await audit(
          t,
          actorId,
          id,
          'SUBMIT',
          { status: current.status },
          { status: 'PENDING_APPROVAL' },
        )
        return (await loadDetail(id, t))!
      })
    },

    async review(id, input, actorId) {
      return sequelize.transaction(async (t) => {
        const current = await lockReceipt(t, id, input.version)
        const inTransitQty = await getInTransitQty(
          t,
          id,
          current.source_issue_id,
        )
        assertCanReview(
          current.status,
          current.created_by,
          current.submitted_by,
          actorId,
          input.decision,
          input.note,
          inTransitQty,
        )
        const nextStatus: ReceiptStatus =
          input.decision === 'APPROVED' ? 'APPROVED' : 'REJECTED'
        await exec(
          `UPDATE ${S}.stock_receipts
           SET status = :nextStatus,
               reviewed_by = :actorId,
               reviewed_at = NOW(),
               review_decision = :decision,
               review_note = :note,
               version = version + 1,
               updated_at = NOW()
           WHERE id = :id`,
          {
            id,
            nextStatus,
            actorId,
            decision: input.decision,
            note: input.note,
          },
          t,
        )
        if (input.decision === 'APPROVED') {
          await exec(
            `UPDATE ${S}.stock_receipt_items
             SET approved_qty = requested_qty, updated_at = NOW()
             WHERE receipt_id = :id`,
            { id },
            t,
          )
        } else {
          await exec(
            `UPDATE ${S}.stock_receipt_batches
             SET status = 'CANCELLED',
                 cancelled_by = :actorId,
                 cancelled_at = NOW(),
                 cancellation_reason = 'Phiếu nhập kho bị từ chối.',
                 version = version + 1,
                 updated_at = NOW()
             WHERE receipt_id = :id AND status = 'DRAFT'`,
            { id, actorId },
            t,
          )
          await cancelLinkedIssueIfUnused(
            t,
            current.source_issue_id,
            actorId,
            `Phiếu nhập chuyển kho liên kết (${current.receipt_code}) đã bị từ chối.`,
          )
        }
        await audit(
          t,
          actorId,
          id,
          input.decision === 'APPROVED' ? 'APPROVE' : 'REJECT',
          { status: current.status },
          { status: nextStatus, note: input.note },
        )
        return (await loadDetail(id, t))!
      })
    },

    async cancel(id, input, actorId) {
      return sequelize.transaction(async (t) => {
        const current = await lockReceipt(t, id, input.version)
        const [countRow] = await select<{ count: number }>(
          `SELECT count(*)::int AS count FROM ${S}.stock_receipt_batches WHERE receipt_id = :id`,
          { id },
          t,
        )
        const inTransitQty = await getInTransitQty(
          t,
          id,
          current.source_issue_id,
        )
        assertCanCancel(current.status, countRow?.count ?? 0, inTransitQty)
        await exec(
          `UPDATE ${S}.stock_receipts
           SET status = 'CANCELLED',
               cancelled_by = :actorId,
               cancelled_at = NOW(),
               cancellation_reason = :reason,
               version = version + 1,
               updated_at = NOW()
           WHERE id = :id`,
          { id, actorId, reason: input.reason },
          t,
        )
        await cancelLinkedIssueIfUnused(
          t,
          current.source_issue_id,
          actorId,
          `Phiếu nhập chuyển kho liên kết (${current.receipt_code}) đã bị hủy.`,
        )
        await audit(
          t,
          actorId,
          id,
          'CANCEL',
          { status: current.status },
          { status: 'CANCELLED', reason: input.reason },
        )
        return (await loadDetail(id, t))!
      })
    },

    async closeRemaining(id, input, actorId) {
      return sequelize.transaction(async (t) => {
        const current = await lockReceipt(t, id, input.version)
        const detail = (await loadDetail(id, t))!
        const openBatches = detail.batches.filter((b) =>
          ['DRAFT', 'PENDING_REVIEW', 'APPROVED'].includes(b.status),
        )
        assertCanCloseRemaining(
          current.status,
          openBatches.length,
          detail.summary.total_remaining,
          detail.summary.in_transit ?? 0,
        )
        for (const item of detail.items) {
          if (item.remaining_qty > 0) {
            await exec(
              `UPDATE ${S}.stock_receipt_items
               SET closed_qty = :closedQty, updated_at = NOW()
               WHERE id = :itemId`,
              { itemId: item.id, closedQty: item.remaining_qty },
              t,
            )
          }
        }
        await exec(
          `UPDATE ${S}.stock_receipts
           SET status = 'CLOSED',
               closed_by = :actorId,
               closed_at = NOW(),
               closure_reason = :reason,
               version = version + 1,
               updated_at = NOW()
           WHERE id = :id`,
          { id, actorId, reason: input.reason },
          t,
        )
        await closeLinkedIssueRemaining(
          t,
          current.source_issue_id,
          actorId,
          `Phiếu nhập chuyển kho liên kết (${current.receipt_code}) đã đóng phần còn lại.`,
        )
        await audit(
          t,
          actorId,
          id,
          'CLOSE',
          { status: current.status },
          { status: 'CLOSED', reason: input.reason },
        )
        return (await loadDetail(id, t))!
      })
    },

    async stopTransfer(id, input, actorId) {
      return sequelize.transaction(async (t) => {
        const current = await lockReceipt(t, id, input.version)
        if (!current.source_issue_id) {
          throw receiptErrors.invalidState(
            'Chỉ áp dụng ngừng nhận thêm cho phiếu nhập chuyển kho nội bộ.',
          )
        }
        if (current.status !== 'APPROVED' && current.status !== 'PARTIAL') {
          throw receiptErrors.invalidState(
            'Chỉ có thể ngừng nhận thêm khi phiếu nhập ở trạng thái Đã duyệt hoặc Nhập một phần.',
          )
        }

        const [sourceIssue] = await select<{
          id: string
          issue_code: string
          status: string
        }>(
          `SELECT id::text AS id, issue_code, status
           FROM ${S}.stock_issues
           WHERE id = :sourceIssueId
           FOR UPDATE`,
          { sourceIssueId: current.source_issue_id },
          t,
        )
        if (
          !sourceIssue ||
          (sourceIssue.status !== 'APPROVED' &&
            sourceIssue.status !== 'PARTIAL')
        ) {
          throw receiptErrors.invalidState(
            'Phiếu xuất chuyển kho nguồn đã đóng hoặc không còn ở trạng thái cho phép ngừng xuất thêm.',
          )
        }

        const [openIssueBatch] = await select<{ count: number }>(
          `SELECT COUNT(*)::int AS count
           FROM ${S}.stock_issue_batches
           WHERE issue_id = :sourceIssueId
             AND status IN ('DRAFT', 'PENDING_REVIEW', 'APPROVED')`,
          { sourceIssueId: sourceIssue.id },
          t,
        )
        if ((openIssueBatch?.count ?? 0) > 0) {
          throw receiptErrors.invalidState(
            'Kho nguồn đang có lô xuất chưa hoàn tất. Vui lòng chờ xử lý hoặc hủy lô nháp tại kho nguồn trước.',
          )
        }

        const issueItems = await select<{
          id: string
          approved_qty: number
          closed_qty: number
          issued_qty: number
        }>(
          `SELECT
             sii.id::text AS id,
             COALESCE(sii.approved_qty, 0)::int AS approved_qty,
             sii.closed_qty::int AS closed_qty,
             COALESCE((
               SELECT SUM(bi.actual_qty)::int
               FROM ${S}.issue_batch_items bi
               JOIN ${S}.stock_issue_batches b ON b.id = bi.batch_id
               WHERE bi.issue_item_id = sii.id AND b.status = 'COMPLETED'
             ), 0)::int AS issued_qty
           FROM ${S}.stock_issue_items sii
           WHERE sii.issue_id = :sourceIssueId`,
          { sourceIssueId: sourceIssue.id },
          t,
        )

        const unissuedBySourceItem = new Map<string, number>()
        let totalUnissued = 0
        let totalIssued = 0
        for (const row of issueItems) {
          const unissued = Math.max(
            0,
            row.approved_qty - row.closed_qty - row.issued_qty,
          )
          unissuedBySourceItem.set(row.id, unissued)
          totalUnissued += unissued
          totalIssued += row.issued_qty
        }
        if (totalUnissued <= 0) {
          throw receiptErrors.invalidState(
            'Kho nguồn đã xuất đủ hạn mức được duyệt, không còn số lượng chưa xuất để ngừng nhận.',
          )
        }

        const issueReason = `Kho đích ngừng nhận thêm (${current.receipt_code}): ${input.reason}`
        for (const row of issueItems) {
          const unissued = unissuedBySourceItem.get(row.id) ?? 0
          if (unissued > 0) {
            await exec(
              `UPDATE ${S}.stock_issue_items
               SET closed_qty = closed_qty + :unissued, updated_at = NOW()
               WHERE id = :itemId`,
              { itemId: row.id, unissued },
              t,
            )
          }
        }

        const nextIssueStatus = totalIssued > 0 ? 'CLOSED' : 'CANCELLED'
        if (nextIssueStatus === 'CLOSED') {
          await exec(
            `UPDATE ${S}.stock_issues
             SET status = 'CLOSED',
                 closed_by = :actorId,
                 closed_at = NOW(),
                 closure_reason = :reason,
                 version = version + 1,
                 updated_at = NOW()
             WHERE id = :issueId`,
            { issueId: sourceIssue.id, actorId, reason: issueReason },
            t,
          )
        } else {
          await exec(
            `UPDATE ${S}.stock_issues
             SET status = 'CANCELLED',
                 cancelled_by = :actorId,
                 cancelled_at = NOW(),
                 cancellation_reason = :reason,
                 version = version + 1,
                 updated_at = NOW()
             WHERE id = :issueId`,
            { issueId: sourceIssue.id, actorId, reason: issueReason },
            t,
          )
        }

        await exec(
          `INSERT INTO ${S}.audit_logs (actor_id, entity_type, entity_id, action, old_values, new_values)
           VALUES (:actorId, 'STOCK_ISSUE', :issueId, 'AUTO_STOP_TRANSFER', CAST(:oldVal AS jsonb), CAST(:newVal AS jsonb))`,
          {
            actorId,
            issueId: sourceIssue.id,
            oldVal: JSON.stringify({ status: sourceIssue.status }),
            newVal: JSON.stringify({
              status: nextIssueStatus,
              closed_unissued: totalUnissued,
              reason: issueReason,
            }),
          },
          t,
        )

        const receiptItems = await select<{
          id: string
          source_issue_item_id: string | null
          approved_qty: number
          closed_qty: number
          received_qty: number
          in_progress_qty: number
        }>(
          `SELECT
             i.id::text AS id,
             i.source_issue_item_id::text AS source_issue_item_id,
             COALESCE(i.approved_qty, 0)::int AS approved_qty,
             i.closed_qty::int AS closed_qty,
             COALESCE((
               SELECT SUM(bi.actual_qty)::int
               FROM ${S}.receipt_batch_items bi
               JOIN ${S}.stock_receipt_batches b ON b.id = bi.batch_id
               WHERE bi.receipt_item_id = i.id AND b.status = 'COMPLETED'
             ), 0)::int AS received_qty,
             COALESCE((
               SELECT SUM(bi.planned_qty)::int
               FROM ${S}.receipt_batch_items bi
               JOIN ${S}.stock_receipt_batches b ON b.id = bi.batch_id
               WHERE bi.receipt_item_id = i.id
                 AND b.status IN ('DRAFT', 'PENDING_REVIEW', 'APPROVED')
             ), 0)::int AS in_progress_qty
           FROM ${S}.stock_receipt_items i
           WHERE i.receipt_id = :id`,
          { id },
          t,
        )

        let remainingAfter = 0
        let openReceiptBatchQty = 0
        for (const ri of receiptItems) {
          const unissued = ri.source_issue_item_id
            ? (unissuedBySourceItem.get(ri.source_issue_item_id) ?? 0)
            : 0
          const maxClosable = Math.max(
            0,
            ri.approved_qty - ri.received_qty - ri.in_progress_qty - ri.closed_qty,
          )
          const addClose = Math.min(unissued, maxClosable)
          const nextClosed = ri.closed_qty + addClose
          if (addClose > 0) {
            await exec(
              `UPDATE ${S}.stock_receipt_items
               SET closed_qty = :nextClosed, updated_at = NOW()
               WHERE id = :itemId`,
              { itemId: ri.id, nextClosed },
              t,
            )
          }
          remainingAfter += Math.max(
            0,
            ri.approved_qty - ri.received_qty - nextClosed,
          )
          openReceiptBatchQty += ri.in_progress_qty
        }

        const nextReceiptStatus: ReceiptStatus =
          remainingAfter === 0 && openReceiptBatchQty === 0
            ? 'CLOSED'
            : current.status
        await exec(
          `UPDATE ${S}.stock_receipts
           SET status = :nextStatus,
               closed_by = CASE WHEN :isClosed THEN CAST(:actorId AS bigint) ELSE closed_by END,
               closed_at = CASE WHEN :isClosed THEN NOW() ELSE closed_at END,
               closure_reason = :reason,
               version = version + 1,
               updated_at = NOW()
           WHERE id = :id`,
          {
            id,
            nextStatus: nextReceiptStatus,
            isClosed: nextReceiptStatus === 'CLOSED',
            actorId,
            reason: input.reason,
          },
          t,
        )

        await audit(
          t,
          actorId,
          id,
          'STOP_TRANSFER',
          { status: current.status },
          {
            status: nextReceiptStatus,
            closed_unissued: totalUnissued,
            source_issue_code: sourceIssue.issue_code,
            reason: input.reason,
          },
        )
        return (await loadDetail(id, t))!
      })
    },

    async createBatch(id, input, actorId) {
      return sequelize.transaction(async (t) => {
        const current = await lockReceipt(t, id)
        assertCanCreateBatch(current.status)

        const detail = (await loadDetail(id, t))!
        const itemsById = new Map(detail.items.map((i) => [i.id, i]))
        const seen = new Set<string>()
        for (const line of input.items) {
          if (seen.has(line.receipt_item_id)) {
            throw receiptErrors.validation(
              'items',
              'Mỗi dòng SKU chỉ được chọn một lần trong lô nhập.',
            )
          }
          seen.add(line.receipt_item_id)
          const target = itemsById.get(line.receipt_item_id)
          if (!target) {
            throw receiptErrors.validation(
              'items',
              'Dòng SKU không thuộc yêu cầu nhập kho này.',
            )
          }
          const available = target.remaining_qty - target.in_progress_qty
          if (line.planned_qty > available) {
            throw receiptErrors.validation(
              'items',
              `Số lượng kế hoạch của ${target.sku} (${line.planned_qty}) vượt quá phần còn lại khả dụng (${available}).`,
            )
          }
        }

        const [maxRow] = await select<{ max_no: number }>(
          `SELECT COALESCE(MAX(batch_no), 0)::int AS max_no
           FROM ${S}.stock_receipt_batches
           WHERE receipt_id = :id`,
          { id },
          t,
        )
        const batchNo = (maxRow?.max_no ?? 0) + 1
        const batchCode = formatBatchCode(current.receipt_code, batchNo)

        const [batch] = await select<{ id: string }>(
          `INSERT INTO ${S}.stock_receipt_batches
             (receipt_id, batch_code, batch_no, status, note, created_by)
           VALUES (:id, :batchCode, :batchNo, 'DRAFT', :note, :actorId)
           RETURNING id::text AS id`,
          { id, batchCode, batchNo, note: input.note, actorId },
          t,
        )
        const batchId = batch!.id
        for (const line of input.items) {
          await exec(
            `INSERT INTO ${S}.receipt_batch_items
               (receipt_id, batch_id, receipt_item_id, planned_qty, note)
             VALUES (:id, :batchId, :receiptItemId, :plannedQty, :note)`,
            {
              id,
              batchId,
              receiptItemId: line.receipt_item_id,
              plannedQty: line.planned_qty,
              note: line.note,
            },
            t,
          )
        }
        await audit(t, actorId, id, 'CREATE_BATCH', null, {
          batch_id: batchId,
          batch_code: batchCode,
          items: input.items,
        })
        return (await loadDetail(id, t))!
      })
    },

    async completeBatch(id, batchId, input, actorId) {
      return sequelize.transaction(async (t) => {
        const receipt = await lockReceipt(t, id)
        assertCanCreateBatch(receipt.status)

        const [batch] = await select<{
          id: string
          batch_code: string
          status: StockReceiptBatch['status']
          version: number
        }>(
          `SELECT id::text AS id, batch_code, status, version
           FROM ${S}.stock_receipt_batches
           WHERE id = :batchId AND receipt_id = :id
           FOR UPDATE`,
          { batchId, id },
          t,
        )
        if (!batch) throw receiptErrors.batchNotFound()
        if (batch.version !== input.version) throw receiptErrors.stale()
        if (batch.status !== 'DRAFT' && batch.status !== 'APPROVED') {
          throw receiptErrors.invalidState(
            'Chỉ có thể hoàn tất lô nhập ở trạng thái Bản nháp hoặc Đã duyệt.',
          )
        }

        const batchItems = await select<{
          id: string
          receipt_item_id: string
          source_issue_item_id: string | null
          variant_id: string
          sku: string
          planned_qty: number
        }>(
          `SELECT bi.id::text AS id, bi.receipt_item_id::text AS receipt_item_id,
                  i.source_issue_item_id::text AS source_issue_item_id,
                  i.variant_id::text AS variant_id, v.sku, bi.planned_qty
           FROM ${S}.receipt_batch_items bi
           JOIN ${S}.stock_receipt_items i ON i.id = bi.receipt_item_id
           JOIN ${S}.product_variants v ON v.id = i.variant_id
           WHERE bi.batch_id = :batchId
           FOR UPDATE OF bi`,
          { batchId },
          t,
        )
        const byId = new Map(batchItems.map((x) => [x.id, x]))
        if (input.items.length !== batchItems.length) {
          throw receiptErrors.validation(
            'items',
            'Cần nhập số lượng thực nhận cho tất cả dòng SKU trong lô.',
          )
        }

        if (receipt.source_issue_id) {
          const [sourceIssueInfo] = await select<{
            issue_code: string
            warehouse_code: string
          }>(
            `SELECT si.issue_code, w.code AS warehouse_code
             FROM ${S}.stock_issues si
             JOIN ${S}.warehouses w ON w.id = si.warehouse_id
             WHERE si.id = :sourceIssueId`,
            { sourceIssueId: receipt.source_issue_id },
            t,
          )

          const issuedRows = await select<{
            source_issue_item_id: string
            total_issued: number
          }>(
            `SELECT sii.id::text AS source_issue_item_id,
                    COALESCE(SUM(CASE WHEN b.status = 'COMPLETED' THEN bi.actual_qty ELSE 0 END), 0)::int AS total_issued
             FROM ${S}.stock_issue_items sii
             LEFT JOIN ${S}.issue_batch_items bi ON bi.issue_item_id = sii.id
             LEFT JOIN ${S}.stock_issue_batches b ON b.id = bi.batch_id
             WHERE sii.issue_id = :sourceIssueId
             GROUP BY sii.id`,
            { sourceIssueId: receipt.source_issue_id },
            t,
          )
          const issuedBySourceItem = new Map(
            issuedRows.map((r) => [r.source_issue_item_id, r.total_issued]),
          )

          const receivedRows = await select<{
            receipt_item_id: string
            already_received: number
          }>(
            `SELECT rbi.receipt_item_id::text AS receipt_item_id,
                    COALESCE(SUM(CASE WHEN rb.status = 'COMPLETED' THEN rbi.actual_qty ELSE 0 END), 0)::int AS already_received
             FROM ${S}.receipt_batch_items rbi
             JOIN ${S}.stock_receipt_batches rb ON rb.id = rbi.batch_id
             WHERE rbi.receipt_id = :id
             GROUP BY rbi.receipt_item_id`,
            { id },
            t,
          )
          const receivedByItem = new Map(
            receivedRows.map((r) => [r.receipt_item_id, r.already_received]),
          )

          for (const line of input.items) {
            if (line.actual_qty <= 0) continue
            const target = byId.get(line.batch_item_id)
            if (!target || !target.source_issue_item_id) continue
            const totalIssued =
              issuedBySourceItem.get(target.source_issue_item_id) ?? 0
            const alreadyReceived =
              receivedByItem.get(target.receipt_item_id) ?? 0
            if (alreadyReceived + line.actual_qty > totalIssued) {
              throw receiptErrors.invalidState(
                `Kho nguồn (${sourceIssueInfo?.warehouse_code ?? '—'}) mới thực xuất ${totalIssued} cuốn cho ${target.sku} tại phiếu ${sourceIssueInfo?.issue_code ?? ''}. Vui lòng hoàn tất lô xuất ở kho nguồn trước khi cộng tồn kho đích.`,
              )
            }
          }
        }

        for (const line of input.items) {
          const target = byId.get(line.batch_item_id)
          if (!target) {
            throw receiptErrors.validation(
              'items',
              'Dòng SKU không thuộc lô nhập này.',
            )
          }
          if (
            batch.status !== 'APPROVED' &&
            line.actual_qty > target.planned_qty
          ) {
            throw receiptErrors.validation(
              'items',
              `Số lượng thực nhận của ${target.sku} (${line.actual_qty}) vượt kế hoạch (${target.planned_qty}). Vui lòng gửi xử lý chênh lệch để quản lý duyệt tăng hạn mức trước khi hoàn tất.`,
            )
          }

          await exec(
            `UPDATE ${S}.receipt_batch_items
             SET actual_qty = :actualQty,
                 counted_by = :actorId,
                 counted_at = NOW(),
                 note = COALESCE(:note, note),
                 updated_at = NOW()
             WHERE id = :batchItemId`,
            {
              batchItemId: target.id,
              actualQty: line.actual_qty,
              actorId,
              note: line.note,
            },
            t,
          )

          if (line.actual_qty > 0) {
            const [inv] = await select<{
              id: string
              quantity_on_hand: number
              stock_version: string
            }>(
              `SELECT id::text AS id, quantity_on_hand, stock_version::text AS stock_version
               FROM ${S}.inventory
               WHERE warehouse_id = :warehouseId AND variant_id = :variantId
               FOR UPDATE`,
              {
                warehouseId: receipt.warehouse_id,
                variantId: target.variant_id,
              },
              t,
            )

            let before = 0
            let after = line.actual_qty
            let nextVer = '1'

            if (inv) {
              before = inv.quantity_on_hand
              const [updated] = await select<{ after: number; ver: string }>(
                `UPDATE ${S}.inventory
                 SET quantity_on_hand = quantity_on_hand + :delta,
                     stock_version = GREATEST(
                       stock_version,
                       COALESCE(
                         (SELECT MAX(m.stock_version)
                          FROM ${S}.stock_movements m
                          WHERE m.warehouse_id = inventory.warehouse_id
                            AND m.variant_id = inventory.variant_id),
                         0
                       )
                     ) + 1,
                     updated_at = NOW()
                 WHERE id = :invId
                 RETURNING quantity_on_hand AS after, stock_version::text AS ver`,
                { invId: inv.id, delta: line.actual_qty },
                t,
              )
              after = updated!.after
              nextVer = updated!.ver
            } else {
              await exec(
                `INSERT INTO ${S}.inventory
                   (warehouse_id, variant_id, quantity_on_hand, reorder_point, stock_version)
                 VALUES (:warehouseId, :variantId, :qty, 0, 1)`,
                {
                  warehouseId: receipt.warehouse_id,
                  variantId: target.variant_id,
                  qty: line.actual_qty,
                },
                t,
              )
            }

            await exec(
              `INSERT INTO ${S}.stock_movements
                 (warehouse_id, variant_id, movement_type, quantity_change,
                  quantity_before, quantity_after, receipt_batch_item_id,
                  stock_version, note, created_by)
               VALUES (:warehouseId, :variantId, 'RECEIPT', :delta,
                  :before, :after, :batchItemId,
                  :ver, :note, :actorId)`,
              {
                warehouseId: receipt.warehouse_id,
                variantId: target.variant_id,
                delta: line.actual_qty,
                before,
                after,
                batchItemId: target.id,
                ver: nextVer,
                note: `Nhập kho từ lô ${batch.batch_code} (${receipt.receipt_code})`,
                actorId,
              },
              t,
            )
          }
        }

        await exec(
          `UPDATE ${S}.stock_receipt_batches
           SET status = 'COMPLETED',
               note = COALESCE(:note, note),
               received_by = :actorId,
               received_at = NOW(),
               completed_by = :actorId,
               completed_at = NOW(),
               version = version + 1,
               updated_at = NOW()
           WHERE id = :batchId`,
          { batchId, note: input.note, actorId },
          t,
        )

        const updatedDetail = (await loadDetail(id, t))!
        const allDone =
          updatedDetail.summary.total_approved > 0 &&
          updatedDetail.summary.total_remaining === 0
        const nextStatus: ReceiptStatus = allDone ? 'COMPLETED' : 'PARTIAL'

        await exec(
          `UPDATE ${S}.stock_receipts
           SET status = :nextStatus,
               completed_at = CASE WHEN :nextStatus = 'COMPLETED' THEN NOW() ELSE completed_at END,
               version = version + 1,
               updated_at = NOW()
           WHERE id = :id`,
          { id, nextStatus },
          t,
        )

        await audit(
          t,
          actorId,
          id,
          'COMPLETE_BATCH',
          { status: receipt.status, batch_code: batch.batch_code },
          { status: nextStatus, batch_code: batch.batch_code },
        )

        return (await loadDetail(id, t))!
      })
    },

    async getBatch(id, batchId) {
      return loadBatchDetail(id, batchId)
    },

    async saveBatchCounts(id, batchId, input, actorId) {
      return sequelize.transaction(async (t) => {
        const receipt = await lockReceipt(t, id)
        assertCanCreateBatch(receipt.status)
        const [batch] = await select<{
          id: string
          status: StockReceiptBatch['status']
          version: number
        }>(
          `SELECT id::text AS id, status, version
           FROM ${S}.stock_receipt_batches
           WHERE id = :batchId AND receipt_id = :id
           FOR UPDATE`,
          { batchId, id },
          t,
        )
        if (!batch) throw receiptErrors.batchNotFound()
        if (batch.version !== input.version) throw receiptErrors.stale()
        if (batch.status !== 'DRAFT' && batch.status !== 'REJECTED') {
          throw receiptErrors.invalidState(
            'Chỉ có thể ghi nhận số lượng thực nhận khi lô nhập ở trạng thái Bản nháp hoặc Bị từ chối.',
          )
        }

        const existing = await select<{ id: string }>(
          `SELECT id::text AS id FROM ${S}.receipt_batch_items WHERE batch_id = :batchId FOR UPDATE`,
          { batchId },
          t,
        )
        const validIds = new Set(existing.map((r) => r.id))

        for (const line of input.items) {
          if (!validIds.has(line.batch_item_id)) {
            throw receiptErrors.validation(
              'items',
              'Dòng SKU không thuộc lô nhập này.',
            )
          }
          await exec(
            `UPDATE ${S}.receipt_batch_items
             SET actual_qty = :actualQty,
                 counted_by = CASE WHEN :actualQty IS NULL THEN NULL ELSE CAST(:actorId AS bigint) END,
                 counted_at = CASE WHEN :actualQty IS NULL THEN NULL ELSE NOW() END,
                 note = :note,
                 updated_at = NOW()
             WHERE id = :batchItemId`,
            {
              batchItemId: line.batch_item_id,
              actualQty: line.actual_qty,
              actorId,
              note: line.note,
            },
            t,
          )
        }

        const hasAnyCount = input.items.some((i) => i.actual_qty !== null)
        await exec(
          `UPDATE ${S}.stock_receipt_batches
           SET status = CASE WHEN status = 'REJECTED' THEN 'DRAFT' ELSE status END,
               received_by = CASE WHEN :hasAnyCount THEN CAST(:actorId AS bigint) ELSE received_by END,
               received_at = CASE WHEN :hasAnyCount THEN NOW() ELSE received_at END,
               version = version + 1,
               updated_at = NOW()
           WHERE id = :batchId`,
          { batchId, hasAnyCount, actorId },
          t,
        )

        await audit(t, actorId, id, 'SAVE_BATCH_COUNTS', null, {
          batch_id: batchId,
          items: input.items,
        })
        return (await loadBatchDetail(id, batchId, t))!
      })
    },

    async submitDiscrepancy(id, batchId, input, actorId) {
      return sequelize.transaction(async (t) => {
        await lockReceipt(t, id)
        const [batch] = await select<{
          id: string
          status: StockReceiptBatch['status']
          version: number
        }>(
          `SELECT id::text AS id, status, version
           FROM ${S}.stock_receipt_batches
           WHERE id = :batchId AND receipt_id = :id
           FOR UPDATE`,
          { batchId, id },
          t,
        )
        if (!batch) throw receiptErrors.batchNotFound()
        if (batch.version !== input.version) throw receiptErrors.stale()
        if (batch.status !== 'DRAFT') {
          throw receiptErrors.invalidState(
            'Chỉ có thể gửi xử lý chênh lệch khi lô nhập ở trạng thái Bản nháp.',
          )
        }

        const items = await select<{
          id: string
          planned_qty: number
          actual_qty: number | null
        }>(
          `SELECT id::text AS id, planned_qty, actual_qty
           FROM ${S}.receipt_batch_items
           WHERE batch_id = :batchId`,
          { batchId },
          t,
        )
        if (items.some((i) => i.actual_qty === null)) {
          throw receiptErrors.validation(
            'items',
            'Vui lòng ghi nhận đầy đủ số lượng thực nhận cho mọi dòng trước khi gửi xử lý chênh lệch.',
          )
        }
        const diffItems = items.filter((i) => i.actual_qty !== i.planned_qty)
        if (diffItems.length === 0) {
          throw receiptErrors.invalidState(
            'Lô nhập không có chênh lệch giữa số kế hoạch và số thực nhận.',
          )
        }

        await exec(
          `DELETE FROM ${S}.receipt_discrepancy_items WHERE batch_id = :batchId`,
          { batchId },
          t,
        )
        await exec(
          `DELETE FROM ${S}.receipt_discrepancies WHERE batch_id = :batchId`,
          { batchId },
          t,
        )

        const [disc] = await select<{ id: string }>(
          `INSERT INTO ${S}.receipt_discrepancies
             (batch_id, submitted_by, submitted_at, submission_reason)
           VALUES (:batchId, :actorId, NOW(), :reason)
           RETURNING id::text AS id`,
          { batchId, actorId, reason: input.reason },
          t,
        )
        for (const item of diffItems) {
          await exec(
            `INSERT INTO ${S}.receipt_discrepancy_items
               (discrepancy_id, batch_id, batch_item_id)
             VALUES (:discId, :batchId, :batchItemId)`,
            { discId: disc!.id, batchId, batchItemId: item.id },
            t,
          )
        }

        await exec(
          `UPDATE ${S}.stock_receipt_batches
           SET status = 'PENDING_REVIEW',
               version = version + 1,
               updated_at = NOW()
           WHERE id = :batchId`,
          { batchId },
          t,
        )
        await audit(t, actorId, id, 'SUBMIT_DISCREPANCY', null, {
          batch_id: batchId,
          reason: input.reason,
        })
        return (await loadBatchDetail(id, batchId, t))!
      })
    },

    async reviewDiscrepancy(id, batchId, input, actorId) {
      return sequelize.transaction(async (t) => {
        await lockReceipt(t, id)
        const [batch] = await select<{
          id: string
          status: StockReceiptBatch['status']
          version: number
        }>(
          `SELECT id::text AS id, status, version
           FROM ${S}.stock_receipt_batches
           WHERE id = :batchId AND receipt_id = :id
           FOR UPDATE`,
          { batchId, id },
          t,
        )
        if (!batch) throw receiptErrors.batchNotFound()
        if (batch.version !== input.version) throw receiptErrors.stale()
        if (batch.status !== 'PENDING_REVIEW') {
          throw receiptErrors.invalidState(
            'Chỉ có thể xét duyệt chênh lệch khi lô nhập đang ở trạng thái Chờ duyệt chênh lệch.',
          )
        }

        const [disc] = await select<{ id: string; submitted_by: string }>(
          `SELECT id::text AS id, submitted_by::text AS submitted_by
           FROM ${S}.receipt_discrepancies
           WHERE batch_id = :batchId
           FOR UPDATE`,
          { batchId },
          t,
        )
        if (!disc) {
          throw receiptErrors.invalidState(
            'Không tìm thấy hồ sơ chênh lệch của lô nhập này.',
          )
        }
        if (disc.submitted_by === actorId) {
          throw receiptErrors.forbiddenSelfReview()
        }
        if (
          input.decision === 'REJECTED' &&
          (!input.note || !input.note.trim())
        ) {
          throw receiptErrors.validation(
            'note',
            'Vui lòng nhập lý do từ chối.',
            'required',
          )
        }

        await exec(
          `UPDATE ${S}.receipt_discrepancies
           SET review_decision = :decision,
               reviewed_by = :actorId,
               reviewed_at = NOW(),
               review_note = :note,
               updated_at = NOW()
           WHERE id = :discId`,
          {
            discId: disc.id,
            decision: input.decision,
            actorId,
            note: input.note,
          },
          t,
        )

        if (input.decision === 'APPROVED') {
          const discItems = await select<{
            disc_item_id: string
            receipt_item_id: string
            planned_qty: number
            actual_qty: number | null
            approved_qty: number | null
            already_received: number
            other_open_planned: number
          }>(
            `SELECT
               di.id::text AS disc_item_id,
               bi.receipt_item_id::text AS receipt_item_id,
               bi.planned_qty,
               bi.actual_qty,
               sri.approved_qty,
               COALESCE((
                 SELECT SUM(bi2.actual_qty)
                 FROM ${S}.receipt_batch_items bi2
                 JOIN ${S}.stock_receipt_batches b2 ON b2.id = bi2.batch_id
                 WHERE bi2.receipt_item_id = sri.id AND b2.status = 'COMPLETED'
               ), 0)::int AS already_received,
               COALESCE((
                 SELECT SUM(bi3.planned_qty)
                 FROM ${S}.receipt_batch_items bi3
                 JOIN ${S}.stock_receipt_batches b3 ON b3.id = bi3.batch_id
                 WHERE bi3.receipt_item_id = sri.id
                   AND b3.id <> :batchId
                   AND b3.status IN ('DRAFT', 'PENDING_REVIEW', 'APPROVED')
               ), 0)::int AS other_open_planned
             FROM ${S}.receipt_discrepancy_items di
             JOIN ${S}.receipt_batch_items bi ON bi.id = di.batch_item_id
             JOIN ${S}.stock_receipt_items sri ON sri.id = bi.receipt_item_id
             WHERE di.discrepancy_id = :discId`,
            { discId: disc.id, batchId },
            t,
          )

          for (const item of discItems) {
            if (
              item.actual_qty !== null &&
              item.actual_qty > item.planned_qty &&
              item.approved_qty !== null
            ) {
              const neededApproved =
                item.already_received +
                item.other_open_planned +
                item.actual_qty
              if (neededApproved > item.approved_qty) {
                await exec(
                  `UPDATE ${S}.stock_receipt_items
                   SET approved_qty = :nextApproved, updated_at = NOW()
                   WHERE id = :receiptItemId`,
                  {
                    receiptItemId: item.receipt_item_id,
                    nextApproved: neededApproved,
                  },
                  t,
                )
                await exec(
                  `UPDATE ${S}.receipt_discrepancy_items
                   SET approved_qty_before = :beforeQty,
                       approved_qty_after = :afterQty,
                       updated_at = NOW()
                   WHERE id = :discItemId`,
                  {
                    discItemId: item.disc_item_id,
                    beforeQty: item.approved_qty,
                    afterQty: neededApproved,
                  },
                  t,
                )
              }
            }
          }
        }

        const nextStatus =
          input.decision === 'APPROVED' ? 'APPROVED' : 'REJECTED'
        await exec(
          `UPDATE ${S}.stock_receipt_batches
           SET status = :nextStatus,
               version = version + 1,
               updated_at = NOW()
           WHERE id = :batchId`,
          { batchId, nextStatus },
          t,
        )

        await audit(t, actorId, id, 'REVIEW_DISCREPANCY', null, {
          batch_id: batchId,
          decision: input.decision,
          note: input.note,
        })
        return (await loadBatchDetail(id, batchId, t))!
      })
    },

    async cancelBatch(id, batchId, input, actorId) {
      return sequelize.transaction(async (t) => {
        await lockReceipt(t, id)
        const [batch] = await select<{
          id: string
          status: StockReceiptBatch['status']
          version: number
        }>(
          `SELECT id::text AS id, status, version
           FROM ${S}.stock_receipt_batches
           WHERE id = :batchId AND receipt_id = :id
           FOR UPDATE`,
          { batchId, id },
          t,
        )
        if (!batch) throw receiptErrors.batchNotFound()
        if (batch.version !== input.version) throw receiptErrors.stale()
        if (batch.status === 'COMPLETED' || batch.status === 'CANCELLED') {
          throw receiptErrors.invalidState(
            'Không thể hủy lô nhập đã hoàn thành hoặc đã hủy.',
          )
        }

        await exec(
          `UPDATE ${S}.stock_receipt_batches
           SET status = 'CANCELLED',
               cancelled_by = :actorId,
               cancelled_at = NOW(),
               cancellation_reason = :reason,
               version = version + 1,
               updated_at = NOW()
           WHERE id = :batchId`,
          { batchId, actorId, reason: input.reason },
          t,
        )
        await audit(t, actorId, id, 'CANCEL_BATCH', null, {
          batch_id: batchId,
          reason: input.reason,
        })
        return (await loadBatchDetail(id, batchId, t))!
      })
    },
  }

  async function loadBatchDetail(
    id: string,
    batchId: string,
    t?: Transaction,
  ): Promise<StockReceiptBatchDetail | null> {
    const receipt = await loadDetail(id, t)
    if (!receipt) return null

    const [batchRow] = await select<
      RawBatchRow & {
        cancelled_by: string | null
        cancelled_by_name: string | null
        cancelled_at: string | null
        cancellation_reason: string | null
      }
    >(
      `SELECT
         b.id::text AS id,
         b.batch_code,
         b.batch_no,
         b.status,
         b.note,
         b.created_by::text AS created_by,
         COALESCE(uc.display_name, uc.username) AS created_by_name,
         b.received_by::text AS received_by,
         COALESCE(ur.display_name, ur.username) AS received_by_name,
         ${ISO_OPT('b.received_at')} AS received_at,
         b.completed_by::text AS completed_by,
         COALESCE(uco.display_name, uco.username) AS completed_by_name,
         ${ISO_OPT('b.completed_at')} AS completed_at,
         b.cancelled_by::text AS cancelled_by,
         COALESCE(ux.display_name, ux.username) AS cancelled_by_name,
         ${ISO_OPT('b.cancelled_at')} AS cancelled_at,
         b.cancellation_reason,
         b.version,
         ${ISO('b.created_at')} AS created_at,
         ${ISO('b.updated_at')} AS updated_at
       FROM ${S}.stock_receipt_batches b
       JOIN ${S}.users uc ON uc.id = b.created_by
       LEFT JOIN ${S}.users ur ON ur.id = b.received_by
       LEFT JOIN ${S}.users uco ON uco.id = b.completed_by
       LEFT JOIN ${S}.users ux ON ux.id = b.cancelled_by
       WHERE b.id = :batchId AND b.receipt_id = :id`,
      { batchId, id },
      t,
    )
    if (!batchRow) return null

    const rawItems = await select<{
      id: string
      receipt_item_id: string
      planned_qty: number
      actual_qty: number | null
      counted_by_name: string | null
      counted_at: string | null
      note: string | null
    }>(
      `SELECT
         bi.id::text AS id,
         bi.receipt_item_id::text AS receipt_item_id,
         bi.planned_qty,
         bi.actual_qty,
         COALESCE(u.display_name, u.username) AS counted_by_name,
         ${ISO_OPT('bi.counted_at')} AS counted_at,
         bi.note
       FROM ${S}.receipt_batch_items bi
       LEFT JOIN ${S}.users u ON u.id = bi.counted_by
       WHERE bi.batch_id = :batchId
       ORDER BY bi.id ASC`,
      { batchId },
      t,
    )

    const receiptItemsById = new Map(receipt.items.map((i) => [i.id, i]))
    const items: BatchDetailItem[] = rawItems.map((bi) => {
      const parent = receiptItemsById.get(bi.receipt_item_id)!
      const available =
        batchRow.status === 'COMPLETED' || batchRow.status === 'CANCELLED'
          ? Math.max(0, parent.remaining_qty - parent.in_progress_qty)
          : Math.max(
              0,
              parent.remaining_qty - parent.in_progress_qty + bi.planned_qty,
            )
      return {
        id: bi.id,
        receipt_item_id: bi.receipt_item_id,
        variant_id: parent.variant_id,
        sku: parent.sku,
        product_title: parent.product_title,
        product_slug: parent.product_slug,
        format: parent.format,
        approved_qty: parent.approved_qty ?? parent.requested_qty,
        receipt_received_qty: parent.received_qty,
        receipt_remaining_qty: parent.remaining_qty,
        available_qty: available,
        planned_qty: bi.planned_qty,
        actual_qty: bi.actual_qty,
        counted_by_name: bi.counted_by_name,
        counted_at: bi.counted_at,
        plan_note: parent.note,
        note: bi.note,
      }
    })

    const [disc] = await select<Omit<BatchDiscrepancy, 'items'>>(
      `SELECT
         d.id::text AS id,
         d.submitted_by::text AS submitted_by,
         COALESCE(us.display_name, us.username) AS submitted_by_name,
         ${ISO('d.submitted_at')} AS submitted_at,
         d.submission_reason,
         d.review_decision,
         d.reviewed_by::text AS reviewed_by,
         COALESCE(ur.display_name, ur.username) AS reviewed_by_name,
         ${ISO_OPT('d.reviewed_at')} AS reviewed_at,
         d.review_note
       FROM ${S}.receipt_discrepancies d
       JOIN ${S}.users us ON us.id = d.submitted_by
       LEFT JOIN ${S}.users ur ON ur.id = d.reviewed_by
       WHERE d.batch_id = :batchId`,
      { batchId },
      t,
    )

    let discrepancy: BatchDiscrepancy | null = null
    if (disc) {
      const discItems = await select<BatchDiscrepancyItem>(
        `SELECT
           di.id::text AS id,
           di.batch_item_id::text AS batch_item_id,
           i.variant_id::text AS variant_id,
           v.sku,
           p.title AS product_title,
           p.slug AS product_slug,
           bi.planned_qty,
           bi.actual_qty,
           di.approved_qty_before,
           di.approved_qty_after,
           di.note
         FROM ${S}.receipt_discrepancy_items di
         JOIN ${S}.receipt_batch_items bi ON bi.id = di.batch_item_id
         JOIN ${S}.stock_receipt_items i ON i.id = bi.receipt_item_id
         JOIN ${S}.product_variants v ON v.id = i.variant_id
         JOIN ${S}.products p ON p.id = v.product_id
         WHERE di.discrepancy_id = :discId
         ORDER BY di.id ASC`,
        { discId: disc.id },
        t,
      )
      discrepancy = { ...disc, items: discItems }
    }

    const movements = receipt.movements.filter((m) => m.batch_id === batchId)
    const countedLines = items.filter((i) => i.actual_qty !== null).length
    const discrepancyLines = items.filter(
      (i) => i.actual_qty !== null && i.actual_qty !== i.planned_qty,
    ).length

    let sourceTotalIssued = 0
    if (receipt.source_issue_id) {
      const [issuedRow] = await select<{ total_issued: number }>(
        `SELECT COALESCE(SUM(CASE WHEN b.status = 'COMPLETED' THEN bi.actual_qty ELSE 0 END), 0)::int AS total_issued
         FROM ${S}.issue_batch_items bi
         JOIN ${S}.stock_issue_batches b ON b.id = bi.batch_id
         WHERE bi.issue_id = :sourceIssueId`,
        { sourceIssueId: receipt.source_issue_id },
        t,
      )
      sourceTotalIssued = issuedRow?.total_issued ?? 0
    }

    return {
      ...batchRow,
      receipt: {
        id: receipt.id,
        receipt_code: receipt.receipt_code,
        receipt_type: receipt.receipt_type,
        status: receipt.status,
        warehouse_id: receipt.warehouse_id,
        warehouse_code: receipt.warehouse_code,
        warehouse_name: receipt.warehouse_name,
        supplier_id: receipt.supplier_id,
        supplier_code: receipt.supplier_code,
        supplier_name: receipt.supplier_name,
        source_issue_id: receipt.source_issue_id,
        source_issue_code: receipt.source_issue_code,
        source_warehouse_code: receipt.source_warehouse_code,
        source_warehouse_name: receipt.source_warehouse_name,
        source_total_issued: sourceTotalIssued,
        created_by_name: receipt.created_by_name,
      },
      summary: {
        total_planned: items.reduce((s, i) => s + i.planned_qty, 0),
        total_actual: items.reduce((s, i) => s + (i.actual_qty ?? 0), 0),
        counted_lines: countedLines,
        total_lines: items.length,
        discrepancy_lines: discrepancyLines,
      },
      items,
      discrepancy,
      movements,
    }
  }
}
