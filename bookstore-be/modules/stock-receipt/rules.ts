// Quy tắc nghiệp vụ cho Yêu cầu nhập kho & Lô nhập.
import { HttpError } from '../../config/lib/errors.js'
import type { ReceiptStatus, ReviewDecision } from './types.js'

export const receiptErrors = {
  notFound: () =>
    new HttpError(404, 'NOT_FOUND', 'Không tìm thấy yêu cầu nhập kho.'),
  batchNotFound: () =>
    new HttpError(404, 'NOT_FOUND', 'Không tìm thấy lô nhập kho.'),
  stale: () =>
    new HttpError(
      409,
      'VERSION_CONFLICT',
      'Dữ liệu yêu cầu nhập kho đã thay đổi. Vui lòng tải lại trước khi thao tác.',
    ),
  invalidState: (message: string) =>
    new HttpError(409, 'INVALID_STATE', message),
  forbiddenSelfReview: () =>
    new HttpError(
      403,
      'FORBIDDEN',
      'Người lập hoặc người gửi duyệt không được tự xét duyệt yêu cầu của chính mình.',
    ),
  validation: (field: string, message: string, rule = 'invalid') =>
    new HttpError(422, 'VALIDATION_ERROR', message, [{ field, rule, message }]),
}

export function assertCanEdit(status: ReceiptStatus) {
  if (status !== 'DRAFT')
    throw receiptErrors.invalidState(
      'Chỉ có thể chỉnh sửa yêu cầu nhập kho ở trạng thái Bản nháp.',
    )
}

export function assertCanSubmit(status: ReceiptStatus, itemCount: number) {
  if (status !== 'DRAFT')
    throw receiptErrors.invalidState(
      'Chỉ có thể gửi duyệt yêu cầu nhập kho ở trạng thái Bản nháp.',
    )
  if (itemCount === 0)
    throw receiptErrors.validation(
      'items',
      'Yêu cầu nhập kho phải có ít nhất một dòng SKU trước khi gửi duyệt.',
      'min_items',
    )
}

export function assertCanReview(
  status: ReceiptStatus,
  createdBy: string,
  submittedBy: string | null,
  actorId: string,
  decision: ReviewDecision,
  note: string | null,
  inTransitQty = 0,
) {
  if (status !== 'PENDING_APPROVAL')
    throw receiptErrors.invalidState(
      'Chỉ có thể xét duyệt yêu cầu nhập kho ở trạng thái Chờ duyệt.',
    )
  if (actorId === createdBy || (submittedBy && actorId === submittedBy))
    throw receiptErrors.forbiddenSelfReview()
  if (decision === 'REJECTED' && inTransitQty > 0)
    throw receiptErrors.invalidState(
      `Không thể từ chối yêu cầu nhập chuyển kho khi đang có ${inTransitQty} đơn vị hàng trên đường vận chuyển từ kho nguồn.`,
    )
  if (decision === 'REJECTED' && (!note || !note.trim()))
    throw receiptErrors.validation(
      'note',
      'Vui lòng nhập lý do từ chối.',
      'required',
    )
}

export function assertCanCancel(
  status: ReceiptStatus,
  batchCount: number,
  inTransitQty = 0,
) {
  if (!['DRAFT', 'PENDING_APPROVAL', 'APPROVED'].includes(status))
    throw receiptErrors.invalidState(
      'Không thể hủy yêu cầu nhập kho ở trạng thái hiện tại.',
    )
  if (inTransitQty > 0)
    throw receiptErrors.invalidState(
      `Không thể hủy yêu cầu nhập chuyển kho khi đang có ${inTransitQty} đơn vị hàng trên đường vận chuyển từ kho nguồn.`,
    )
  if (batchCount > 0)
    throw receiptErrors.invalidState(
      'Không thể hủy yêu cầu đã phát sinh lô nhập.',
    )
}

export function assertCanCreateBatch(status: ReceiptStatus) {
  if (status !== 'APPROVED' && status !== 'PARTIAL')
    throw receiptErrors.invalidState(
      'Chỉ có thể tạo lô nhập cho yêu cầu ở trạng thái Đã duyệt hoặc Nhập một phần.',
    )
}

export function assertCanCloseRemaining(
  status: ReceiptStatus,
  openBatchCount: number,
  totalRemaining: number,
  inTransitQty = 0,
) {
  if (status !== 'PARTIAL')
    throw receiptErrors.invalidState(
      'Chỉ có thể đóng phần còn lại khi yêu cầu đang ở trạng thái Nhập một phần.',
    )
  if (openBatchCount > 0)
    throw receiptErrors.invalidState(
      'Không thể đóng phần còn lại khi vẫn còn lô nhập chưa hoàn tất.',
    )
  if (inTransitQty > 0)
    throw receiptErrors.invalidState(
      `Không thể đóng phần còn lại khi đang có ${inTransitQty} đơn vị hàng trên đường vận chuyển từ kho nguồn. Vui lòng hoàn tất nhập lô đang vận chuyển trước.`,
    )
  if (totalRemaining <= 0)
    throw receiptErrors.invalidState(
      'Yêu cầu nhập kho không còn số lượng thiếu để đóng.',
    )
}

export function formatReceiptCode(year: number, seq: number): string {
  return `YCN-${year}-${String(seq).padStart(3, '0')}`
}

export function formatBatchCode(receiptCode: string, batchNo: number): string {
  const suffix = receiptCode.replace(/^YCN-/, '')
  return `LN-${suffix}-${String(batchNo).padStart(2, '0')}`
}
