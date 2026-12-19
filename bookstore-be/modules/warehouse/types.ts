// DTO Warehouse theo API_Specification §3 và bảng `warehouses` (database.sql).

export const WAREHOUSE_STATUSES = ['ACTIVE', 'INACTIVE'] as const
export type WarehouseStatus = (typeof WAREHOUSE_STATUSES)[number]

export const WAREHOUSE_TYPES = [
  'GENERAL',
  'CENTRAL',
  'BRANCH',
  'FULFILLMENT',
  'RETURN',
] as const
export type WarehouseType = (typeof WAREHOUSE_TYPES)[number]

export interface Warehouse {
  id: string
  code: string
  name: string
  address: string
  warehouse_type: WarehouseType
  phone: string | null
  email: string | null
  description: string | null
  status: WarehouseStatus
  created_at: string
  /**
   * ISO 8601 UTC đủ micro giây (độ chính xác của PostgreSQL), dùng luôn làm token If-Match.
   * Không đi qua Date của JS vì Date chỉ giữ tới mili giây.
   */
  updated_at: string
}

export interface WarehouseListQuery {
  keyword?: string
  status?: WarehouseStatus
  warehouse_type?: WarehouseType
  page: number
  limit: number
}

export interface WarehouseCreateInput {
  code: string
  name: string
  address: string
  warehouse_type: WarehouseType
  phone: string | null
  email: string | null
  description: string | null
}

export type WarehouseUpdateInput = Partial<Omit<WarehouseCreateInput, 'code'>>

/** Lý do không cho ngừng hoạt động kho (BR-WH-05). */
export type DeactivationBlocker =
  | 'STOCK'
  | 'RECEIPT'
  | 'ISSUE'
  | 'INCOMING_TRANSFER'
  | 'STOCKTAKE'
  | 'ADJUSTMENT'
