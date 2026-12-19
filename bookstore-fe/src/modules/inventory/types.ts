// InventoryView theo API_Specification §3/§3.1 (API-031, API-032), backend: bookstore-be/modules/inventory.

export interface InventoryView {
  /** null khi cặp kho–SKU chưa có dòng tồn (số lượng coi như 0). */
  id: string | null
  warehouse_id: string
  variant_id: string
  product_id: string
  quantity_on_hand: number
  quantity_reserved: number
  reorder_point: number
  /** Tồn thực tế − Giữ chỗ */
  available_qty: number
  /** Khả dụng < Ngưỡng tồn */
  low_stock: boolean
  stock_version: string
  created_at: string | null
  updated_at: string | null
  sku: string
  title: string
  format: string
  warehouse_code: string
  warehouse_name: string
}

/** API-031 query */
export interface InventoryListQuery {
  warehouse_id?: string
  variant_id?: string
  keyword?: string
  format?: PhysicalFormat
  low_stock?: boolean
  page: number
  limit: number
}

/** Định dạng biến thể vật lý đang có trong dữ liệu ấn phẩm. */
export const PHYSICAL_FORMATS = ['PAPERBACK', 'HARDCOVER'] as const
export type PhysicalFormat = (typeof PHYSICAL_FORMATS)[number]

export const FORMAT_LABELS: Record<string, string> = {
  PAPERBACK: 'Bìa mềm',
  HARDCOVER: 'Bìa cứng',
}

export const formatLabel = (format: string) => FORMAT_LABELS[format] ?? format

export const INVENTORY_PAGE_SIZE_OPTIONS = [20, 50, 100] as const
