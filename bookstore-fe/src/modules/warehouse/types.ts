// DTO theo API_Specification_DACN_V2 §3 (Warehouse) và SRS Chương 6 (2.8 WAREHOUSES).
// Giữ snake_case như API để khi nối backend không phải đổi tên trường.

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
  updated_at: string
}

/** API-026 query */
export interface WarehouseListQuery {
  keyword?: string
  status?: WarehouseStatus
  warehouse_type?: WarehouseType
  page: number
  limit: number
}

/** API-028 body */
export interface WarehouseCreateInput {
  code: string
  name: string
  address: string
  warehouse_type?: WarehouseType
  phone?: string | null
  email?: string | null
  description?: string | null
}

/** API-029 body: mã kho bất biến nên không có `code`. */
export type WarehouseUpdateInput = Partial<Omit<WarehouseCreateInput, 'code'>>

/** API-030 body */
export interface WarehouseStatusInput {
  status: WarehouseStatus
  reason: string
}

export const WAREHOUSE_TYPE_LABELS: Record<WarehouseType, string> = {
  GENERAL: 'Kho tổng hợp',
  CENTRAL: 'Kho trung tâm',
  BRANCH: 'Kho cơ sở',
  FULFILLMENT: 'Kho xử lý đơn hàng',
  RETURN: 'Kho hàng trả về',
}

export const WAREHOUSE_STATUS_LABELS: Record<WarehouseStatus, string> = {
  ACTIVE: 'Đang hoạt động',
  INACTIVE: 'Ngừng hoạt động',
}

/** Giống backend: chữ in hoa, số và . _ - (ô nhập tự chuyển sang in hoa). */
export const WAREHOUSE_CODE_PATTERN = /^[A-Z0-9][A-Z0-9._-]*$/

export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const
