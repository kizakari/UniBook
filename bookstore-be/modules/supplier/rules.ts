import { HttpError } from '../../config/lib/errors.js'
import type {
  Supplier,
  SupplierDeactivationBlocker,
  SupplierStatus,
} from './types.js'

export const supplierErrors = {
  notFound: () =>
    new HttpError(404, 'Không tìm thấy nhà cung cấp.', 'NOT_FOUND'),
  duplicateCode: () =>
    new HttpError(409, 'Mã nhà cung cấp đã tồn tại.', 'DUPLICATE', [
      {
        field: 'code',
        rule: 'unique',
        message: 'Mã nhà cung cấp đã tồn tại.',
      },
    ]),
  stale: () =>
    new HttpError(
      412,
      'Dữ liệu nhà cung cấp đã được người khác thay đổi. Vui lòng tải lại.',
      'PRECONDITION_FAILED',
    ),
}

const BLOCKER_LABELS: Record<SupplierDeactivationBlocker, string> = {
  RECEIPT: 'có phiếu nhập kho chưa hoàn tất',
}

export function assertSupplierStatusChange(
  current: Supplier,
  target: SupplierStatus,
  blockers: SupplierDeactivationBlocker[],
) {
  if (current.status === target)
    throw new HttpError(
      409,
      target === 'ACTIVE'
        ? 'Nhà cung cấp đang hoạt động.'
        : 'Nhà cung cấp đã ngừng hoạt động.',
      'INVALID_STATE',
    )
  if (target === 'INACTIVE' && blockers.length > 0)
    throw new HttpError(
      409,
      'Không thể ngừng hoạt động: nhà cung cấp ' +
        blockers.map((b) => BLOCKER_LABELS[b]).join(', ') +
        '.',
      'INVALID_STATE',
      blockers.map((b) => ({ rule: b, message: BLOCKER_LABELS[b] })),
    )
}

export function parseIfMatch(header: string | undefined) {
  if (!header) return null
  const value = header
    .trim()
    .replace(/^W\//, '')
    .replace(/^"(.*)"$/, '$1')
  return value || null
}

export const etagOf = (s: Supplier) => `"${s.updated_at}"`
