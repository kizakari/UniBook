// Stocktake, StocktakeItem, StocktakeDetail theo API_Specification (DTO Reference),
// thêm các trường hiển thị (mã kho, tên người thao tác, SKU, số dòng chênh lệch...).

export const STOCKTAKE_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
] as const
export type StocktakeStatus = (typeof STOCKTAKE_STATUSES)[number]

export const STOCKTAKE_SCOPES = ['FULL', 'PARTIAL'] as const
export type StocktakeScope = (typeof STOCKTAKE_SCOPES)[number]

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
  // Hiển thị
  warehouse_code: string
  warehouse_name: string
  created_by_name: string
  submitted_by_name: string | null
  reviewed_by_name: string | null
  cancelled_by_name: string | null
  item_count: number
  counted_count: number
  /** Số dòng đã đếm có chênh lệch khác 0. */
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
  created_at: string
  updated_at: string
  /** counted_qty - snapshot_qty; null nếu chưa đếm (API-036). */
  discrepancy_qty: number | null
  // Hiển thị
  sku: string
  title: string
  format: string
  counted_by_name: string | null
}

/** Đề xuất điều chỉnh lập từ phiếu kiểm kê này. */
export interface LinkedAdjustment {
  id: string
  adjustment_code: string
  status: string
}

export interface StocktakeDetail extends Stocktake {
  items: StocktakeItem[]
  adjustments: LinkedAdjustment[]
}

export interface StocktakeCreateInput {
  warehouse_id: string
  scope: StocktakeScope
  variant_ids: string[] | null
  note: string | null
}

export interface StocktakeUpdateInput {
  version: number
  scope?: StocktakeScope
  variant_ids?: string[]
  note?: string | null
}

export interface CountInput {
  variant_id: string
  /** null = xóa số đã đếm. */
  counted_qty: number | null
  note?: string | null
}

export interface StocktakeListQuery {
  warehouse_id?: string
  allowed_warehouse_ids?: string[]
  status?: StocktakeStatus
  page: number
  limit: number
}
