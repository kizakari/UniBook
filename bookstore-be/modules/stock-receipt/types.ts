// DTO cho Yêu cầu nhập kho (unibook.stock_receipts, stock_receipt_items, stock_receipt_batches).

export const RECEIPT_TYPES = ['SUPPLIER', 'INTERNAL_TRANSFER'] as const
export type ReceiptType = (typeof RECEIPT_TYPES)[number]

export const RECEIPT_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'PARTIAL',
  'COMPLETED',
  'CLOSED',
  'CANCELLED',
] as const
export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number]

export const BATCH_STATUSES = [
  'DRAFT',
  'PENDING_REVIEW',
  'APPROVED',
  'REJECTED',
  'COMPLETED',
  'CANCELLED',
] as const
export type BatchStatus = (typeof BATCH_STATUSES)[number]

export const REVIEW_DECISIONS = ['APPROVED', 'REJECTED'] as const
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number]

export interface StockReceiptSummary {
  id: string
  receipt_code: string
  receipt_type: ReceiptType
  warehouse_id: string
  warehouse_code: string
  warehouse_name: string
  supplier_id: string | null
  supplier_code: string | null
  supplier_name: string | null
  source_issue_id: string | null
  source_issue_code: string | null
  source_warehouse_code: string | null
  source_warehouse_name: string | null
  status: ReceiptStatus
  note: string | null
  created_by: string
  created_by_name: string
  version: number
  created_at: string
  updated_at: string
}

export interface StockReceiptItem {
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
  closed_qty: number
  remaining_qty: number
  unit_cost: number | null
  note: string | null
}

export interface StockReceiptBatchItem {
  id: string
  receipt_item_id: string
  variant_id: string
  sku: string
  product_title: string
  planned_qty: number
  actual_qty: number | null
  note: string | null
}

export interface StockReceiptBatch {
  id: string
  batch_code: string
  batch_no: number
  status: BatchStatus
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
  total_planned_qty: number
  total_actual_qty: number
  items: StockReceiptBatchItem[]
}

export interface StockReceiptMovement {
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

export interface StockReceiptDetail extends StockReceiptSummary {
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
  summary: {
    total_requested: number
    total_approved: number
    total_received: number
    total_in_progress: number
    total_closed: number
    total_remaining: number
    source_issued?: number
    in_transit?: number
    source_unissued?: number
  }
  items: StockReceiptItem[]
  batches: StockReceiptBatch[]
  movements: StockReceiptMovement[]
}

export interface PhysicalVariantOption {
  variant_id: string
  sku: string
  product_title: string
  product_slug: string
  format: string
  price: number
}

export interface StockReceiptListQuery {
  keyword?: string
  warehouse_id?: string
  receipt_type?: ReceiptType
  supplier_id?: string
  status?: ReceiptStatus
  from?: string
  to?: string
  page: number
  limit: number
  allowed_warehouse_ids?: string[]
}

export interface StockReceiptLineInput {
  variant_id: string
  requested_qty: number
  unit_cost: number | null
  note: string | null
}

export interface EligibleTransferIssueItem {
  issue_item_id: string
  variant_id: string
  sku: string
  product_title: string
  product_slug: string
  format: string
  actual_issued_qty: number
}

export interface EligibleTransferIssue {
  id: string
  issue_code: string
  status: 'COMPLETED' | 'CLOSED'
  warehouse_id: string
  warehouse_code: string
  warehouse_name: string
  destination_warehouse_id: string
  destination_warehouse_code: string
  destination_warehouse_name: string
  completed_at: string | null
  items: EligibleTransferIssueItem[]
}

export interface CreateStockReceiptInput {
  receipt_type: ReceiptType
  warehouse_id: string
  supplier_id: string | null
  source_issue_id: string | null
  source_warehouse_id?: string | null
  note: string | null
  items: StockReceiptLineInput[]
}

export interface UpdateStockReceiptInput {
  version: number
  warehouse_id?: string
  supplier_id?: string | null
  note?: string | null
  items?: StockReceiptLineInput[]
}

export interface ReviewStockReceiptInput {
  version: number
  decision: ReviewDecision
  note: string | null
}

export interface CancelStockReceiptInput {
  version: number
  reason: string
}

export interface CloseStockReceiptInput {
  version: number
  reason: string
}

export interface CreateBatchInput {
  note: string | null
  items: { receipt_item_id: string; planned_qty: number; note: string | null }[]
}

export interface CompleteBatchInput {
  version: number
  note: string | null
  items: { batch_item_id: string; actual_qty: number; note: string | null }[]
}

export interface SaveBatchCountsInput {
  version: number
  items: {
    batch_item_id: string
    actual_qty: number | null
    note: string | null
  }[]
}

export interface SubmitDiscrepancyInput {
  version: number
  reason: string
}

export interface ReviewDiscrepancyInput {
  version: number
  decision: ReviewDecision
  note: string | null
}

export interface CancelBatchInput {
  version: number
  reason: string
}

export interface BatchDetailItem {
  id: string
  receipt_item_id: string
  variant_id: string
  sku: string
  product_title: string
  product_slug: string
  format: string
  approved_qty: number
  receipt_received_qty: number
  receipt_remaining_qty: number
  available_qty: number
  planned_qty: number
  actual_qty: number | null
  counted_by_name: string | null
  counted_at: string | null
  plan_note: string | null
  note: string | null
}

export interface BatchDiscrepancyItem {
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

export interface BatchDiscrepancy {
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
  items: BatchDiscrepancyItem[]
}

export interface StockReceiptBatchDetail {
  id: string
  batch_code: string
  batch_no: number
  status: BatchStatus
  note: string | null
  created_by: string
  created_by_name: string
  received_by: string | null
  received_by_name: string | null
  received_at: string | null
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
  receipt: {
    id: string
    receipt_code: string
    receipt_type: ReceiptType
    status: ReceiptStatus
    warehouse_id: string
    warehouse_code: string
    warehouse_name: string
    supplier_id: string | null
    supplier_code: string | null
    supplier_name: string | null
    source_issue_id?: string | null
    source_issue_code?: string | null
    source_warehouse_code?: string | null
    source_warehouse_name?: string | null
    source_total_issued?: number
    created_by_name: string
  }
  summary: {
    total_planned: number
    total_actual: number
    counted_lines: number
    total_lines: number
    discrepancy_lines: number
  }
  items: BatchDetailItem[]
  discrepancy: BatchDiscrepancy | null
  movements: StockReceiptMovement[]
}
