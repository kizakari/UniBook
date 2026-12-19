// Lớp gọi API lịch sử biến động kho (API-044, API-045). Chỉ đọc.
import { cleanParams, http, type Page } from '../../lib/api/client'
import type { Movement, MovementListQuery } from './types'

export const movementApi = {
  async list(query: MovementListQuery) {
    const res = await http.get<Page<Movement>>('/stock-movements', {
      params: cleanParams(query),
    })
    return res.data
  },
  async get(id: string) {
    const res = await http.get<{ data: Movement }>(
      `/stock-movements/${encodeURIComponent(id)}`,
    )
    return res.data.data
  },
}
