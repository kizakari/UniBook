// DTO cho Yêu cầu xuất kho (unibook.stock_issues, stock_issue_items, stock_issue_batches).

export const ISSUE_TYPES = [
  'INTERNAL_ALLOCATION',
  'INTERNAL_TRANSFER',
  'DAMAGED_GOODS_DISPOSAL',
] as const
export type IssueType = (typeof ISSUE_TYPES)[number]

export const ISSUE_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'PARTIAL',
  'COMPLETED',
  'CLOSED',
  'CANCELLED',
] as const
export type IssueStatus = (typeof ISSUE_STATUSES)[number]

export const ISSUE_BATCH_STATUSES = [
  'DRAFT',
  'PENDING_REVIEW',
  'APPROVED',
  'REJECTED',
  'COMPLETED',
  'CANCELLED',
] as const
export type IssueBatchStatus = (typeof ISSUE_BATCH_STATUSES)[number]

export const REVIEW_DECISIONS = ['APPROVED', 'REJECTED'] as const
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number]

export interface StockIssueSummary {
  id: string
  issue_code: string
  issue_type: IssueType
  warehouse_id: string
  warehouse_code: string
  warehouse_name: string
  destination_warehouse_id: string | null
  destination_warehouse_code: string | null
  destination_warehouse_name: string | null
  recipient: string | null
  purpose: string | null
  disposal_reason: string | null
  status: IssueStatus
  note: string | null
  created_by: string
  created_by_name: string
  version: number
  created_at: string
  updated_at: string
}

export interface StockIssueItem {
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
  closed_qty: number
  remaining_qty: number
  note: string | null
}

export interface StockIssueBatchItem {
  id: string
  issue_item_id: string
  variant_id: string
  sku: string
  product_title: string
  planned_qty: number
  actual_qty: number | null
  note: string | null
}

export interface StockIssueBatch {
  id: string
  batch_code: string
  batch_no: number
  status: IssueBatchStatus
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
  total_planned_qty: number
  total_actual_qty: number
  items: StockIssueBatchItem[]
}

export interface StockIssueMovement {
  id: string
  batch_id: string
  batch_code: string
  variant_id: string
  sku: string
  product_title: string
  quantity_change: number
  quantity_before: number
  quantity_after: number
  created_by_name: string
  note: string | null
  created_at: string
}

export interface StockIssueDetail extends StockIssueSummary {
  submitted_by: string | null
  submitted_by_name: string | null
  submitted_at: string | null
  reviewed_by: string | null
  reviewed_by_name: string | null
  reviewed_at: string | null
  review_decision: ReviewDecision | null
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
  linked_receipt: {
    id: string
    receipt_code: string
    status: string
    total_received?: number
    in_transit_qty?: number
  } | null
  summary: {
    total_requested: number
    total_approved: number
    total_issued: number
    total_in_progress: number
    total_closed: number
    total_remaining: number
    in_transit?: number
  }
  items: StockIssueItem[]
  batches: StockIssueBatch[]
  movements: StockIssueMovement[]
}

export interface StockIssueListQuery {
  keyword?: string
  warehouse_id?: string
  issue_type?: IssueType
  destination_warehouse_id?: string
  status?: IssueStatus
  from?: string
  to?: string
  page: number
  limit: number
  allowed_warehouse_ids?: string[]
}

export interface StockIssueLineInput {
  variant_id: string
  requested_qty: number
  note: string | null
}

export interface CreateStockIssueInput {
  issue_type: IssueType
  warehouse_id: string
  destination_warehouse_id: string | null
  recipient: string | null
  purpose: string | null
  disposal_reason: string | null
  note: string | null
  items: StockIssueLineInput[]
}

export interface UpdateStockIssueInput {
  version: number
  warehouse_id?: string
  destination_warehouse_id?: string | null
  recipient?: string | null
  purpose?: string | null
  disposal_reason?: string | null
  note?: string | null
  items?: StockIssueLineInput[]
}

export interface ReviewStockIssueInput {
  version: number
  decision: ReviewDecision
  note: string | null
}

export interface CancelStockIssueInput {
  version: number
  reason: string
}

export interface CloseStockIssueInput {
  version: number
  reason: string
}

export interface CreateIssueBatchInput {
  note: string | null
  items: { issue_item_id: string; planned_qty: number; note: string | null }[]
}

export interface CompleteIssueBatchInput {
  version: number
  note: string | null
  items: { batch_item_id: string; actual_qty: number; note: string | null }[]
}

