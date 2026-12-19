import type { ErrorRequestHandler } from 'express'
import { ZodError } from 'zod'

export interface ErrorDetail {
  field?: string
  rule?: string
  message: string
}

const DEFAULT_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'INVALID_STATE',
  412: 'PRECONDITION_FAILED',
  422: 'VALIDATION_ERROR',
  429: 'TOO_MANY_REQUESTS',
  500: 'INTERNAL_ERROR',
  503: 'TEMPORARY_UNAVAILABLE',
}

export class HttpError extends Error {
  readonly code: string
  constructor(
    public status: number,
    message: string,
    code?: string,
    public details: ErrorDetail[] = [],
  ) {
    super(message)
    this.code = code ?? DEFAULT_CODES[status] ?? 'INTERNAL_ERROR'
  }
}

function isClientHttpError(
  error: unknown,
): error is { status: number; type?: string } {
  const status = (error as { status?: unknown } | null)?.status
  return (
    typeof status === 'number' &&
    status >= 400 &&
    status < 500 &&
    (error as { expose?: unknown }).expose === true
  )
}

// Envelope lỗi theo API_Specification §2: { error: { code, message, details, request_id } }.
// Giữ thêm `requestId` cho các client cũ đang đọc trường này.
export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  req,
  res,
  next,
) => {
  if (res.headersSent) {
    next(error)
    return
  }
  let status = 500
  let code = 'INTERNAL_ERROR'
  let message = 'Không thể xử lý yêu cầu.'
  let details: ErrorDetail[] = []
  if (error instanceof HttpError) {
    status = error.status
    code = error.code
    message = error.message
    details = error.details
  } else if (error instanceof ZodError) {
    status = 422
    code = 'VALIDATION_ERROR'
    details = error.issues.flatMap((i): ErrorDetail[] =>
      i.code === 'unrecognized_keys'
        ? i.keys.map((key) => ({
            field: [...i.path, key].join('.'),
            rule: 'unknown_field',
            message: `Trường "${key}" không được phép.`,
          }))
        : [
            {
              field: i.path.join('.') || undefined,
              rule: i.code,
              message: i.message,
            },
          ],
    )
    message =
      details.length === 1 && details[0]
        ? details[0].message
        : 'Dữ liệu không hợp lệ.'
  } else if (isClientHttpError(error)) {
    // Lỗi do express.json() tạo (JSON sai cú pháp, body quá lớn...).
    status = error.status
    code = DEFAULT_CODES[status] ?? 'BAD_REQUEST'
    message =
      error.type === 'entity.parse.failed'
        ? 'JSON không hợp lệ.'
        : 'Yêu cầu không hợp lệ.'
  }
  const requestId = res.getHeader('X-Request-Id')
  if (status === 500)
    console.error(
      JSON.stringify({
        requestId,
        error: error instanceof Error ? error.name : 'Unknown',
      }),
    )
  res.status(status).json({
    error: { code, message, details, request_id: requestId, requestId },
  })
}
