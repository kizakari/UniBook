import { formatDateTime } from '../../../lib/format'
import type { Warehouse } from '../types'
import { WarehouseStatusTag } from './warehouse-status-tag'

export function SystemInfoCard({ warehouse }: { warehouse: Warehouse }) {
  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
      <h2 className="border-b border-[#E2E8F0] pb-4 text-base font-semibold text-[#0F172A]">
        Thông tin hệ thống
      </h2>
      <div className="border-b border-[#E2E8F0] py-4">
        <div className="mb-1.5 text-xs text-[#475569]">Trạng thái</div>
        <WarehouseStatusTag status={warehouse.status} />
      </div>
      <dl className="grid grid-cols-2 gap-4 pt-4 text-sm">
        <div>
          <dt className="text-xs text-[#475569]">Ngày tạo</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {formatDateTime(warehouse.created_at)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[#475569]">Cập nhật gần nhất</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {formatDateTime(warehouse.updated_at)}
          </dd>
        </div>
      </dl>
    </section>
  )
}
