// Quy tắc nghiệp vụ cho Yêu cầu xuất kho & Lô xuất.
import { HttpError } from '../../config/lib/errors.js'
import type { IssueStatus, ReviewDecision } from './types.js'

export const issueErrors = {
  notFound: () =>
    new HttpError(404, 'NOT_FOUND', 'Không tìm thấy yêu cầu xuất kho.'),
  batchNotFound: () =>
    new HttpError(404, 'NOT_FOUND', 'Không tìm thấy lô xuất kho.'),
  stale: () =>
    new HttpError(
      409,
      'VERSION_CONFLICT',
      'Dữ liệu yêu cầu xuất kho đã thay đổi. Vui lòng tải lại trước khi thao tác.',
    ),
  invalidState: (message: string) =>
    new HttpError(409, 'INVALID_STATE', message),
  insufficientStock: (sku: string, available: number, requested: number) =>
    new HttpError(
      409,
      'INSUFFICIENT_STOCK',
      `Tồn kho của ${sku} không đủ để xuất (hiện có ${available}, yêu cầu xuất ${requested}).`,
    ),
  forbiddenSelfReview: () =>
    new HttpError(
      403,
      'FORBIDDEN',
      'Người lập hoặc người gửi duyệt không được tự xét duyệt yêu cầu của chính mình.',
    ),
  validation: (field: string, message: string, rule = 'invalid') =>
    new HttpError(422, 'VALIDATION_ERROR', message, [{ field, rule, message }]),
}

export function assertCanEdit(status: IssueStatus) {
  if (status !== 'DRAFT')
    throw issueErrors.invalidState(
      'Chỉ có thể chỉnh sửa yêu cầu xuất kho ở trạng thái Bản nháp.',
    )
}

export function assertCanSubmit(status: IssueStatus, itemCount: number) {
  if (status !== 'DRAFT')
    throw issueErrors.invalidState(
      'Chỉ có thể gửi duyệt yêu cầu xuất kho ở trạng thái Bản nháp.',
    )
  if (itemCount === 0)
    throw issueErrors.validation(
      'items',
      'Yêu cầu xuất kho phải có ít nhất một dòng SKU trước khi gửi duyệt.',
      'min_items',
    )
}

export function assertCanReview(
  status: IssueStatus,
  createdBy: string,
  submittedBy: string | null,
  actorId: string,
  decision: ReviewDecision,
  note: string | null,
) {
  if (status !== 'PENDING_APPROVAL')
    throw issueErrors.invalidState(
      'Chỉ có thể xét duyệt yêu cầu xuất kho ở trạng thái Chờ duyệt.',
    )
  if (actorId === createdBy || (submittedBy && actorId === submittedBy))
    throw issueErrors.forbiddenSelfReview()
  if (decision === 'REJECTED' && (!note || !note.trim()))
    throw issueErrors.validation(
      'note',
      'Vui lòng nhập lý do từ chối.',
      'required',
    )
}

export function assertCanCancel(status: IssueStatus, batchCount: number) {
  if (!['DRAFT', 'PENDING_APPROVAL', 'APPROVED'].includes(status))
    throw issueErrors.invalidState(
      'Không thể hủy yêu cầu xuất kho ở trạng thái hiện tại.',
    )
  if (batchCount > 0)
    throw issueErrors.invalidState(
      'Không thể hủy yêu cầu đã phát sinh lô xuất.',
    )
}

export function assertCanCreateBatch(status: IssueStatus) {
  if (status !== 'APPROVED' && status !== 'PARTIAL')
    throw issueErrors.invalidState(
      'Chỉ có thể tạo lô xuất cho yêu cầu ở trạng thái Đã duyệt hoặc Xuất một phần.',
    )
}

export function assertCanCloseRemaining(
  status: IssueStatus,
  openBatchCount: number,
  totalRemaining: number,
) {
  if (status !== 'PARTIAL')
    throw issueErrors.invalidState(
      'Chỉ có thể đóng phần còn lại khi yêu cầu đang ở trạng thái Xuất một phần.',
    )
  if (openBatchCount > 0)
    throw issueErrors.invalidState(
      'Không thể đóng phần còn lại khi vẫn còn lô xuất chưa hoàn tất.',
    )
  if (totalRemaining <= 0)
    throw issueErrors.invalidState(
      'Yêu cầu xuất kho không còn số lượng thiếu để đóng.',
    )
}

export function formatIssueCode(year: number, seq: number): string {
  return `YCX-${year}-${String(seq).padStart(3, '0')}`
}

export function formatIssueBatchCode(
  issueCode: string,
  batchNo: number,
): string {
  const suffix = issueCode.replace(/^YCX-/, '')
  return `LX-${suffix}-${String(batchNo).padStart(2, '0')}`
}
