// Quy tắc nghiệp vụ kiểm kê (UC-WH-10…15, 25, 26). Hàm thuần, store gọi sau khi đã khóa dữ liệu.
// Vòng đời: DRAFT → PENDING_APPROVAL → APPROVED | REJECTED; hủy được khi DRAFT hoặc REJECTED.
// Kiểm kê không bao giờ đổi tồn: chênh lệch chỉ được xử lý qua đề xuất điều chỉnh lập từ phiếu đã duyệt.
import { HttpError, type ErrorDetail } from '../../config/lib/errors.js'
import type { StocktakeStatus } from './types.js'

export const STATUS_LABELS: Record<StocktakeStatus, string> = {
  DRAFT: 'Bản nháp',
  PENDING_APPROVAL: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Bị từ chối',
  CANCELLED: 'Đã hủy',
}

export const stocktakeErrors = {
  notFound: () =>
    new HttpError(404, 'Không tìm thấy phiếu kiểm kê.', 'NOT_FOUND'),
  stale: () =>
    new HttpError(
      412,
      'Phiếu kiểm kê đã được người khác thay đổi. Vui lòng tải lại.',
      'PRECONDITION_FAILED',
    ),
  invalidState: (status: StocktakeStatus, action: string) =>
    new HttpError(
      409,
      `Không thể ${action}: phiếu kiểm kê đang ở trạng thái ${STATUS_LABELS[status]}.`,
      'INVALID_STATE',
    ),
  selfReview: () =>
    new HttpError(
      409,
      'Người duyệt không được trùng với người lập hoặc người gửi duyệt.',
      'SELF_REVIEW',
    ),
  invalid: (details: ErrorDetail[], fallback: string) =>
    new HttpError(
      422,
      details.length === 1 && details[0] ? details[0].message : fallback,
      'VALIDATION_ERROR',
      details,
    ),
  /** Tồn đã đổi sau mốc snapshot: số chênh lệch không còn đúng. */
  snapshotChanged: (skus: string[], hint: string) =>
    new HttpError(
      409,
      `Tồn kho của SKU ${skus.join(', ')} đã thay đổi sau mốc snapshot của phiếu kiểm kê. ${hint}`,
      'SNAPSHOT_CHANGED',
      skus.map((sku) => ({ rule: 'snapshot', message: sku })),
    ),
}

const ACTIONS = {
  edit: { allowed: ['DRAFT'], label: 'chỉnh sửa' },
  count: { allowed: ['DRAFT'], label: 'ghi nhận kiểm đếm' },
  submit: { allowed: ['DRAFT'], label: 'gửi duyệt' },
  review: { allowed: ['PENDING_APPROVAL'], label: 'xét duyệt' },
  cancel: { allowed: ['DRAFT', 'REJECTED'], label: 'hủy phiếu' },
} satisfies Record<string, { allowed: StocktakeStatus[]; label: string }>

export type StocktakeAction = keyof typeof ACTIONS

export const canDo = (action: StocktakeAction, status: StocktakeStatus) =>
  (ACTIONS[action].allowed as StocktakeStatus[]).includes(status)

export function assertAction(action: StocktakeAction, status: StocktakeStatus) {
  if (!canDo(action, status))
    throw stocktakeErrors.invalidState(status, ACTIONS[action].label)
}

/** Không tự duyệt (ck_stocktakes_08, _09). */
export function assertNotSelfReview(
  doc: { created_by: string; submitted_by: string | null },
  actorId: string,
) {
  if (doc.created_by === actorId || doc.submitted_by === actorId)
    throw stocktakeErrors.selfReview()
}

/** Gửi duyệt cần mọi dòng đã có số thực đếm (ô trống = chưa đếm). */
export function assertAllCounted(
  items: { sku: string; counted_qty: number | null }[],
) {
  if (items.length === 0)
    throw stocktakeErrors.invalid(
      [
        {
          field: 'items',
          rule: 'min',
          message: 'Phiếu kiểm kê phải có ít nhất một SKU.',
        },
      ],
      'Phiếu kiểm kê phải có ít nhất một SKU.',
    )
  const missing = items.filter((i) => i.counted_qty === null).map((i) => i.sku)
  if (missing.length)
    throw stocktakeErrors.invalid(
      [
        {
          field: 'items',
          rule: 'counted',
          message: `Còn ${missing.length} SKU chưa kiểm đếm: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? '…' : ''}.`,
        },
      ],
      'Còn SKU chưa kiểm đếm.',
    )
}

export const formatStocktakeCode = (year: string, seq: number) =>
  `KK-${year}-${String(seq).padStart(3, '0')}`
