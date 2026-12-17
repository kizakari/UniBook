// Lớp gọi API điều chỉnh tồn kho. Thao tác ghi gửi `version` của bản đang xem;
// server trả 412 PRECONDITION_FAILED nếu đề xuất đã bị người khác thay đổi.
import { cleanParams, http, type Page } from '../../lib/api/client'
import type {
  Adjustment,
  AdjustmentCreateInput,
  AdjustmentDetail,
  AdjustmentListQuery,
  AdjustmentUpdateInput,
  ReviewDecision,
} from './types'

const path = (id: string) => `/stock-adjustments/${encodeURIComponent(id)}`
const unwrap = (res: { data: { data: AdjustmentDetail } }) => res.data.data

export const adjustmentApi = {
  async list(query: AdjustmentListQuery) {
    const res = await http.get<Page<Adjustment>>('/stock-adjustments', {
      params: cleanParams(query),
    })
    return res.data
  },
  get: (id: string) => http.get(path(id)).then(unwrap),
  create: (input: AdjustmentCreateInput) =>
    http.post('/stock-adjustments', input).then(unwrap),
  update: (id: string, input: AdjustmentUpdateInput) =>
    http.patch(path(id), input).then(unwrap),
  submit: (id: string, version: number) =>
    http.post(`${path(id)}/submit`, { version }).then(unwrap),
  review: (
    id: string,
    input: { version: number; decision: ReviewDecision; review_note?: string },
  ) => http.post(`${path(id)}/review`, input).then(unwrap),
  cancel: (id: string, input: { version: number; reason: string }) =>
    http.post(`${path(id)}/cancel`, input).then(unwrap),
}
