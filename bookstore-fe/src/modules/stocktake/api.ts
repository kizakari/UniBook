// Lớp gọi API kiểm kê. Thao tác ghi gửi `version` của bản đang xem;
// server trả 412 PRECONDITION_FAILED nếu phiếu đã bị người khác thay đổi.
import { cleanParams, http, type Page } from '../../lib/api/client'
import type {
  CountInput,
  Stocktake,
  StocktakeCreateInput,
  StocktakeDetail,
  StocktakeListQuery,
  StocktakeUpdateInput,
} from './types'

const path = (id: string) => `/stocktakes/${encodeURIComponent(id)}`
const unwrap = (res: { data: { data: StocktakeDetail } }) => res.data.data

export const stocktakeApi = {
  async list(query: StocktakeListQuery) {
    const res = await http.get<Page<Stocktake>>('/stocktakes', {
      params: cleanParams(query),
    })
    return res.data
  },
  get: (id: string) => http.get(path(id)).then(unwrap),
  create: (input: StocktakeCreateInput) =>
    http.post('/stocktakes', input).then(unwrap),
  update: (id: string, input: StocktakeUpdateInput) =>
    http.patch(path(id), input).then(unwrap),
  counts: (id: string, input: { version: number; items: CountInput[] }) =>
    http.patch(`${path(id)}/counts`, input).then(unwrap),
  submit: (id: string, version: number) =>
    http.post(`${path(id)}/submit`, { version }).then(unwrap),
  review: (
    id: string,
    input: {
      version: number
      decision: 'APPROVED' | 'REJECTED'
      review_note?: string
    },
  ) => http.post(`${path(id)}/review`, input).then(unwrap),
  cancel: (id: string, input: { version: number; reason: string }) =>
    http.post(`${path(id)}/cancel`, input).then(unwrap),
}
