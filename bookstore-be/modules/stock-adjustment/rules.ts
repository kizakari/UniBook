// Quy tắc nghiệp vụ điều chỉnh tồn kho (UC-WH-17…21, 27, 28). Hàm thuần, store gọi sau khi đã khóa dữ liệu.
// Vòng đời: DRAFT → PENDING_APPROVAL → APPROVED | REJECTED; hủy được khi DRAFT hoặc REJECTED.
import { HttpError, type ErrorDetail } from '../../config/lib/errors.js'
import type { AdjustmentStatus } from './types.js'

export const STATUS_LABELS: Record<AdjustmentStatus, string> = {
  DRAFT: 'Bản nháp',
  PENDING_APPROVAL: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Bị từ chối',
  CANCELLED: 'Đã hủy',
}

export const adjustmentErrors = {
  notFound: () =>
    new HttpError(404, 'Không tìm thấy đề xuất điều chỉnh.', 'NOT_FOUND'),
  stale: () =>
    new HttpError(
      412,
      'Đề xuất đã được người khác thay đổi. Vui lòng tải lại.',
      'PRECONDITION_FAILED',
    ),
  invalidState: (status: AdjustmentStatus, action: string) =>
    new HttpError(
      409,
      `Không thể ${action}: đề xuất đang ở trạng thái ${STATUS_LABELS[status]}.`,
      'INVALID_STATE',
    ),
  selfReview: () =>
    new HttpError(
      409,
      'Người duyệt không được trùng với người lập hoặc người gửi duyệt.',
      'SELF_REVIEW',
    ),
  invalidItems: (details: ErrorDetail[]) =>
    new HttpError(
      422,
      details.length === 1 && details[0]
        ? details[0].message
        : 'Danh sách SKU điều chỉnh không hợp lệ.',
      'VALIDATION_ERROR',
      details,
    ),
  /** Tồn kho đã đổi sau khi lập: số "Tồn lúc lập" không còn đúng (BR snapshot). */
  snapshotChanged: (skus: string[], hint: string) =>
    new HttpError(
      409,
      `Tồn kho của SKU ${skus.join(', ')} đã thay đổi từ khi lập đề xuất. ${hint}`,
      'SNAPSHOT_CHANGED',
      skus.map((sku) => ({ rule: 'snapshot', message: sku })),
    ),
}

const ACTIONS = {
  edit: { allowed: ['DRAFT'], label: 'chỉnh sửa' },
  submit: { allowed: ['DRAFT'], label: 'gửi duyệt' },
  review: { allowed: ['PENDING_APPROVAL'], label: 'xét duyệt' },
  cancel: { allowed: ['DRAFT', 'REJECTED'], label: 'hủy đề xuất' },
} satisfies Record<string, { allowed: AdjustmentStatus[]; label: string }>

export type AdjustmentAction = keyof typeof ACTIONS

/** Trạng thái cho phép thao tác; dùng cả ở FE để ẩn/hiện nút. */
export const canDo = (action: AdjustmentAction, status: AdjustmentStatus) =>
  (ACTIONS[action].allowed as AdjustmentStatus[]).includes(status)

export function assertAction(
  action: AdjustmentAction,
  status: AdjustmentStatus,
) {
  if (!canDo(action, status))
    throw adjustmentErrors.invalidState(status, ACTIONS[action].label)
}

/** Không tự duyệt (ck_stock_adjustments_09, _10). */
export function assertNotSelfReview(
  doc: { created_by: string; submitted_by: string | null },
  actorId: string,
) {
  if (doc.created_by === actorId || doc.submitted_by === actorId)
    throw adjustmentErrors.selfReview()
}

export interface StockLine {
  index: number
  sku: string
  delta: number
  /** Số tồn dùng để kiểm tra không âm (snapshot khi lập, tồn hiện tại khi duyệt). */
  quantity: number
}

/** delta khác 0 (đã kiểm ở schema) và tồn sau điều chỉnh không âm. */
export function assertNonNegative(lines: StockLine[]) {
  const details = lines
    .filter((l) => l.quantity + l.delta < 0)
    .map((l) => ({
      field: `items.${l.index}.delta`,
      rule: 'non_negative',
      message: `Tồn kho sau điều chỉnh của SKU ${l.sku} không được âm (tồn ${l.quantity}, điều chỉnh ${l.delta}).`,
    }))
  if (details.length) throw adjustmentErrors.invalidItems(details)
}

/** Năm theo giờ Việt Nam, dùng trong mã DC-YYYY-NNN. */
export const codeYear = (now = new Date()) =>
  new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
  }).format(now)

export const formatCode = (year: string, seq: number) =>
  `DC-${year}-${String(seq).padStart(3, '0')}`
