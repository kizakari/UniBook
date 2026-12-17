// Quy ước chung theo API_Specification_DACN_V2 (chương 2): base `/api/v1`,
// thành công `{ data }` hoặc `{ data, meta }`, lỗi `{ error: { code, message, details, request_id } }`.
import axios from 'axios'

export interface PageMeta {
  page: number
  limit: number
  total: number
}

export interface Page<T> {
  data: T[]
  meta: PageMeta
}

export interface ApiErrorDetail {
  field?: string
  rule?: string
  message: string
}

export type ApiErrorCode =
  | 'BAD_REQUEST'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'INVALID_STATE'
  | 'STALE_VERSION'
  | 'DUPLICATE'
  | 'PRECONDITION_FAILED'
  | 'PRECONDITION_REQUIRED'
  | 'VALIDATION_ERROR'
  | 'INTERNAL_ERROR'
  | 'TEMPORARY_UNAVAILABLE'
  | (string & {})

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string,
    readonly details: ApiErrorDetail[] = [],
    readonly requestId?: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export const isApiError = (error: unknown): error is ApiError =>
  error instanceof ApiError

/** true khi phiên hết hạn hoặc thiếu quyền: giao diện hiện trạng thái "không có quyền". */
/** Dữ liệu đã bị người khác sửa (If-Match sai hoặc version cũ): cần tải lại trước khi sửa tiếp. */
export const isStaleError = (error: unknown) =>
  isApiError(error) &&
  (error.code === 'PRECONDITION_FAILED' || error.code === 'STALE_VERSION')

export const isAccessError = (error: unknown) =>
  isApiError(error) && (error.status === 401 || error.status === 403)

/**
 * Module chưa có backend dùng dữ liệu giả (`mock-api.ts`) khi cờ này bật; đặt VITE_USE_MOCK_API=false
 * để gọi API thật. Module đã có backend (auth, kho) luôn gọi API thật.
 */
export const USE_MOCK_API = import.meta.env.VITE_USE_MOCK_API !== 'false'

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  withCredentials: true,
  timeout: 10000,
})

http.interceptors.response.use(undefined, (error: unknown) => {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as
      | {
          error?: {
            code?: string
            message?: string
            details?: ApiErrorDetail[]
            request_id?: string
          }
        }
      | undefined
    const status = error.response?.status ?? 0
    // Phiên hết hạn khi đang dùng trang quản trị: về trang đăng nhập rồi quay lại đúng chỗ.
    const url = error.config?.url ?? ''
    if (
      status === 401 &&
      !url.startsWith('/auth/') &&
      typeof window !== 'undefined' &&
      window.location.pathname.startsWith('/admin')
    ) {
      const back = window.location.pathname + window.location.search
      window.location.assign('/login?redirect=' + encodeURIComponent(back))
    }
    throw new ApiError(
      status,
      body?.error?.code ??
        (status ? 'INTERNAL_ERROR' : 'TEMPORARY_UNAVAILABLE'),
      body?.error?.message ?? 'Không thể kết nối máy chủ.',
      body?.error?.details ?? [],
      body?.error?.request_id,
    )
  }
  throw error
})

/** Bỏ các tham số rỗng để query string gọn như đặc tả. */
export function cleanParams<T extends object>(params: T) {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== '',
    ),
  )
}
