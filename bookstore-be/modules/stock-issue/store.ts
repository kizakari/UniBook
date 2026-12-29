// Lưu trữ & giao dịch Yêu cầu xuất kho trên PostgreSQL (unibook.stock_issues).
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
  formatIssueBatchCode,
  formatIssueCode,
  issueErrors,
} from './rules.js'
import type {
  CancelIssueBatchInput,
  CancelStockIssueInput,
  CloseStockIssueInput,
  CompleteIssueBatchInput,
  CreateIssueBatchInput,
  CreateStockIssueInput,
  IssueBatchDetailItem,
  IssueBatchDiscrepancy,
  IssueBatchDiscrepancyItem,
  IssueStatus,
  ReviewIssueDiscrepancyInput,
  ReviewStockIssueInput,
  SaveIssueBatchCountsInput,
  StockIssueBatch,
  StockIssueBatchDetail,
  StockIssueBatchItem,
  StockIssueDetail,
  StockIssueItem,
  StockIssueListQuery,
  StockIssueMovement,
  StockIssueSummary,
  SubmitIssueDiscrepancyInput,
  TransferReconciliationStatus,
  TransferTrackingBatchSummary,
  TransferTrackingDetail,
  TransferTrackingItem,
  UpdateStockIssueInput,
} from './types.js'

const S = DATABASE_SCHEMA
const ISO = (col: string) =>
  `to_char(${col} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`
const ISO_OPT = (col: string) =>
  `CASE WHEN ${col} IS NULL THEN NULL ELSE ${ISO(col)} END`

export interface StockIssueStore {
  list(
    query: StockIssueListQuery,
  ): Promise<{ rows: StockIssueSummary[]; total: number }>
  get(id: string): Promise<StockIssueDetail | null>
  getTracking(id: string): Promise<TransferTrackingDetail | null>
  create(
    input: CreateStockIssueInput,
    actorId: string,
  ): Promise<StockIssueDetail>
  update(
    id: string,
    input: UpdateStockIssueInput,
    actorId: string,
  ): Promise<StockIssueDetail>
  submit(
    id: string,
    version: number,
    actorId: string,
  ): Promise<StockIssueDetail>
  review(
    id: string,
    input: ReviewStockIssueInput,
    actorId: string,
  ): Promise<StockIssueDetail>
  cancel(
    id: string,
    input: CancelStockIssueInput,
    actorId: string,
  ): Promise<StockIssueDetail>
  closeRemaining(
    id: string,
    input: CloseStockIssueInput,
    actorId: string,
  ): Promise<StockIssueDetail>
  createBatch(
    id: string,
    input: CreateIssueBatchInput,
    actorId: string,
  ): Promise<StockIssueDetail>
  completeBatch(
    id: string,
    batchId: string,
    input: CompleteIssueBatchInput,
    actorId: string,
  ): Promise<StockIssueDetail>
  getBatch(id: string, batchId: string): Promise<StockIssueBatchDetail | null>
  saveBatchCounts(
    id: string,
    batchId: string,
    input: SaveIssueBatchCountsInput,
    actorId: string,
  ): Promise<StockIssueBatchDetail>
  submitDiscrepancy(
    id: string,
    batchId: string,
    input: SubmitIssueDiscrepancyInput,
    actorId: string,
  ): Promise<StockIssueBatchDetail>
  reviewDiscrepancy(
    id: string,
    batchId: string,
    input: ReviewIssueDiscrepancyInput,
    actorId: string,
  ): Promise<StockIssueBatchDetail>
  cancelBatch(
    id: string,
    batchId: string,
    input: CancelIssueBatchInput,
    actorId: string,
  ): Promise<StockIssueBatchDetail>
}

interface IssueRow extends StockIssueSummary {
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
  available_stock: number
  requested_qty: number
  approved_qty: number | null
  issued_qty: number
  in_progress_qty: number
  closed_qty: number | null
  note: string | null
}

interface RawBatchRow {
  id: string
  batch_code: string
  batch_no: number
  status: StockIssueBatch['status']
  note: string | null
  created_by: string
  created_by_name: string
  issued_by: string | null
  issued_by_name: string | null
  issued_at: string | null
  completed_by: string | null
  completed_by_name: string | null
  completed_at: string | null
  version: number
  created_at: string
  updated_at: string
}

interface RawBatchItemRow extends StockIssueBatchItem {
  batch_id: string
}

