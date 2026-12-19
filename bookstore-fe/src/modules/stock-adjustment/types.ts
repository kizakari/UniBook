// Adjustment / AdjustmentDetail theo API_Specification (API-039…043, 048, 049),
// backend: bookstore-be/modules/stock-adjustment.
import type { Movement } from '../stock-movement/types'

export const ADJUSTMENT_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
] as const
export type AdjustmentStatus = (typeof ADJUSTMENT_STATUSES)[number]

export const ADJUSTMENT_STATUS_LABELS: Record<AdjustmentStatus, string> = {
  DRAFT: 'Bản nháp',
  PENDING_APPROVAL: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Bị từ chối',
  CANCELLED: 'Đã hủy',
}

/** Danh mục tạm theo thiết kế Stitch WH-09; database chưa chốt danh mục mã lý do. */
export const REASON_CODES = [
  'STOCKTAKE_VARIANCE',
  'COUNTING_CORRECTION',
  'DAMAGED_GOODS',
  'FOUND_STOCK',
] as const
export type ReasonCode = (typeof REASON_CODES)[number]

export const REASON_LABELS: Record<ReasonCode, string> = {
  STOCKTAKE_VARIANCE: 'Chênh lệch sau kiểm kê',
  COUNTING_CORRECTION: 'Hiệu chỉnh sai lệch số liệu',
  DAMAGED_GOODS: 'Hàng hư hỏng / ẩm mốc',
  FOUND_STOCK: 'Phát hiện hàng thừa chưa ghi nhận',
}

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
  sku: string
  title: string
  format: string
}

export interface AdjustmentDetail extends Adjustment {
  items: AdjustmentItem[]
  movements: Movement[]
}

export interface AdjustmentItemInput {
  variant_id: string
  delta: number
  note?: string | null
}

export interface AdjustmentCreateInput {
  warehouse_id: string
  stocktake_id?: string | null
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
  status?: AdjustmentStatus
  page: number
  limit: number
}

export type ReviewDecision = 'APPROVED' | 'REJECTED'

/** Trạng thái cho phép thao tác, giống bookstore-be/modules/stock-adjustment/rules.ts. */
export const canEdit = (s: AdjustmentStatus) => s === 'DRAFT'
export const canSubmit = (s: AdjustmentStatus) => s === 'DRAFT'
export const canReview = (s: AdjustmentStatus) => s === 'PENDING_APPROVAL'
export const canCancel = (s: AdjustmentStatus) =>
  s === 'DRAFT' || s === 'REJECTED'

/** Người lập hoặc người gửi duyệt không được tự duyệt. */
export const isOwnAdjustment = (a: Adjustment, userId: string) =>
  a.created_by === userId || a.submitted_by === userId
