// InventoryView theo API_Specification §3 + §3.1 (available_qty, sku, title, warehouse_name, low_stock).
// Bổ sung product_id, format, warehouse_code để màn hình tồn kho không phải gọi thêm API.

export interface InventoryView {
  /** null khi cặp kho–SKU chưa có dòng tồn ("zero ảo", API-032). */
  id: string | null
  warehouse_id: string
  variant_id: string
  product_id: string
  quantity_on_hand: number
  quantity_reserved: number
  reorder_point: number
  /** quantity_on_hand − quantity_reserved */
  available_qty: number
  /** available_qty < reorder_point */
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

export interface InventoryListQuery {
  warehouse_id?: string
  variant_id?: string
  keyword?: string
  format?: string
  low_stock?: boolean
  page: number
  limit: number
  allowed_warehouse_ids?: string[]
}
