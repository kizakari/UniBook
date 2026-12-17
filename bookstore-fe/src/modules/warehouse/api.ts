// Lớp gọi API kho (API-026…030). Màn hình chỉ dùng `warehouseApi`, không gọi axios trực tiếp,
// nên khi backend sẵn sàng chỉ cần đặt VITE_USE_MOCK_API=false.
import {
  cleanParams,
  http,
  USE_MOCK_API,
  type Page,
} from '../../lib/api/client'
import { mockWarehouseApi } from './mock-api'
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
  /** `ifMatch`: token từ `updated_at` của bản đang sửa, chống ghi đè đồng thời. */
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

const httpWarehouseApi: WarehouseApi = {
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

export const warehouseApi: WarehouseApi = USE_MOCK_API
  ? mockWarehouseApi
  : httpWarehouseApi