export function createStockIssueStore(db: Database): StockIssueStore {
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
       VALUES (:actorId, 'STOCK_ISSUE', :entityId, :action, CAST(:oldValues AS jsonb), CAST(:newValues AS jsonb))`,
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
  ): Promise<StockIssueDetail | null> {
    const [head] = await select<IssueRow>(
      `SELECT
         i.id::text AS id,
         i.issue_code,
         i.issue_type,
         i.warehouse_id::text AS warehouse_id,
         w.code AS warehouse_code,
         w.name AS warehouse_name,
         i.destination_warehouse_id::text AS destination_warehouse_id,
         dw.code AS destination_warehouse_code,
         dw.name AS destination_warehouse_name,
         i.recipient,
         i.purpose,
         i.disposal_reason,
         i.status,
         i.note,
         i.created_by::text AS created_by,
         COALESCE(uc.display_name, uc.username) AS created_by_name,
         i.submitted_by::text AS submitted_by,
         COALESCE(us.display_name, us.username) AS submitted_by_name,
         ${ISO_OPT('i.submitted_at')} AS submitted_at,
         i.reviewed_by::text AS reviewed_by,
         COALESCE(ur.display_name, ur.username) AS reviewed_by_name,
         ${ISO_OPT('i.reviewed_at')} AS reviewed_at,
         i.review_decision,
         i.review_note,
         i.cancelled_by::text AS cancelled_by,
         COALESCE(ux.display_name, ux.username) AS cancelled_by_name,
         ${ISO_OPT('i.cancelled_at')} AS cancelled_at,
         i.cancellation_reason,
         i.closed_by::text AS closed_by,
         COALESCE(ucl.display_name, ucl.username) AS closed_by_name,
         ${ISO_OPT('i.closed_at')} AS closed_at,
         i.closure_reason,
         ${ISO_OPT('i.completed_at')} AS completed_at,
         i.version,
         ${ISO('i.created_at')} AS created_at,
         ${ISO('i.updated_at')} AS updated_at
       FROM ${S}.stock_issues i
       JOIN ${S}.warehouses w ON w.id = i.warehouse_id
       LEFT JOIN ${S}.warehouses dw ON dw.id = i.destination_warehouse_id
       JOIN ${S}.users uc ON uc.id = i.created_by
       LEFT JOIN ${S}.users us ON us.id = i.submitted_by
       LEFT JOIN ${S}.users ur ON ur.id = i.reviewed_by
       LEFT JOIN ${S}.users ux ON ux.id = i.cancelled_by
       LEFT JOIN ${S}.users ucl ON ucl.id = i.closed_by
       WHERE i.id = :id`,
      { id },
      t,
    )
    if (!head) return null

    const rawItems = await select<RawItemRow>(
      `SELECT
         it.id::text AS id,
         it.variant_id::text AS variant_id,
         v.sku,
         p.title AS product_title,
         p.slug AS product_slug,
         v.format,
         COALESCE(inv.quantity_on_hand, 0)::int AS available_stock,
         it.requested_qty,
         it.approved_qty,
         COALESCE((
           SELECT SUM(bi.actual_qty)::int
           FROM ${S}.issue_batch_items bi
           JOIN ${S}.stock_issue_batches b ON b.id = bi.batch_id
           WHERE bi.issue_item_id = it.id AND b.status = 'COMPLETED'
         ), 0) AS issued_qty,
         COALESCE((
           SELECT SUM(bi.planned_qty)::int
           FROM ${S}.issue_batch_items bi
           JOIN ${S}.stock_issue_batches b ON b.id = bi.batch_id
           WHERE bi.issue_item_id = it.id
             AND b.status IN ('DRAFT', 'PENDING_REVIEW', 'APPROVED')
         ), 0) AS in_progress_qty,
         it.closed_qty,
         it.note
       FROM ${S}.stock_issue_items it
       JOIN ${S}.stock_issues si ON si.id = it.issue_id
       JOIN ${S}.product_variants v ON v.id = it.variant_id
       JOIN ${S}.products p ON p.id = v.product_id
       LEFT JOIN ${S}.inventory inv
         ON inv.warehouse_id = si.warehouse_id AND inv.variant_id = it.variant_id
       WHERE it.issue_id = :id
       ORDER BY it.id ASC`,
      { id },
      t,
    )

    const items: StockIssueItem[] = rawItems.map((row) => {
      const approved = row.approved_qty
      const issued = Number(row.issued_qty) || 0
      const inProgress = Number(row.in_progress_qty) || 0
      const closed = row.closed_qty ?? 0
      const remaining =
        approved === null ? 0 : Math.max(0, approved - issued - closed)
      return {
        id: row.id,
        variant_id: row.variant_id,
        sku: row.sku,
        product_title: row.product_title,
        product_slug: row.product_slug,
        format: row.format,
        available_stock: Number(row.available_stock) || 0,
        requested_qty: row.requested_qty,
        approved_qty: approved,
        issued_qty: issued,
        in_progress_qty: inProgress,
        closed_qty: closed,
        remaining_qty: remaining,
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
         b.issued_by::text AS issued_by,
         COALESCE(ui.display_name, ui.username) AS issued_by_name,
         ${ISO_OPT('b.issued_at')} AS issued_at,
         b.completed_by::text AS completed_by,
         COALESCE(uco.display_name, uco.username) AS completed_by_name,
         ${ISO_OPT('b.completed_at')} AS completed_at,
         b.version,
         ${ISO('b.created_at')} AS created_at,
         ${ISO('b.updated_at')} AS updated_at
       FROM ${S}.stock_issue_batches b
       JOIN ${S}.users uc ON uc.id = b.created_by
       LEFT JOIN ${S}.users ui ON ui.id = b.issued_by
       LEFT JOIN ${S}.users uco ON uco.id = b.completed_by
       WHERE b.issue_id = :id
       ORDER BY b.batch_no DESC`,
      { id },
      t,
    )

    const rawBatchItems = await select<RawBatchItemRow>(
      `SELECT
         bi.id::text AS id,
         bi.batch_id::text AS batch_id,
         bi.issue_item_id::text AS issue_item_id,
         it.variant_id::text AS variant_id,
         v.sku,
         p.title AS product_title,
         bi.planned_qty,
         bi.actual_qty,
         bi.note
       FROM ${S}.issue_batch_items bi
       JOIN ${S}.stock_issue_items it ON it.id = bi.issue_item_id
       JOIN ${S}.product_variants v ON v.id = it.variant_id
       JOIN ${S}.products p ON p.id = v.product_id
       WHERE bi.issue_id = :id
       ORDER BY bi.id ASC`,
      { id },
      t,
    )

    const batchItemsMap = new Map<string, StockIssueBatchItem[]>()
    for (const bi of rawBatchItems) {
      const list = batchItemsMap.get(bi.batch_id) ?? []
      list.push({
        id: bi.id,
        issue_item_id: bi.issue_item_id,
        variant_id: bi.variant_id,
        sku: bi.sku,
        product_title: bi.product_title,
        planned_qty: bi.planned_qty,
        actual_qty: bi.actual_qty,
        note: bi.note,
      })
      batchItemsMap.set(bi.batch_id, list)
    }

    const batches: StockIssueBatch[] = rawBatches.map((b) => {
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

    const movements = await select<StockIssueMovement>(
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
       JOIN ${S}.issue_batch_items bi ON bi.id = sm.issue_batch_item_id
       JOIN ${S}.stock_issue_batches b ON b.id = bi.batch_id
       JOIN ${S}.product_variants v ON v.id = sm.variant_id
       JOIN ${S}.products p ON p.id = v.product_id
       JOIN ${S}.users u ON u.id = sm.created_by
       WHERE bi.issue_id = :id
       ORDER BY sm.created_at DESC, sm.id DESC`,
      { id },
      t,
    )

    const summary = {
      total_requested: items.reduce((s, i) => s + i.requested_qty, 0),
      total_approved: items.reduce((s, i) => s + (i.approved_qty ?? 0), 0),
      total_issued: items.reduce((s, i) => s + i.issued_qty, 0),
      total_in_progress: items.reduce((s, i) => s + i.in_progress_qty, 0),
      total_closed: items.reduce((s, i) => s + i.closed_qty, 0),
      total_remaining: items.reduce((s, i) => s + i.remaining_qty, 0),
    }

    const [linkedReceipt] = await select<{
      id: string
      receipt_code: string
      status: string
    }>(
      `SELECT id::text AS id, receipt_code, status
       FROM ${S}.stock_receipts
       WHERE source_issue_id = :id
       ORDER BY
         CASE WHEN status NOT IN ('REJECTED', 'CANCELLED') THEN 0 ELSE 1 END,
         id DESC
       LIMIT 1`,
      { id },
      t,
    )

    let totalReceived = 0
    if (linkedReceipt) {
      const [recRow] = await select<{ total_received: number }>(
        `SELECT COALESCE(SUM(CASE WHEN b.status = 'COMPLETED' THEN bi.actual_qty ELSE 0 END), 0)::int AS total_received
         FROM ${S}.receipt_batch_items bi
         JOIN ${S}.stock_receipt_batches b ON b.id = bi.batch_id
         WHERE bi.receipt_id = :receiptId`,
        { receiptId: linkedReceipt.id },
        t,
      )
      totalReceived = recRow?.total_received ?? 0
    }

    const inTransitQty =
      head.issue_type === 'INTERNAL_TRANSFER'
        ? Math.max(0, summary.total_issued - totalReceived)
        : undefined

    return {
      ...head,
      linked_receipt: linkedReceipt
        ? {
            ...linkedReceipt,
            total_received: totalReceived,
            in_transit_qty: inTransitQty ?? 0,
          }
        : null,
      summary: {
        ...summary,
        ...(inTransitQty !== undefined ? { in_transit: inTransitQty } : {}),
      },
      items,
      batches,
      movements,
    }
  }

  /** Tự động hủy phiếu nhập chuyển kho đối ứng nếu đầu kho đích chưa phát sinh lô nào. */
  async function cancelLinkedReceiptIfUnused(
    t: Transaction,
    issueId: string,
    actorId: string,
    reason: string,
  ) {
    const linked = await select<{ id: string; status: string }>(
      `SELECT r.id::text AS id, r.status
       FROM ${S}.stock_receipts r
       WHERE r.source_issue_id = :issueId
         AND r.status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED')
         AND NOT EXISTS (
           SELECT 1 FROM ${S}.stock_receipt_batches b
           WHERE b.receipt_id = r.id AND b.status <> 'CANCELLED'
         )
       FOR UPDATE`,
      { issueId },
      t,
    )
    for (const rec of linked) {
      await exec(
        `UPDATE ${S}.stock_receipts
         SET status = 'CANCELLED',
             cancelled_by = :actorId,
             cancelled_at = NOW(),
             cancellation_reason = :reason,
             version = version + 1,
             updated_at = NOW()
         WHERE id = :recId`,
        { recId: rec.id, actorId, reason },
        t,
      )
      await exec(
        `INSERT INTO ${S}.audit_logs (actor_id, entity_type, entity_id, action, old_values, new_values)
         VALUES (:actorId, 'STOCK_RECEIPT', :recId, 'AUTO_CANCEL_TRANSFER', CAST(:oldVal AS jsonb), CAST(:newVal AS jsonb))`,
        {
          actorId,
          recId: rec.id,
          oldVal: JSON.stringify({ status: rec.status }),
          newVal: JSON.stringify({ status: 'CANCELLED', reason }),
        },
        t,
      )
    }
  }

  async function lockIssue(t: Transaction, id: string, version?: number) {
    const [row] = await select<{
      id: string
      issue_code: string
      issue_type: string
      warehouse_id: string
      status: IssueStatus
      created_by: string
      submitted_by: string | null
      version: number
    }>(
      `SELECT id::text AS id, issue_code, issue_type, warehouse_id::text AS warehouse_id,
              status, created_by::text AS created_by,
              submitted_by::text AS submitted_by, version
       FROM ${S}.stock_issues
       WHERE id = :id
       FOR UPDATE`,
      { id },
      t,
    )
    if (!row) throw issueErrors.notFound()
    if (version !== undefined && row.version !== version)
      throw issueErrors.stale()
    return row
  }

  async function validateReferences(
    t: Transaction,
    warehouseId: string,
    destinationWarehouseId: string | null,
    variantIds: string[],
  ) {
    const [wh] = await select<{ id: string; status: string }>(
      `SELECT id::text AS id, status FROM ${S}.warehouses WHERE id = :warehouseId`,
      { warehouseId },
      t,
    )
    if (!wh)
      throw issueErrors.validation('warehouse_id', 'Kho xuất không tồn tại.')
    if (wh.status !== 'ACTIVE')
      throw issueErrors.validation(
        'warehouse_id',
        'Chỉ có thể chọn kho xuất đang hoạt động.',
      )

    if (destinationWarehouseId) {
      const [dw] = await select<{ id: string; status: string }>(
        `SELECT id::text AS id, status FROM ${S}.warehouses WHERE id = :destinationWarehouseId`,
        { destinationWarehouseId },
        t,
      )
      if (!dw)
        throw issueErrors.validation(
          'destination_warehouse_id',
          'Kho đích không tồn tại.',
        )
      if (dw.status !== 'ACTIVE')
        throw issueErrors.validation(
          'destination_warehouse_id',
          'Chỉ có thể chọn kho đích đang hoạt động.',
        )
    }

    if (variantIds.length > 0) {
      const valid = await select<{ id: string }>(
        `SELECT id::text AS id
         FROM ${S}.product_variants
         WHERE id IN (:variantIds) AND variant_type = 'PHYSICAL' AND status = 'ACTIVE'`,
        { variantIds },
        t,
      )
      if (valid.length !== variantIds.length) {
        throw issueErrors.validation(
          'items',
          'Một hoặc nhiều SKU không tồn tại hoặc không phải ấn phẩm vật lý đang hoạt động.',
        )
      }
    }
  }

  async function nextIssueCode(t: Transaction): Promise<string> {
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
    return formatIssueCode(year, (row?.max_seq ?? 0) + 1)
  }

  async function nextTransferReceiptCode(t: Transaction): Promise<string> {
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
    return `YCN-${year}-${String((row?.max_seq ?? 0) + 1).padStart(3, '0')}`
  }

  return {
    async list({
      keyword,
      warehouse_id,
      issue_type,
      destination_warehouse_id,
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
          `(i.issue_code ILIKE :q OR w.code ILIKE :q OR w.name ILIKE :q OR COALESCE(i.recipient, '') ILIKE :q OR COALESCE(i.purpose, '') ILIKE :q OR COALESCE(i.disposal_reason, '') ILIKE :q)`,
        )
        params.q = `%${keyword}%`
      }
      if (warehouse_id) {
        where.push('i.warehouse_id = :warehouse_id')
        params.warehouse_id = warehouse_id
      }
      if (allowed_warehouse_ids && allowed_warehouse_ids.length > 0) {
        where.push('i.warehouse_id IN (:allowed_warehouse_ids)')
        params.allowed_warehouse_ids = allowed_warehouse_ids
      }
      if (issue_type) {
        where.push('i.issue_type = :issue_type')
        params.issue_type = issue_type
      }
      if (destination_warehouse_id) {
        where.push('i.destination_warehouse_id = :destination_warehouse_id')
        params.destination_warehouse_id = destination_warehouse_id
      }
      if (status) {
        where.push('i.status = :status')
        params.status = status
      }
      if (from) {
        where.push(
          `(i.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= :from::date`,
        )
        params.from = from
      }
      if (to) {
        where.push(
          `(i.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <= :to::date`,
        )
        params.to = to
      }
      const clause = where.length ? `WHERE ${where.join(' AND ')}` : ''
      const [totalRow] = await select<{ total: number }>(
        `SELECT count(*)::int AS total
         FROM ${S}.stock_issues i
         JOIN ${S}.warehouses w ON w.id = i.warehouse_id
         ${clause}`,
        params,
      )
      const total = totalRow?.total ?? 0
      const rows = await select<StockIssueSummary>(
        `SELECT
           i.id::text AS id,
           i.issue_code,
           i.issue_type,
           i.warehouse_id::text AS warehouse_id,
           w.code AS warehouse_code,
           w.name AS warehouse_name,
           i.destination_warehouse_id::text AS destination_warehouse_id,
           dw.code AS destination_warehouse_code,
           dw.name AS destination_warehouse_name,
           i.recipient,
           i.purpose,
           i.disposal_reason,
           i.status,
           i.note,
           i.created_by::text AS created_by,
           COALESCE(u.display_name, u.username) AS created_by_name,
           i.version,
           ${ISO('i.created_at')} AS created_at,
           ${ISO('i.updated_at')} AS updated_at
         FROM ${S}.stock_issues i
         JOIN ${S}.warehouses w ON w.id = i.warehouse_id
         LEFT JOIN ${S}.warehouses dw ON dw.id = i.destination_warehouse_id
         JOIN ${S}.users u ON u.id = i.created_by
         ${clause}
         ORDER BY i.created_at DESC, i.id DESC
         LIMIT :limit OFFSET :offset`,
        params,
      )
      return { rows, total }
    },

    async get(id) {
      return loadDetail(id)
    },

    async getTracking(id) {
      const issue = await loadDetail(id)
      if (!issue) return null
      if (issue.issue_type !== 'INTERNAL_TRANSFER') {
        throw issueErrors.invalidState(
          'Chỉ hỗ trợ theo dõi chuyển kho cho yêu cầu loại Chuyển kho nội bộ.',
        )
      }

      let receiptInfo: TransferTrackingDetail['receipt'] = null
      const receiptItemBySource = new Map<
        string,
        { received_qty: number; closed_qty: number }
      >()

      if (issue.linked_receipt) {
        const receiptId = issue.linked_receipt.id
        const [recHead] = await select<{
          id: string
          receipt_code: string
          status: string
          warehouse_id: string
          warehouse_code: string
          warehouse_name: string
          created_by_name: string
          created_at: string
          updated_at: string
          submitted_by_name: string | null
          submitted_at: string | null
          reviewed_by_name: string | null
          reviewed_at: string | null
          completed_at: string | null
          closed_at: string | null
          closure_reason: string | null
        }>(
          `SELECT
             r.id::text AS id,
             r.receipt_code,
             r.status,
             r.warehouse_id::text AS warehouse_id,
             w.code AS warehouse_code,
             w.name AS warehouse_name,
             COALESCE(uc.display_name, uc.username) AS created_by_name,
             ${ISO('r.created_at')} AS created_at,
             ${ISO('r.updated_at')} AS updated_at,
             COALESCE(us.display_name, us.username) AS submitted_by_name,
             ${ISO_OPT('r.submitted_at')} AS submitted_at,
             COALESCE(ur.display_name, ur.username) AS reviewed_by_name,
             ${ISO_OPT('r.reviewed_at')} AS reviewed_at,
             ${ISO_OPT('r.completed_at')} AS completed_at,
             ${ISO_OPT('r.closed_at')} AS closed_at,
             r.closure_reason
           FROM ${S}.stock_receipts r
           JOIN ${S}.warehouses w ON w.id = r.warehouse_id
           JOIN ${S}.users uc ON uc.id = r.created_by
           LEFT JOIN ${S}.users us ON us.id = r.submitted_by
           LEFT JOIN ${S}.users ur ON ur.id = r.reviewed_by
           WHERE r.id = :receiptId`,
          { receiptId },
        )

        if (recHead) {
          const recItems = await select<{
            source_issue_item_id: string | null
            received_qty: number
            closed_qty: number
          }>(
            `SELECT
               sri.source_issue_item_id::text AS source_issue_item_id,
               COALESCE(SUM(CASE WHEN b.status = 'COMPLETED' THEN bi.actual_qty ELSE 0 END), 0)::int AS received_qty,
               COALESCE(sri.closed_qty, 0)::int AS closed_qty
             FROM ${S}.stock_receipt_items sri
             LEFT JOIN ${S}.receipt_batch_items bi ON bi.receipt_item_id = sri.id
             LEFT JOIN ${S}.stock_receipt_batches b ON b.id = bi.batch_id
             WHERE sri.receipt_id = :receiptId
             GROUP BY sri.id, sri.source_issue_item_id, sri.closed_qty`,
            { receiptId },
          )
          for (const ri of recItems) {
            if (ri.source_issue_item_id) {
              receiptItemBySource.set(ri.source_issue_item_id, {
                received_qty: ri.received_qty,
                closed_qty: ri.closed_qty,
              })
            }
          }

          const recBatches = await select<TransferTrackingBatchSummary>(
            `SELECT
               b.id::text AS id,
               b.batch_code,
               b.batch_no,
               b.status,
               COALESCE(u.display_name, u.username) AS created_by_name,
               ${ISO('b.created_at')} AS created_at,
               ${ISO_OPT('b.completed_at')} AS completed_at,
               COALESCE(SUM(bi.planned_qty), 0)::int AS total_planned,
               COALESCE(SUM(bi.actual_qty), 0)::int AS total_actual
             FROM ${S}.stock_receipt_batches b
             JOIN ${S}.users u ON u.id = b.created_by
             LEFT JOIN ${S}.receipt_batch_items bi ON bi.batch_id = b.id
             WHERE b.receipt_id = :receiptId
             GROUP BY b.id, u.display_name, u.username
             ORDER BY b.batch_no ASC`,
            { receiptId },
          )

          receiptInfo = { ...recHead, batches: recBatches }
        }
      }

      const items: TransferTrackingItem[] = issue.items.map((item) => {
        const rec = receiptItemBySource.get(item.id)
        const issuedQty = item.issued_qty
        const receivedQty = rec?.received_qty ?? 0
        const rawShortage = Math.max(0, issuedQty - receivedQty)
        const closedShortageQty = Math.min(rawShortage, rec?.closed_qty ?? 0)
        const inTransitQty = Math.max(0, rawShortage - closedShortageQty)

        let reconciliation_status: TransferReconciliationStatus
        if (issuedQty === 0) reconciliation_status = 'NOT_ISSUED'
        else if (inTransitQty > 0) reconciliation_status = 'IN_TRANSIT'
        else if (closedShortageQty > 0)
          reconciliation_status = 'CLOSED_SHORTAGE'
        else reconciliation_status = 'MATCHED'

        return {
          issue_item_id: item.id,
          variant_id: item.variant_id,
          sku: item.sku,
          product_title: item.product_title,
          product_slug: item.product_slug,
          format: item.format,
          requested_qty: item.requested_qty,
          approved_qty: item.approved_qty,
          issued_qty: issuedQty,
          received_qty: receivedQty,
          in_transit_qty: inTransitQty,
          closed_shortage_qty: closedShortageQty,
          reconciliation_status,
        }
      })

      const issueBatches: TransferTrackingBatchSummary[] = issue.batches.map(
        (b) => ({
          id: b.id,
          batch_code: b.batch_code,
          batch_no: b.batch_no,
          status: b.status,
          created_by_name: b.created_by_name,
          created_at: b.created_at,
          completed_at: b.completed_at,
          total_planned: b.items.reduce((s, i) => s + i.planned_qty, 0),
          total_actual: b.items.reduce((s, i) => s + (i.actual_qty ?? 0), 0),
        }),
      )

      return {
        issue: {
          id: issue.id,
          issue_code: issue.issue_code,
          status: issue.status,
          warehouse_id: issue.warehouse_id,
          warehouse_code: issue.warehouse_code,
          warehouse_name: issue.warehouse_name,
          destination_warehouse_id: issue.destination_warehouse_id,
          destination_warehouse_code: issue.destination_warehouse_code,
          destination_warehouse_name: issue.destination_warehouse_name,
          created_by_name: issue.created_by_name,
          created_at: issue.created_at,
          updated_at: issue.updated_at,
          submitted_by_name: issue.submitted_by_name,
          submitted_at: issue.submitted_at,
          reviewed_by_name: issue.reviewed_by_name,
          reviewed_at: issue.reviewed_at,
          completed_at: issue.completed_at,
          closed_at: issue.closed_at,
          batches: issueBatches,
        },
        receipt: receiptInfo,
        summary: {
          total_requested: items.reduce((s, i) => s + i.requested_qty, 0),
          total_approved: items.reduce((s, i) => s + (i.approved_qty ?? 0), 0),
          total_issued: items.reduce((s, i) => s + i.issued_qty, 0),
          total_received: items.reduce((s, i) => s + i.received_qty, 0),
          total_in_transit: items.reduce((s, i) => s + i.in_transit_qty, 0),
          total_closed_shortage: items.reduce(
            (s, i) => s + i.closed_shortage_qty,
            0,
          ),
        },
        items,
      }
    },

    async create(input, actorId) {
      return sequelize.transaction(async (t) => {
        await validateReferences(
          t,
          input.warehouse_id,
          input.destination_warehouse_id,
          input.items.map((i) => i.variant_id),
        )
        const issueCode = await nextIssueCode(t)
        const [inserted] = await select<{ id: string }>(
          `INSERT INTO ${S}.stock_issues
             (issue_code, warehouse_id, destination_warehouse_id, issue_type, status,
              recipient, purpose, disposal_reason, note, created_by)
           VALUES (:issueCode, :warehouseId, :destWarehouseId, :issueType, 'DRAFT',
              :recipient, :purpose, :disposalReason, :note, :actorId)
           RETURNING id::text AS id`,
          {
            issueCode,
            warehouseId: input.warehouse_id,
            destWarehouseId: input.destination_warehouse_id,
            issueType: input.issue_type,
            recipient: input.recipient,
            purpose: input.purpose,
            disposalReason: input.disposal_reason,
            note: input.note,
            actorId,
          },
          t,
        )
        const issueId = inserted!.id
        for (const item of input.items) {
          await exec(
            `INSERT INTO ${S}.stock_issue_items
               (issue_id, variant_id, requested_qty, note)
             VALUES (:issueId, :variantId, :requestedQty, :note)`,
            {
              issueId,
              variantId: item.variant_id,
              requestedQty: item.requested_qty,
              note: item.note,
            },
            t,
          )
        }

        await audit(t, actorId, issueId, 'CREATE', null, {
          issue_code: issueCode,
          ...input,
        })
        return (await loadDetail(issueId, t))!
      })
    },

    async update(id, input, actorId) {
      return sequelize.transaction(async (t) => {
        const current = await lockIssue(t, id, input.version)
        assertCanEdit(current.status)

        const [meta] = await select<{
          issue_type: string
          destination_warehouse_id: string | null
        }>(
          `SELECT issue_type, destination_warehouse_id::text AS destination_warehouse_id
           FROM ${S}.stock_issues WHERE id = :id`,
          { id },
          t,
        )
        const nextWarehouse = input.warehouse_id ?? current.warehouse_id
        const nextDest =
          input.destination_warehouse_id !== undefined
            ? input.destination_warehouse_id
            : (meta?.destination_warehouse_id ?? null)

        if (
          meta?.issue_type === 'INTERNAL_TRANSFER' &&
          nextDest === nextWarehouse
        ) {
          throw issueErrors.validation(
            'destination_warehouse_id',
            'Kho đích phải khác kho xuất.',
          )
        }

        await validateReferences(
          t,
          nextWarehouse,
          meta?.issue_type === 'INTERNAL_TRANSFER' ? nextDest : null,
          input.items?.map((i) => i.variant_id) ?? [],
        )

        const sets = ['version = version + 1', 'updated_at = NOW()']
        const params: Record<string, unknown> = { id }
        if (input.warehouse_id !== undefined) {
          sets.push('warehouse_id = :warehouse_id')
          params.warehouse_id = input.warehouse_id
        }
        if (input.destination_warehouse_id !== undefined) {
          sets.push('destination_warehouse_id = :destination_warehouse_id')
          params.destination_warehouse_id = input.destination_warehouse_id
        }
        if (input.recipient !== undefined) {
          sets.push('recipient = :recipient')
          params.recipient = input.recipient
        }
        if (input.purpose !== undefined) {
          sets.push('purpose = :purpose')
          params.purpose = input.purpose
        }
        if (input.disposal_reason !== undefined) {
          sets.push('disposal_reason = :disposal_reason')
          params.disposal_reason = input.disposal_reason
        }
        if (input.note !== undefined) {
          sets.push('note = :note')
          params.note = input.note
        }
        await exec(
          `UPDATE ${S}.stock_issues SET ${sets.join(', ')} WHERE id = :id`,
          params,
          t,
        )

        if (input.items) {
          await exec(
            `DELETE FROM ${S}.stock_issue_items WHERE issue_id = :id`,
            { id },
            t,
          )
          for (const item of input.items) {
            await exec(
              `INSERT INTO ${S}.stock_issue_items
                 (issue_id, variant_id, requested_qty, note)
               VALUES (:id, :variantId, :requestedQty, :note)`,
              {
                id,
                variantId: item.variant_id,
                requestedQty: item.requested_qty,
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
        const current = await lockIssue(t, id, version)
        const [countRow] = await select<{ count: number }>(
          `SELECT count(*)::int AS count FROM ${S}.stock_issue_items WHERE issue_id = :id`,
          { id },
          t,
        )
        assertCanSubmit(current.status, countRow?.count ?? 0)
        await exec(
          `UPDATE ${S}.stock_issues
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
        const current = await lockIssue(t, id, input.version)
        assertCanReview(
          current.status,
          current.created_by,
          current.submitted_by,
          actorId,
          input.decision,
          input.note,
        )
        const nextStatus: IssueStatus =
          input.decision === 'APPROVED' ? 'APPROVED' : 'REJECTED'
        await exec(
          `UPDATE ${S}.stock_issues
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
        if (input.decision === 'REJECTED') {
          await cancelLinkedReceiptIfUnused(
            t,
            id,
            actorId,
            `Phiếu xuất chuyển kho liên kết (${current.issue_code}) đã bị từ chối.`,
          )
        }
        if (input.decision === 'APPROVED') {
          await exec(
            `UPDATE ${S}.stock_issue_items
             SET approved_qty = requested_qty, updated_at = NOW()
             WHERE issue_id = :id`,
            { id },
            t,
          )

          const [meta] = await select<{
            issue_code: string
            issue_type: string
            destination_warehouse_id: string | null
            note: string | null
          }>(
            `SELECT issue_code, issue_type,
                    destination_warehouse_id::text AS destination_warehouse_id,
                    note
             FROM ${S}.stock_issues
             WHERE id = :id`,
            { id },
            t,
          )

          if (
            meta?.issue_type === 'INTERNAL_TRANSFER' &&
            meta.destination_warehouse_id
          ) {
            const issueItems = await select<{
              id: string
              variant_id: string
              requested_qty: number
              note: string | null
            }>(
              `SELECT id::text AS id, variant_id::text AS variant_id, requested_qty, note
               FROM ${S}.stock_issue_items
               WHERE issue_id = :id
               ORDER BY id ASC`,
              { id },
              t,
            )

            const [existingReceipt] = await select<{ id: string }>(
              `SELECT id::text AS id
               FROM ${S}.stock_receipts
               WHERE source_issue_id = :id
                 AND status NOT IN ('REJECTED', 'CANCELLED')
               LIMIT 1`,
              { id },
              t,
            )

            if (!existingReceipt) {
              const receiptCode = await nextTransferReceiptCode(t)
              const receiptCreatedBy = current.created_by
              const receiptSubmittedBy =
                current.submitted_by ?? current.created_by
              const receiptNote = meta.note
                ? `Tự động tạo từ yêu cầu xuất chuyển kho ${meta.issue_code}. ${meta.note}`
                : `Tự động tạo từ yêu cầu xuất chuyển kho ${meta.issue_code}.`

              const [createdReceipt] = await select<{ id: string }>(
                `INSERT INTO ${S}.stock_receipts
                   (receipt_code, supplier_id, source_issue_id, warehouse_id,
                    receipt_type, status, note, created_by, submitted_by, submitted_at)
                 VALUES (:receiptCode, NULL, :sourceIssueId, :warehouseId,
                    'INTERNAL_TRANSFER', 'PENDING_APPROVAL', :note, :createdBy, :submittedBy, NOW())
                 RETURNING id::text AS id`,
                {
                  receiptCode,
                  sourceIssueId: id,
                  warehouseId: meta.destination_warehouse_id,
                  note: receiptNote,
                  createdBy: receiptCreatedBy,
                  submittedBy: receiptSubmittedBy,
                },
                t,
              )
              const receiptId = createdReceipt!.id

              for (const item of issueItems) {
                await exec(
                  `INSERT INTO ${S}.stock_receipt_items
                     (receipt_id, variant_id, source_issue_item_id, requested_qty, unit_cost, note)
                   VALUES (:receiptId, :variantId, :sourceIssueItemId, :requestedQty, NULL, :note)`,
                  {
                    receiptId,
                    variantId: item.variant_id,
                    sourceIssueItemId: item.id,
                    requestedQty: item.requested_qty,
                    note: item.note,
                  },
                  t,
                )
              }

              await exec(
                `INSERT INTO ${S}.audit_logs (actor_id, entity_type, entity_id, action, old_values, new_values)
                 VALUES (:actorId, 'STOCK_RECEIPT', :receiptId, 'CREATE_TRANSFER', NULL, CAST(:newValues AS jsonb))`,
                {
                  actorId,
                  receiptId,
                  newValues: JSON.stringify({
                    receipt_code: receiptCode,
                    source_issue_id: id,
                    source_issue_code: meta.issue_code,
                    status: 'PENDING_APPROVAL',
                  }),
                },
                t,
              )
            }
          }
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
        const current = await lockIssue(t, id, input.version)
        const [countRow] = await select<{ count: number }>(
          `SELECT count(*)::int AS count FROM ${S}.stock_issue_batches WHERE issue_id = :id`,
          { id },
          t,
        )
        assertCanCancel(current.status, countRow?.count ?? 0)
        await exec(
          `UPDATE ${S}.stock_issues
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
        await cancelLinkedReceiptIfUnused(
          t,
          id,
          actorId,
          `Phiếu xuất chuyển kho liên kết (${current.issue_code}) đã bị hủy.`,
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
        const current = await lockIssue(t, id, input.version)
        const detail = (await loadDetail(id, t))!
        const openBatches = detail.batches.filter((b) =>
          ['DRAFT', 'PENDING_REVIEW', 'APPROVED'].includes(b.status),
        )
        assertCanCloseRemaining(
          current.status,
          openBatches.length,
          detail.summary.total_remaining,
        )
        for (const item of detail.items) {
          if (item.remaining_qty > 0) {
            await exec(
              `UPDATE ${S}.stock_issue_items
               SET closed_qty = :closedQty, updated_at = NOW()
               WHERE id = :itemId`,
              { itemId: item.id, closedQty: item.remaining_qty },
              t,
            )
          }
        }
        await exec(
          `UPDATE ${S}.stock_issues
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

    async createBatch(id, input, actorId) {
      return sequelize.transaction(async (t) => {
        const current = await lockIssue(t, id)
        assertCanCreateBatch(current.status)

        if (current.issue_type === 'INTERNAL_TRANSFER') {
          const linkedReceipts = await select<{
            receipt_code: string
            status: string
          }>(
            `SELECT receipt_code, status
             FROM ${S}.stock_receipts
             WHERE source_issue_id = :id
             ORDER BY id DESC`,
            { id },
            t,
          )
          const closedRec = linkedReceipts.find((r) => r.status === 'CLOSED')
          if (closedRec) {
            throw issueErrors.invalidState(
              `Phiếu nhập chuyển kho liên kết (${closedRec.receipt_code}) tại kho đích đã đóng phần còn lại, không thể tạo thêm lô xuất.`,
            )
          }
          const hasActiveRec = linkedReceipts.some((r) =>
            ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PARTIAL', 'COMPLETED'].includes(
              r.status,
            ),
          )
          const terminatedRec = linkedReceipts.find(
            (r) => r.status === 'CANCELLED' || r.status === 'REJECTED',
          )
          if (!hasActiveRec && terminatedRec) {
            throw issueErrors.invalidState(
              `Phiếu nhập chuyển kho liên kết (${terminatedRec.receipt_code}) tại kho đích đã bị hủy hoặc từ chối, không thể tạo thêm lô xuất.`,
            )
          }
        }

        const detail = (await loadDetail(id, t))!
        const itemsById = new Map(detail.items.map((i) => [i.id, i]))
        const seen = new Set<string>()
        for (const line of input.items) {
          if (seen.has(line.issue_item_id)) {
            throw issueErrors.validation(
              'items',
              'Mỗi dòng SKU chỉ được chọn một lần trong lô xuất.',
            )
          }
          seen.add(line.issue_item_id)
          const target = itemsById.get(line.issue_item_id)
          if (!target) {
            throw issueErrors.validation(
              'items',
              'Dòng SKU không thuộc yêu cầu xuất kho này.',
            )
          }
          const available = target.remaining_qty - target.in_progress_qty
          if (line.planned_qty > available) {
            throw issueErrors.validation(
              'items',
              `Số lượng kế hoạch của ${target.sku} (${line.planned_qty}) vượt quá phần còn lại khả dụng (${available}).`,
            )
          }
        }

        const [maxRow] = await select<{ max_no: number }>(
          `SELECT COALESCE(MAX(batch_no), 0)::int AS max_no
           FROM ${S}.stock_issue_batches
           WHERE issue_id = :id`,
          { id },
          t,
        )
        const batchNo = (maxRow?.max_no ?? 0) + 1
        const batchCode = formatIssueBatchCode(current.issue_code, batchNo)

        const [batch] = await select<{ id: string }>(
          `INSERT INTO ${S}.stock_issue_batches
             (issue_id, batch_code, batch_no, status, note, created_by)
           VALUES (:id, :batchCode, :batchNo, 'DRAFT', :note, :actorId)
           RETURNING id::text AS id`,
          { id, batchCode, batchNo, note: input.note, actorId },
          t,
        )
        const batchId = batch!.id
        for (const line of input.items) {
          await exec(
            `INSERT INTO ${S}.issue_batch_items
               (issue_id, batch_id, issue_item_id, planned_qty, note)
             VALUES (:id, :batchId, :issueItemId, :plannedQty, :note)`,
            {
              id,
              batchId,
              issueItemId: line.issue_item_id,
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
        const issue = await lockIssue(t, id)
        assertCanCreateBatch(issue.status)

        const [batch] = await select<{
          id: string
          batch_code: string
          status: StockIssueBatch['status']
          version: number
        }>(
          `SELECT id::text AS id, batch_code, status, version
           FROM ${S}.stock_issue_batches
           WHERE id = :batchId AND issue_id = :id
           FOR UPDATE`,
          { batchId, id },
          t,
        )
        if (!batch) throw issueErrors.batchNotFound()
        if (batch.version !== input.version) throw issueErrors.stale()
        if (batch.status !== 'DRAFT' && batch.status !== 'APPROVED') {
          throw issueErrors.invalidState(
            'Chỉ có thể hoàn tất lô xuất ở trạng thái Bản nháp hoặc Đã duyệt.',
          )
        }

        const batchItems = await select<{
          id: string
          issue_item_id: string
          variant_id: string
          sku: string
          planned_qty: number
        }>(
          `SELECT bi.id::text AS id, bi.issue_item_id::text AS issue_item_id,
                  it.variant_id::text AS variant_id, v.sku, bi.planned_qty
           FROM ${S}.issue_batch_items bi
           JOIN ${S}.stock_issue_items it ON it.id = bi.issue_item_id
           JOIN ${S}.product_variants v ON v.id = it.variant_id
           WHERE bi.batch_id = :batchId
           FOR UPDATE OF bi`,
          { batchId },
          t,
        )
        const byId = new Map(batchItems.map((x) => [x.id, x]))
        if (input.items.length !== batchItems.length) {
          throw issueErrors.validation(
            'items',
            'Cần nhập số lượng thực xuất cho tất cả dòng SKU trong lô.',
          )
        }

        for (const line of input.items) {
          const target = byId.get(line.batch_item_id)
          if (!target) {
            throw issueErrors.validation(
              'items',
              'Dòng SKU không thuộc lô xuất này.',
            )
          }
          if (
            batch.status !== 'APPROVED' &&
            line.actual_qty > target.planned_qty
          ) {
            throw issueErrors.validation(
              'items',
              `Số lượng thực xuất của ${target.sku} (${line.actual_qty}) vượt kế hoạch (${target.planned_qty}). Vui lòng gửi xử lý chênh lệch để quản lý duyệt trước khi hoàn tất.`,
            )
          }

          await exec(
            `UPDATE ${S}.issue_batch_items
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
              { warehouseId: issue.warehouse_id, variantId: target.variant_id },
              t,
            )
            if (!inv || inv.quantity_on_hand < line.actual_qty) {
              throw issueErrors.insufficientStock(
                target.sku,
                inv?.quantity_on_hand ?? 0,
                line.actual_qty,
              )
            }

            const before = inv.quantity_on_hand
            const [updated] = await select<{ after: number; ver: string }>(
              `UPDATE ${S}.inventory
               SET quantity_on_hand = quantity_on_hand - :qty,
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
              { invId: inv.id, qty: line.actual_qty },
              t,
            )

            await exec(
              `INSERT INTO ${S}.stock_movements
                 (warehouse_id, variant_id, movement_type, quantity_change,
                  quantity_before, quantity_after, issue_batch_item_id,
                  stock_version, note, created_by)
               VALUES (:warehouseId, :variantId, 'ISSUE', :delta,
                  :before, :after, :batchItemId,
                  :ver, :note, :actorId)`,
              {
                warehouseId: issue.warehouse_id,
                variantId: target.variant_id,
                delta: -line.actual_qty,
                before,
                after: updated!.after,
                batchItemId: target.id,
                ver: updated!.ver,
                note: `Xuất kho từ lô ${batch.batch_code} (${issue.issue_code})`,
                actorId,
              },
              t,
            )
          }
        }

        await exec(
          `UPDATE ${S}.stock_issue_batches
           SET status = 'COMPLETED',
               note = COALESCE(:note, note),
               issued_by = :actorId,
               issued_at = NOW(),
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
        const nextStatus: IssueStatus = allDone ? 'COMPLETED' : 'PARTIAL'

        await exec(
          `UPDATE ${S}.stock_issues
           SET status = :nextStatus,
               completed_at = CASE WHEN :nextStatus = 'COMPLETED' THEN NOW() ELSE completed_at END,
               version = version + 1,
               updated_at = NOW()
           WHERE id = :id`,
          { id, nextStatus },
          t,
        )

        // Đồng bộ 1-1: mỗi lô xuất chuyển kho hoàn tất tự sinh đúng 1 lô nhập tương ứng (planned_qty = actual_qty)
        if (updatedDetail.issue_type === 'INTERNAL_TRANSFER') {
          const [linkedRec] = await select<{
            id: string
            receipt_code: string
            created_by: string
          }>(
            `SELECT id::text AS id, receipt_code, created_by::text AS created_by
             FROM ${S}.stock_receipts
             WHERE source_issue_id = :id
               AND status NOT IN ('REJECTED', 'CANCELLED', 'CLOSED', 'COMPLETED')
             ORDER BY id DESC
             LIMIT 1`,
            { id },
            t,
          )
          const shippedLines = input.items
            .filter((l) => l.actual_qty > 0)
            .map((l) => ({
              issue_item_id: byId.get(l.batch_item_id)!.issue_item_id,
              actual_qty: l.actual_qty,
            }))

          if (linkedRec && shippedLines.length > 0) {
            const recItems = await select<{
              id: string
              source_issue_item_id: string | null
            }>(
              `SELECT id::text AS id, source_issue_item_id::text AS source_issue_item_id
               FROM ${S}.stock_receipt_items
               WHERE receipt_id = :receiptId AND source_issue_item_id IS NOT NULL`,
              { receiptId: linkedRec.id },
              t,
            )
            const recItemBySource = new Map(
              recItems
                .filter((r) => r.source_issue_item_id)
                .map((r) => [r.source_issue_item_id!, r.id]),
            )
            const matchedLines = shippedLines
              .map((l) => ({
                receipt_item_id: recItemBySource.get(l.issue_item_id),
                planned_qty: l.actual_qty,
              }))
              .filter(
                (l): l is { receipt_item_id: string; planned_qty: number } =>
                  Boolean(l.receipt_item_id),
              )

            if (matchedLines.length > 0) {
              const [maxBatchRow] = await select<{ max_no: number }>(
                `SELECT COALESCE(MAX(batch_no), 0)::int AS max_no
                 FROM ${S}.stock_receipt_batches
                 WHERE receipt_id = :receiptId`,
                { receiptId: linkedRec.id },
                t,
              )
              const nextBatchNo = (maxBatchRow?.max_no ?? 0) + 1
              const recBatchCode = `${linkedRec.receipt_code.replace(/^YCN-/, 'LN-')}-${String(nextBatchNo).padStart(2, '0')}`

              const [createdRecBatch] = await select<{ id: string }>(
                `INSERT INTO ${S}.stock_receipt_batches
                   (receipt_id, batch_code, batch_no, status, note, created_by)
                 VALUES (:receiptId, :batchCode, :batchNo, 'DRAFT', :note, :createdBy)
                 RETURNING id::text AS id`,
                {
                  receiptId: linkedRec.id,
                  batchCode: recBatchCode,
                  batchNo: nextBatchNo,
                  note: `Lô nhập tương ứng lô xuất ${batch.batch_code} (${issue.issue_code}).`,
                  createdBy: linkedRec.created_by,
                },
                t,
              )
              for (const ml of matchedLines) {
                await exec(
                  `INSERT INTO ${S}.receipt_batch_items
                     (receipt_id, batch_id, receipt_item_id, planned_qty, note)
                   VALUES (:receiptId, :batchId, :receiptItemId, :plannedQty, NULL)`,
                  {
                    receiptId: linkedRec.id,
                    batchId: createdRecBatch!.id,
                    receiptItemId: ml.receipt_item_id,
                    plannedQty: ml.planned_qty,
                  },
                  t,
                )
              }
              await exec(
                `INSERT INTO ${S}.audit_logs (actor_id, entity_type, entity_id, action, old_values, new_values)
                 VALUES (:actorId, 'STOCK_RECEIPT', :receiptId, 'SYNC_BATCH', NULL, CAST(:newValues AS jsonb))`,
                {
                  actorId,
                  receiptId: linkedRec.id,
                  newValues: JSON.stringify({
                    receipt_batch_code: recBatchCode,
                    source_issue_batch: batch.batch_code,
                    lines: matchedLines,
                  }),
                },
                t,
              )
            }
          }
        }

        await audit(
          t,
          actorId,
          id,
          'COMPLETE_BATCH',
          { status: issue.status, batch_code: batch.batch_code },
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
        await lockIssue(t, id)
        const [batch] = await select<{
          id: string
          status: StockIssueBatch['status']
          version: number
        }>(
          `SELECT id::text AS id, status, version
           FROM ${S}.stock_issue_batches
           WHERE id = :batchId AND issue_id = :id
           FOR UPDATE`,
          { batchId, id },
          t,
        )
        if (!batch) throw issueErrors.batchNotFound()
        if (batch.version !== input.version) throw issueErrors.stale()
        if (batch.status !== 'DRAFT' && batch.status !== 'REJECTED') {
          throw issueErrors.invalidState(
            'Chỉ có thể ghi nhận số lượng thực xuất khi lô xuất ở trạng thái Bản nháp hoặc Bị từ chối.',
          )
        }

        const existing = await select<{ id: string }>(
          `SELECT id::text AS id FROM ${S}.issue_batch_items WHERE batch_id = :batchId FOR UPDATE`,
          { batchId },
          t,
        )
        const validIds = new Set(existing.map((r) => r.id))

        for (const line of input.items) {
          if (!validIds.has(line.batch_item_id)) {
            throw issueErrors.validation(
              'items',
              'Dòng SKU không thuộc lô xuất này.',
            )
          }
          await exec(
            `UPDATE ${S}.issue_batch_items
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
          `UPDATE ${S}.stock_issue_batches
           SET status = CASE WHEN status = 'REJECTED' THEN 'DRAFT' ELSE status END,
               issued_by = CASE WHEN :hasAnyCount THEN CAST(:actorId AS bigint) ELSE issued_by END,
               issued_at = CASE WHEN :hasAnyCount THEN NOW() ELSE issued_at END,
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
        await lockIssue(t, id)
        const [batch] = await select<{
          id: string
          status: StockIssueBatch['status']
          version: number
        }>(
          `SELECT id::text AS id, status, version
           FROM ${S}.stock_issue_batches
           WHERE id = :batchId AND issue_id = :id
           FOR UPDATE`,
          { batchId, id },
          t,
        )
        if (!batch) throw issueErrors.batchNotFound()
        if (batch.version !== input.version) throw issueErrors.stale()
        if (batch.status !== 'DRAFT') {
          throw issueErrors.invalidState(
            'Chỉ có thể gửi xử lý chênh lệch khi lô xuất ở trạng thái Bản nháp.',
          )
        }

        const items = await select<{
          id: string
          planned_qty: number
          actual_qty: number | null
        }>(
          `SELECT id::text AS id, planned_qty, actual_qty
           FROM ${S}.issue_batch_items
           WHERE batch_id = :batchId`,
          { batchId },
          t,
        )
        if (items.some((i) => i.actual_qty === null)) {
          throw issueErrors.validation(
            'items',
            'Vui lòng ghi nhận đầy đủ số lượng thực xuất cho mọi dòng trước khi gửi xử lý chênh lệch.',
          )
        }
        const diffItems = items.filter((i) => i.actual_qty !== i.planned_qty)
        if (diffItems.length === 0) {
          throw issueErrors.invalidState(
            'Lô xuất không có chênh lệch giữa số kế hoạch và số thực xuất.',
          )
        }

        const [issueTypeRow] = await select<{ issue_type: string }>(
          `SELECT issue_type FROM ${S}.stock_issues WHERE id = :id`,
          { id },
          t,
        )
        if (issueTypeRow?.issue_type === 'DAMAGED_GOODS_DISPOSAL') {
          const overCheck = await select<{
            sku: string
            actual_qty: number
            approved_qty: number | null
            already_issued: number
            other_open_planned: number
          }>(
            `SELECT
               v.sku,
               bi.actual_qty,
               sii.approved_qty,
               COALESCE((
                 SELECT SUM(bi2.actual_qty)
                 FROM ${S}.issue_batch_items bi2
                 JOIN ${S}.stock_issue_batches b2 ON b2.id = bi2.batch_id
                 WHERE bi2.issue_item_id = sii.id AND b2.status = 'COMPLETED'
               ), 0)::int AS already_issued,
               COALESCE((
                 SELECT SUM(bi3.planned_qty)
                 FROM ${S}.issue_batch_items bi3
                 JOIN ${S}.stock_issue_batches b3 ON b3.id = bi3.batch_id
                 WHERE bi3.issue_item_id = sii.id
                   AND b3.id <> :batchId
                   AND b3.status IN ('DRAFT', 'PENDING_REVIEW', 'APPROVED')
               ), 0)::int AS other_open_planned
             FROM ${S}.issue_batch_items bi
             JOIN ${S}.stock_issue_items sii ON sii.id = bi.issue_item_id
             JOIN ${S}.product_variants v ON v.id = sii.variant_id
             WHERE bi.batch_id = :batchId AND bi.actual_qty > bi.planned_qty`,
            { batchId },
            t,
          )
          for (const row of overCheck) {
            if (
              row.approved_qty !== null &&
              row.already_issued + row.other_open_planned + row.actual_qty >
                row.approved_qty
            ) {
              throw issueErrors.validation(
                'items',
                `Chứng từ xuất hủy hàng hỏng không cho phép tăng hạn mức duyệt thông qua chênh lệch (${row.sku}).`,
              )
            }
          }
        }

        await exec(
          `DELETE FROM ${S}.issue_discrepancy_items WHERE batch_id = :batchId`,
          { batchId },
          t,
        )
        await exec(
          `DELETE FROM ${S}.issue_discrepancies WHERE batch_id = :batchId`,
          { batchId },
          t,
        )

        const [disc] = await select<{ id: string }>(
          `INSERT INTO ${S}.issue_discrepancies
             (batch_id, submitted_by, submitted_at, submission_reason)
           VALUES (:batchId, :actorId, NOW(), :reason)
           RETURNING id::text AS id`,
          { batchId, actorId, reason: input.reason },
          t,
        )
        for (const item of diffItems) {
          await exec(
            `INSERT INTO ${S}.issue_discrepancy_items
               (discrepancy_id, batch_id, batch_item_id)
             VALUES (:discId, :batchId, :batchItemId)`,
            { discId: disc!.id, batchId, batchItemId: item.id },
            t,
          )
        }

        await exec(
          `UPDATE ${S}.stock_issue_batches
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
        await lockIssue(t, id)
        const [batch] = await select<{
          id: string
          status: StockIssueBatch['status']
          version: number
        }>(
          `SELECT id::text AS id, status, version
           FROM ${S}.stock_issue_batches
           WHERE id = :batchId AND issue_id = :id
           FOR UPDATE`,
          { batchId, id },
          t,
        )
        if (!batch) throw issueErrors.batchNotFound()
        if (batch.version !== input.version) throw issueErrors.stale()
        if (batch.status !== 'PENDING_REVIEW') {
          throw issueErrors.invalidState(
            'Chỉ có thể xét duyệt chênh lệch khi lô xuất đang ở trạng thái Chờ duyệt chênh lệch.',
          )
        }

        const [disc] = await select<{ id: string; submitted_by: string }>(
          `SELECT id::text AS id, submitted_by::text AS submitted_by
           FROM ${S}.issue_discrepancies
           WHERE batch_id = :batchId
           FOR UPDATE`,
          { batchId },
          t,
        )
        if (!disc) {
          throw issueErrors.invalidState(
            'Không tìm thấy hồ sơ chênh lệch của lô xuất này.',
          )
        }
        if (disc.submitted_by === actorId) {
          throw issueErrors.forbiddenSelfReview()
        }
        if (
          input.decision === 'REJECTED' &&
          (!input.note || !input.note.trim())
        ) {
          throw issueErrors.validation(
            'note',
            'Vui lòng nhập lý do từ chối.',
            'required',
          )
        }

        await exec(
          `UPDATE ${S}.issue_discrepancies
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
          const [issueTypeRow] = await select<{ issue_type: string }>(
            `SELECT issue_type FROM ${S}.stock_issues WHERE id = :id`,
            { id },
            t,
          )
          const discItems = await select<{
            disc_item_id: string
            issue_item_id: string
            sku: string
            planned_qty: number
            actual_qty: number | null
            approved_qty: number | null
            already_issued: number
            other_open_planned: number
          }>(
            `SELECT
               di.id::text AS disc_item_id,
               bi.issue_item_id::text AS issue_item_id,
               v.sku,
               bi.planned_qty,
               bi.actual_qty,
               sii.approved_qty,
               COALESCE((
                 SELECT SUM(bi2.actual_qty)
                 FROM ${S}.issue_batch_items bi2
                 JOIN ${S}.stock_issue_batches b2 ON b2.id = bi2.batch_id
                 WHERE bi2.issue_item_id = sii.id AND b2.status = 'COMPLETED'
               ), 0)::int AS already_issued,
               COALESCE((
                 SELECT SUM(bi3.planned_qty)
                 FROM ${S}.issue_batch_items bi3
                 JOIN ${S}.stock_issue_batches b3 ON b3.id = bi3.batch_id
                 WHERE bi3.issue_item_id = sii.id
                   AND b3.id <> :batchId
                   AND b3.status IN ('DRAFT', 'PENDING_REVIEW', 'APPROVED')
               ), 0)::int AS other_open_planned
             FROM ${S}.issue_discrepancy_items di
             JOIN ${S}.issue_batch_items bi ON bi.id = di.batch_item_id
             JOIN ${S}.stock_issue_items sii ON sii.id = bi.issue_item_id
             JOIN ${S}.product_variants v ON v.id = sii.variant_id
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
                item.already_issued + item.other_open_planned + item.actual_qty
              if (neededApproved > item.approved_qty) {
                if (issueTypeRow?.issue_type === 'DAMAGED_GOODS_DISPOSAL') {
                  throw issueErrors.validation(
                    'items',
                    `Chứng từ xuất hủy hàng hỏng không cho phép tăng hạn mức duyệt thông qua chênh lệch (${item.sku}).`,
                  )
                }
                await exec(
                  `UPDATE ${S}.stock_issue_items
                   SET approved_qty = :nextApproved, updated_at = NOW()
                   WHERE id = :issueItemId`,
                  {
                    issueItemId: item.issue_item_id,
                    nextApproved: neededApproved,
                  },
                  t,
                )
                await exec(
                  `UPDATE ${S}.issue_discrepancy_items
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
          `UPDATE ${S}.stock_issue_batches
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
        await lockIssue(t, id)
        const [batch] = await select<{
          id: string
          status: StockIssueBatch['status']
          version: number
        }>(
          `SELECT id::text AS id, status, version
           FROM ${S}.stock_issue_batches
           WHERE id = :batchId AND issue_id = :id
           FOR UPDATE`,
          { batchId, id },
          t,
        )
        if (!batch) throw issueErrors.batchNotFound()
        if (batch.version !== input.version) throw issueErrors.stale()
        if (batch.status === 'COMPLETED' || batch.status === 'CANCELLED') {
          throw issueErrors.invalidState(
            'Không thể hủy lô xuất đã hoàn thành hoặc đã hủy.',
          )
        }

        await exec(
          `UPDATE ${S}.stock_issue_batches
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
  ): Promise<StockIssueBatchDetail | null> {
    const issue = await loadDetail(id, t)
    if (!issue) return null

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
         b.issued_by::text AS issued_by,
         COALESCE(ui.display_name, ui.username) AS issued_by_name,
         ${ISO_OPT('b.issued_at')} AS issued_at,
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
       FROM ${S}.stock_issue_batches b
       JOIN ${S}.users uc ON uc.id = b.created_by
       LEFT JOIN ${S}.users ui ON ui.id = b.issued_by
       LEFT JOIN ${S}.users uco ON uco.id = b.completed_by
       LEFT JOIN ${S}.users ux ON ux.id = b.cancelled_by
       WHERE b.id = :batchId AND b.issue_id = :id`,
      { batchId, id },
      t,
    )
    if (!batchRow) return null

    const rawItems = await select<{
      id: string
      issue_item_id: string
      planned_qty: number
      actual_qty: number | null
      counted_by_name: string | null
      counted_at: string | null
      note: string | null
    }>(
      `SELECT
         bi.id::text AS id,
         bi.issue_item_id::text AS issue_item_id,
         bi.planned_qty,
         bi.actual_qty,
         COALESCE(u.display_name, u.username) AS counted_by_name,
         ${ISO_OPT('bi.counted_at')} AS counted_at,
         bi.note
       FROM ${S}.issue_batch_items bi
       LEFT JOIN ${S}.users u ON u.id = bi.counted_by
       WHERE bi.batch_id = :batchId
       ORDER BY bi.id ASC`,
      { batchId },
      t,
    )

    const issueItemsById = new Map(issue.items.map((i) => [i.id, i]))
    const items: IssueBatchDetailItem[] = rawItems.map((bi) => {
      const parent = issueItemsById.get(bi.issue_item_id)!
      const available =
        batchRow.status === 'COMPLETED' || batchRow.status === 'CANCELLED'
          ? Math.max(0, parent.remaining_qty - parent.in_progress_qty)
          : Math.max(
              0,
              parent.remaining_qty - parent.in_progress_qty + bi.planned_qty,
            )
      return {
        id: bi.id,
        issue_item_id: bi.issue_item_id,
        variant_id: parent.variant_id,
        sku: parent.sku,
        product_title: parent.product_title,
        product_slug: parent.product_slug,
        format: parent.format,
        approved_qty: parent.approved_qty ?? parent.requested_qty,
        issue_issued_qty: parent.issued_qty,
        issue_remaining_qty: parent.remaining_qty,
        available_qty: available,
        available_stock: parent.available_stock,
        planned_qty: bi.planned_qty,
        actual_qty: bi.actual_qty,
        counted_by_name: bi.counted_by_name,
        counted_at: bi.counted_at,
        plan_note: parent.note,
        note: bi.note,
      }
    })

    const [disc] = await select<Omit<IssueBatchDiscrepancy, 'items'>>(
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
       FROM ${S}.issue_discrepancies d
       JOIN ${S}.users us ON us.id = d.submitted_by
       LEFT JOIN ${S}.users ur ON ur.id = d.reviewed_by
       WHERE d.batch_id = :batchId`,
      { batchId },
      t,
    )

    let discrepancy: IssueBatchDiscrepancy | null = null
    if (disc) {
      const discItems = await select<IssueBatchDiscrepancyItem>(
        `SELECT
           di.id::text AS id,
           di.batch_item_id::text AS batch_item_id,
           it.variant_id::text AS variant_id,
           v.sku,
           p.title AS product_title,
           p.slug AS product_slug,
           bi.planned_qty,
           bi.actual_qty,
           di.approved_qty_before,
           di.approved_qty_after,
           di.note
         FROM ${S}.issue_discrepancy_items di
         JOIN ${S}.issue_batch_items bi ON bi.id = di.batch_item_id
         JOIN ${S}.stock_issue_items it ON it.id = bi.issue_item_id
         JOIN ${S}.product_variants v ON v.id = it.variant_id
         JOIN ${S}.products p ON p.id = v.product_id
         WHERE di.discrepancy_id = :discId
         ORDER BY di.id ASC`,
        { discId: disc.id },
        t,
      )
      discrepancy = { ...disc, items: discItems }
    }

    const movements = issue.movements.filter((m) => m.batch_id === batchId)
    const countedLines = items.filter((i) => i.actual_qty !== null).length
    const discrepancyLines = items.filter(
      (i) => i.actual_qty !== null && i.actual_qty !== i.planned_qty,
    ).length

    return {
      ...batchRow,
      issue: {
        id: issue.id,
        issue_code: issue.issue_code,
        issue_type: issue.issue_type,
        status: issue.status,
        warehouse_id: issue.warehouse_id,
        warehouse_code: issue.warehouse_code,
        warehouse_name: issue.warehouse_name,
        destination_warehouse_id: issue.destination_warehouse_id,
        destination_warehouse_code: issue.destination_warehouse_code,
        destination_warehouse_name: issue.destination_warehouse_name,
        recipient: issue.recipient,
        purpose: issue.purpose,
        disposal_reason: issue.disposal_reason,
        created_by_name: issue.created_by_name,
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
