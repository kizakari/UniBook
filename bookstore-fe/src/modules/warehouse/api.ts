// Lớp gọi API kho (API-026…030, backend: bookstore-be/modules/warehouse).
// Màn hình chỉ dùng `warehouseApi` qua queries.ts, không gọi axios trực tiếp.
import { cleanParams, http, type Page } from '../../lib/api/client'
import type {
  Warehouse,
  WarehouseCreateInput,
  WarehouseListQuery,
  WarehouseStatusInput,
  WarehouseUpdateInput,
} from './types'

export interface WarehouseApi {
  list(query: WarehouseListQuery): Promise<Page<Warehouse>>
  get(id: string): Promise<Warehouse>
  create(input: WarehouseCreateInput): Promise<Warehouse>
  /**
   * `ifMatch`: `updated_at` của bản đang sửa (đủ micro giây, gửi nguyên chuỗi), chống ghi đè đồng thời.
   * Server trả 412 PRECONDITION_FAILED nếu kho đã bị người khác sửa.
   */
  update(
    id: string,
    input: WarehouseUpdateInput,
    ifMatch: string,
  ): Promise<Warehouse>
  changeStatus(
    id: string,
    input: WarehouseStatusInput,
    ifMatch: string,
  ): Promise<Warehouse>
}

export const warehouseApi: WarehouseApi = {
  async list(query) {
    const res = await http.get<Page<Warehouse>>('/warehouses', {
      params: cleanParams(query),
    })
    return res.data
  },
  async get(id) {
    const res = await http.get<{ data: Warehouse }>(
      `/warehouses/${encodeURIComponent(id)}`,
    )
    return res.data.data
  },
  async create(input) {
    const res = await http.post<{ data: Warehouse }>('/warehouses', input)
    return res.data.data
  },
  async update(id, input, ifMatch) {
    const res = await http.patch<{ data: Warehouse }>(
      `/warehouses/${encodeURIComponent(id)}`,
      input,
      { headers: { 'If-Match': ifMatch } },
    )
    return res.data.data
  },
  async changeStatus(id, input, ifMatch) {
    const res = await http.post<{ data: Warehouse }>(
      `/warehouses/${encodeURIComponent(id)}/status`,
      input,
      { headers: { 'If-Match': ifMatch } },
    )
    return res.data.data
  },
}
