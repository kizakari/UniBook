// Lớp gọi API tồn kho (API-031, API-032). Chỉ đọc: tồn kho đổi qua nhập, xuất, điều chỉnh.
import { cleanParams, http, type Page } from '../../lib/api/client'
import type { InventoryListQuery, InventoryView } from './types'

export const inventoryApi = {
  async list(query: InventoryListQuery) {
    const res = await http.get<Page<InventoryView>>('/inventory', {
      params: cleanParams({
        ...query,
        low_stock:
          query.low_stock === undefined ? undefined : String(query.low_stock),
      }),
    })
    return res.data
  },
  async get(warehouseId: string, variantId: string) {
    const res = await http.get<{ data: InventoryView }>(
      `/warehouses/${encodeURIComponent(warehouseId)}/inventory/${encodeURIComponent(variantId)}`,
    )
    return res.data.data
  },
}
