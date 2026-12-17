import { Button } from 'antd'
import { LockOutlined, WarningOutlined } from '@ant-design/icons'
import { isAccessError, isApiError } from '../../lib/api/client'

/** Thẻ trạng thái lỗi dùng chung cho màn hình admin: 401/403 hiện khóa, lỗi khác cho thử lại. */
export function QueryErrorState({
  error,
  onRetry,
  subject,
}: {
  error: unknown
  onRetry?: () => void
  subject: string
}) {
  const access = isAccessError(error)
  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-white px-6 py-12 text-center shadow-sm">
      <div
        className={`mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full text-xl ${access ? 'bg-red-50 text-[#EF4444]' : 'bg-amber-50 text-amber-600'}`}
      >
        {access ? <LockOutlined /> : <WarningOutlined />}
      </div>
      <h2 className="text-base font-semibold text-[#0F172A]">
        {access
          ? 'Không có quyền truy cập hoặc phiên đăng nhập đã hết hạn'
          : `Không thể tải ${subject}`}
      </h2>
      <p className="mx-auto mt-1 max-w-md text-xs text-[#475569]">
        {access
          ? `Tài khoản hiện tại không có quyền xem ${subject} hoặc phiên làm việc đã hết hiệu lực. Vui lòng đăng nhập lại để tiếp tục.`
          : isApiError(error)
            ? error.message
            : 'Đã xảy ra lỗi không xác định.'}
      </p>
      {!access && onRetry && (
        <Button className="mt-4" onClick={onRetry}>
          Thử lại
        </Button>
      )}
    </section>
  )
}
