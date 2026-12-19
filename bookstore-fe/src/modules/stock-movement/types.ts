// Movement theo API_Specification (API-044, API-045), backend: bookstore-be/modules/stock-movement.

export const MOVEMENT_TYPES = ['RECEIPT', 'ISSUE', 'ADJUSTMENT'] as const
export type MovementType = (typeof MOVEMENT_TYPES)[number]

export const MOVEMENT_TYPE_LABELS: Record<MovementType, string> = {
  RECEIPT: 'Nhập kho',
  ISSUE: 'Xuất kho',
  ADJUSTMENT: 'Điều chỉnh',
}

export interface Movement {
  id: string
  warehouse_id: string
  variant_id: string
  movement_type: MovementType
  quantity_change: number
  quantity_before: number
  quantity_after: number
  receipt_batch_item_id: string | null
  issue_batch_item_id: string | null
  adjustment_item_id: string | null
  stock_version: string
  note: string | null
  created_by: string
  created_at: string
  created_by_name: string
  sku: string
  title: string
  format: string
  warehouse_code: string
  warehouse_name: string
  /** Chứng từ gốc: phiếu nhập, phiếu xuất hoặc đề xuất điều chỉnh. */
  source_id: string
  source_code: string
}

export interface MovementListQuery {
  warehouse_id?: string
  sku?: string
  movement_type?: MovementType
  /** YYYY-MM-DD */
  from?: string
  to?: string
  page: number
  limit: number
}
