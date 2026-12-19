// Stocktake / StocktakeDetail theo API_Specification (API-033…038, 046, 047),
// backend: bookstore-be/modules/stocktake.
import {
  ADJUSTMENT_STATUS_LABELS,
  type AdjustmentStatus,
} from '../stock-adjustment/types'

export const STOCKTAKE_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
] as const
export type StocktakeStatus = (typeof STOCKTAKE_STATUSES)[number]

/** Cùng vòng đời và nhãn với đề xuất điều chỉnh. */
export const STOCKTAKE_STATUS_LABELS: Record<StocktakeStatus, string> =
  ADJUSTMENT_STATUS_LABELS satisfies Record<AdjustmentStatus, string>

export type StocktakeScope = 'FULL' | 'PARTIAL'
export const SCOPE_LABELS: Record<StocktakeScope, string> = {
  FULL: 'Toàn kho',
  PARTIAL: 'Theo SKU',
}

export interface Stocktake {
  id: string
  stocktake_code: string
  warehouse_id: string
  scope: StocktakeScope
  status: StocktakeStatus
  snapshot_at: string | null
  note: string | null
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
  created_by_name: string
  submitted_by_name: string | null
  reviewed_by_name: string | null
  cancelled_by_name: string | null
  item_count: number
  counted_count: number
  discrepancy_count: number
  shortage_count: number
  surplus_count: number
}

export interface StocktakeItem {
  id: string
  stocktake_id: string
  variant_id: string
  snapshot_qty: number
  counted_qty: number | null
  snapshot_stock_version: string
  counted_by: string | null
  counted_at: string | null
  note: string | null
  discrepancy_qty: number | null
  sku: string
  title: string
  format: string
  counted_by_name: string | null
}

export interface LinkedAdjustment {
  id: string
  adjustment_code: string
  status: AdjustmentStatus
}

export interface StocktakeDetail extends Stocktake {
  items: StocktakeItem[]
  adjustments: LinkedAdjustment[]
}

export interface StocktakeListQuery {
  warehouse_id?: string
  status?: StocktakeStatus
  page: number
  limit: number
}

export interface StocktakeCreateInput {
  warehouse_id: string
  scope: StocktakeScope
  variant_ids?: string[]
  note?: string | null
}

export interface StocktakeUpdateInput {
  version: number
  scope?: StocktakeScope
  variant_ids?: string[]
  note?: string | null
}

export interface CountInput {
  variant_id: string
  counted_qty: number | null
  note?: string | null
}

export const canEditStocktake = (s: StocktakeStatus) => s === 'DRAFT'
export const canReviewStocktake = (s: StocktakeStatus) =>
  s === 'PENDING_APPROVAL'
export const canCancelStocktake = (s: StocktakeStatus) =>
  s === 'DRAFT' || s === 'REJECTED'

/** Người lập hoặc người gửi duyệt không được tự duyệt. */
export const isOwnStocktake = (
  s: Pick<Stocktake, 'created_by' | 'submitted_by'>,
  userId: string,
) => s.created_by === userId || s.submitted_by === userId

/** Đề xuất điều chỉnh đang xử lý hoặc đã duyệt từ phiếu này (chặn lập thêm). */
export const activeAdjustment = (d: StocktakeDetail) =>
  d.adjustments.find((a) =>
    ['DRAFT', 'PENDING_APPROVAL', 'APPROVED'].includes(a.status),
  )
