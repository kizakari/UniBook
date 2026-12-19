import type { ReactNode } from 'react'
import { formatDate } from '../../../lib/format'
import type { Supplier } from '../types'
import { SupplierStatusTag } from './supplier-status-tag'

interface SystemInfoCardProps {
  supplier?: Supplier
  actions?: ReactNode
}

export function SystemInfoCard({ supplier, actions }: SystemInfoCardProps) {
  return (
    <aside className="flex flex-col gap-4 rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
      <div className="border-b border-[#E2E8F0] pb-3">
        <h2 className="text-base font-bold text-[#0F172A]">
          Thông tin hệ thống
        </h2>
      </div>

      <div className="space-y-3 text-xs">
        <div>
          <span className="mb-1.5 block text-[#475569]">Trạng thái</span>
          <SupplierStatusTag status={supplier?.status ?? 'ACTIVE'} />
        </div>

        {supplier ? (
          <div className="grid grid-cols-2 gap-3 border-t border-[#E2E8F0] pt-3">
            <div>
              <span className="block text-[#475569]">Ngày tạo</span>
              <span className="mt-0.5 block font-medium text-[#0F172A] tabular-nums">
                {formatDate(supplier.created_at)}
              </span>
            </div>
            <div>
              <span className="block text-[#475569]">Cập nhật lần cuối</span>
              <span className="mt-0.5 block font-medium text-[#0F172A] tabular-nums">
                {formatDate(supplier.updated_at)}
              </span>
            </div>
          </div>
        ) : (
          <p className="border-t border-[#E2E8F0] pt-3 text-xs text-[#475569]">
            Nhà cung cấp mới sẽ được hệ thống khởi tạo mặc định ở trạng thái
            Đang hoạt động.
          </p>
        )}
      </div>

      {actions && (
        <div className="flex flex-col gap-2 border-t border-[#E2E8F0] pt-4">
          {actions}
        </div>
      )}
    </aside>
  )
}