export interface SaveIssueBatchCountsInput {
  version: number
  items: {
    batch_item_id: string
    actual_qty: number | null
    note: string | null
  }[]
}

export interface SubmitIssueDiscrepancyInput {
  version: number
  reason: string
}

export interface ReviewIssueDiscrepancyInput {
  version: number
  decision: ReviewDecision
  note: string | null
}

export interface CancelIssueBatchInput {
  version: number
  reason: string
}

export interface IssueBatchDetailItem {
  id: string
  issue_item_id: string
  variant_id: string
  sku: string
  product_title: string
  product_slug: string
  format: string
  approved_qty: number
  issue_issued_qty: number
  issue_remaining_qty: number
  available_qty: number
  available_stock: number
  planned_qty: number
  actual_qty: number | null
  counted_by_name: string | null
  counted_at: string | null
  plan_note: string | null
  note: string | null
}

export interface IssueBatchDiscrepancyItem {
  id: string
  batch_item_id: string
  variant_id: string
  sku: string
  product_title: string
  product_slug: string
  planned_qty: number
  actual_qty: number | null
  approved_qty_before: number | null
  approved_qty_after: number | null
  note: string | null
}

export interface IssueBatchDiscrepancy {
  id: string
  submitted_by: string
  submitted_by_name: string
  submitted_at: string
  submission_reason: string
  review_decision: ReviewDecision | null
  reviewed_by: string | null
  reviewed_by_name: string | null
  reviewed_at: string | null
  review_note: string | null
  items: IssueBatchDiscrepancyItem[]
}

export interface StockIssueBatchDetail {
  id: string
  batch_code: string
  batch_no: number
  status: IssueBatchStatus
  note: string | null
  created_by: string
  created_by_name: string
  issued_by: string | null
  issued_by_name: string | null
  issued_at: string | null
  completed_by: string | null
  completed_by_name: string | null
  completed_at: string | null
  cancelled_by: string | null
  cancelled_by_name: string | null
  cancelled_at: string | null
  cancellation_reason: string | null
  version: number
  created_at: string
  updated_at: string
  issue: {
    id: string
    issue_code: string
    issue_type: IssueType
    status: IssueStatus
    warehouse_id: string
    warehouse_code: string
    warehouse_name: string
    destination_warehouse_id: string | null
    destination_warehouse_code: string | null
    destination_warehouse_name: string | null
    recipient: string | null
    purpose: string | null
    disposal_reason: string | null
    created_by_name: string
  }
  summary: {
    total_planned: number
    total_actual: number
    counted_lines: number
    total_lines: number
    discrepancy_lines: number
  }
  items: IssueBatchDetailItem[]
  discrepancy: IssueBatchDiscrepancy | null
  movements: StockIssueMovement[]
}

export type TransferReconciliationStatus =
  'NOT_ISSUED' | 'IN_TRANSIT' | 'MATCHED' | 'CLOSED_SHORTAGE'

export interface TransferTrackingItem {
  issue_item_id: string
  variant_id: string
  sku: string
  product_title: string
  product_slug: string
  format: string
  requested_qty: number
  approved_qty: number | null
  issued_qty: number
  received_qty: number
  in_transit_qty: number
  closed_shortage_qty: number
  reconciliation_status: TransferReconciliationStatus
}

export interface TransferTrackingBatchSummary {
  id: string
  batch_code: string
  batch_no: number
  status: string
  created_by_name: string
  created_at: string
  completed_at: string | null
  total_planned: number
  total_actual: number
}

export interface TransferTrackingDetail {
  issue: {
    id: string
    issue_code: string
    status: IssueStatus
    warehouse_id: string
    warehouse_code: string
    warehouse_name: string
    destination_warehouse_id: string | null
    destination_warehouse_code: string | null
    destination_warehouse_name: string | null
    created_by_name: string
    created_at: string
    updated_at: string
    submitted_by_name: string | null
    submitted_at: string | null
    reviewed_by_name: string | null
    reviewed_at: string | null
    completed_at: string | null
    closed_at: string | null
    batches: TransferTrackingBatchSummary[]
  }
  receipt: {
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
    batches: TransferTrackingBatchSummary[]
  } | null
  summary: {
    total_requested: number
    total_approved: number
    total_issued: number
    total_received: number
    total_in_transit: number
    total_closed_shortage: number
  }
  items: TransferTrackingItem[]
}
