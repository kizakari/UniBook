// Adjustment, AdjustmentItem, AdjustmentDetail theo API_Specification (DTO Reference),
// thêm các trường hiển thị (mã kho, tên người thao tác, SKU...).
import type { MovementView } from '../stock-movement/types.js'

export const ADJUSTMENT_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
] as const
export type AdjustmentStatus = (typeof ADJUSTMENT_STATUSES)[number]

/**
 * Mã lý do điều chỉnh. Database chưa chốt danh mục (database.sql ghi "pending enum"),
 * nên tạm dùng danh mục trong thiết kế Stitch WH-09.
 */
export const REASON_CODES = [
  'STOCKTAKE_VARIANCE',
  'COUNTING_CORRECTION',
  'DAMAGED_GOODS',
  'FOUND_STOCK',
] as const
export type ReasonCode = (typeof REASON_CODES)[number]

export interface Adjustment {
  id: string
  adjustment_code: string
  warehouse_id: string
  stocktake_id: string | null
  status: AdjustmentStatus
  reason_code: string
  reason: string
  created_by: string
  submitted_by: string | null
  submitted_at: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  review_note: string | null
  cancelled_by: string | null
  cancelled_at: string | null
  cancellation_reason: string | null
  version: number
  created_at: string
  updated_at: string
  // Hiển thị
  warehouse_code: string
  warehouse_name: string
  stocktake_code: string | null
  created_by_name: string
  submitted_by_name: string | null
  reviewed_by_name: string | null
  cancelled_by_name: string | null
  item_count: number
  increase_count: number
  decrease_count: number
}

export interface AdjustmentItem {
  id: string
  adjustment_id: string
  variant_id: string
  stocktake_item_id: string | null
  delta: number
  snapshot_qty: number
  snapshot_stock_version: string
  snapshot_at: string
  note: string | null
  created_at: string
  updated_at: string
  // Hiển thị
  sku: string
  title: string
  format: string
}

export interface AdjustmentDetail extends Adjustment {
  items: AdjustmentItem[]
  movements: MovementView[]
}

export interface AdjustmentItemInput {
  variant_id: string
  delta: number
  note: string | null
}

export interface AdjustmentCreateInput {
  warehouse_id: string
  stocktake_id: string | null
  reason_code: ReasonCode
  reason: string
  items: AdjustmentItemInput[]
}

export interface AdjustmentUpdateInput {
  version: number
  reason_code?: ReasonCode
  reason?: string
  items?: AdjustmentItemInput[]
}

export interface AdjustmentListQuery {
  warehouse_id?: string
  allowed_warehouse_ids?: string[]
  status?: AdjustmentStatus
  page: number
  limit: number
}

export type ReviewDecision = 'APPROVED' | 'REJECTED'
