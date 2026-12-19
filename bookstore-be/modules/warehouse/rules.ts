// Lỗi và quy tắc nghiệp vụ kho, dùng chung cho store PostgreSQL và store trong bộ nhớ (test).
import { HttpError } from '../../config/lib/errors.js'
import type {
  DeactivationBlocker,
  Warehouse,
  WarehouseStatus,
} from './types.js'

export const warehouseErrors = {
  notFound: () => new HttpError(404, 'Không tìm thấy kho.', 'NOT_FOUND'),
  duplicateCode: () =>
    new HttpError(409, 'Mã kho đã tồn tại.', 'DUPLICATE', [
      { field: 'code', rule: 'unique', message: 'Mã kho đã tồn tại.' },
    ]),
  stale: () =>
    new HttpError(
      412,
      'Dữ liệu kho đã được người khác thay đổi. Vui lòng tải lại.',
      'PRECONDITION_FAILED',
    ),
}

const BLOCKER_LABELS: Record<DeactivationBlocker, string> = {
  STOCK: 'còn hàng tồn',
  RECEIPT: 'có phiếu nhập kho chưa hoàn tất',
  ISSUE: 'có phiếu xuất kho chưa hoàn tất',
  INCOMING_TRANSFER: 'có phiếu chuyển kho đang chuyển đến',
  STOCKTAKE: 'có phiên kiểm kê đang mở',
  ADJUSTMENT: 'có phiếu điều chỉnh tồn đang mở',
}

/** Kiểm tra đổi trạng thái (UC-WH-05). Gọi khi đã khóa dòng kho. */
export function assertStatusChange(
  current: Warehouse,
  target: WarehouseStatus,
  blockers: DeactivationBlocker[],
) {
  if (current.status === target)
    throw new HttpError(
      409,
      target === 'ACTIVE' ? 'Kho đang hoạt động.' : 'Kho đã ngừng hoạt động.',
      'INVALID_STATE',
    )
  if (target === 'INACTIVE' && blockers.length > 0)
    throw new HttpError(
      409,
      'Không thể ngừng hoạt động: kho ' +
        blockers.map((b) => BLOCKER_LABELS[b]).join(', ') +
        '.',
      'INVALID_STATE',
      blockers.map((b) => ({ rule: b, message: BLOCKER_LABELS[b] })),
    )
}

/** Token If-Match: chấp nhận dạng ETag `"..."`, `W/"..."` hoặc chuỗi trơn. */
export function parseIfMatch(header: string | undefined) {
  if (!header) return null
  const value = header
    .trim()
    .replace(/^W\//, '')
    .replace(/^"(.*)"$/, '$1')
  return value || null
}

export const etagOf = (w: Warehouse) => `"${w.updated_at}"`
