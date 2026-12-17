import type { ReactNode } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Skeleton, Tooltip } from 'antd'
import {
  ArrowLeftOutlined,
  ClockCircleOutlined,
  HistoryOutlined,
  InfoCircleOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons'
import { formatDateTime } from '../../../../lib/format'
import { QueryErrorState } from '../../../../modules/admin/states'
import {
  CoverPlaceholder,
  StockLevelTag,
} from '../../../../modules/inventory/components/stock-level-tag'
import { inventoryDetailQuery } from '../../../../modules/inventory/queries'
import {
  formatLabel,
  type InventoryView,
} from '../../../../modules/inventory/types'
import { WarehouseStatusTag } from '../../../../modules/warehouse/components/warehouse-status-tag'
import { warehouseDetailQuery } from '../../../../modules/warehouse/queries'

export const Route = createFileRoute(
  '/admin/inventory/$warehouseId/$variantId',
)({
  staticData: { crumbs: ['Quản lý kho', 'Tồn kho', 'Chi tiết tồn kho'] },
  head: () => ({ meta: [{ title: 'Chi tiết tồn kho | UniBook' }] }),
  component: InventoryDetailPage,
})

const qty = (n: number) => n.toLocaleString('vi-VN')

function InventoryDetailPage() {
  const { warehouseId, variantId } = Route.useParams()
  const query = useQuery(inventoryDetailQuery(warehouseId, variantId))

  if (query.isPending)
    return (
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <Skeleton active paragraph={{ rows: 1 }} />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="rounded-xl border border-[#E2E8F0] bg-white p-5"
            >
              <Skeleton active paragraph={{ rows: 1 }} />
            </div>
          ))}
        </div>
      </div>
    )

  if (query.isError)
    return (
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <BackToList />
        <QueryErrorState
          error={query.error}
          subject="chi tiết tồn kho"
          onRetry={() => query.refetch()}
        />
      </div>
    )

  return <InventoryDetail row={query.data} />
}

function BackToList() {
  return (
    <Link to="/admin/inventory">
      <Button icon={<ArrowLeftOutlined />}>Quay lại danh sách tồn kho</Button>
    </Link>
  )
}

/** Mở lịch sử biến động đã lọc theo kho và SKU này. */
function MovementHistoryButton({ row }: { row: InventoryView }) {
  return (
    <Link
      to="/admin/stock-movements"
      search={{ warehouse_id: Number(row.warehouse_id), sku: row.sku }}
    >
      <Button type="primary" icon={<HistoryOutlined />}>
        Xem lịch sử biến động kho
      </Button>
    </Link>
  )
}

function InventoryDetail({ row }: { row: InventoryView }) {
  const warehouse = useQuery(warehouseDetailQuery(row.warehouse_id))
  const availableColor =
    row.available_qty === 0
      ? 'text-red-600'
      : row.low_stock
        ? 'text-amber-700'
        : 'text-[#006A63]'

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
        <div className="flex items-start gap-3">
          <Tooltip title="Quay lại danh sách tồn kho">
            <Link
              to="/admin/inventory"
              aria-label="Quay lại danh sách tồn kho"
              className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50 hover:text-[#0F172A]"
            >
              <ArrowLeftOutlined />
            </Link>
          </Tooltip>
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                Chi tiết tồn kho
              </h1>
              <StockLevelTag low={row.low_stock} />
            </div>
            <p className="mt-1 text-sm text-[#475569]">
              Thông tin chi tiết số lượng tồn kho của biến thể vật lý tại kho
              lưu trữ (chế độ chỉ xem).
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <BackToList />
          <MovementHistoryButton row={row} />
        </div>
      </div>

      {row.id === null && (
        <Alert
          type="info"
          showIcon
          message="SKU này chưa phát sinh tồn tại kho đã chọn. Số lượng hiển thị là 0."
        />
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Tồn thực tế"
          hint="Số lượng vật lý hiện có tại kho."
          value={qty(row.quantity_on_hand)}
          caption="Số lượng vật lý hiện có tại kho"
        />
        <StatCard
          label="Giữ chỗ"
          hint="Số lượng đã phân bổ cho phiếu xuất nhưng chưa xuất khỏi kho."
          value={qty(row.quantity_reserved)}
          caption="Đang phân bổ cho phiếu xuất"
        />
        <StatCard
          label="Tồn khả dụng"
          hint="Số lượng có thể sử dụng = Tồn thực tế − Giữ chỗ."
          value={qty(row.available_qty)}
          valueClass={availableColor}
          caption="Tồn thực tế − Giữ chỗ"
        />
        <StatCard
          label="Ngưỡng tồn"
          hint="Khi tồn khả dụng thấp hơn ngưỡng này, dòng tồn được đánh dấu Dưới ngưỡng."
          value={qty(row.reorder_point)}
          caption="Mức cảnh báo tồn kho tối thiểu"
        />
      </div>

      <AllocationBar row={row} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card
          title="Thông tin ấn phẩm"
          extra={
            <span className="inline-flex whitespace-nowrap rounded-md border border-[#E2E8F0] bg-slate-50 px-2 py-0.5 text-xs font-medium text-[#0F172A]">
              Biến thể vật lý
            </span>
          }
        >
          <div className="flex gap-4">
            <CoverPlaceholder size="lg" />
            <div className="min-w-0 flex-1 space-y-3">
              <div>
                <div className="text-xs text-[#475569]">Tên ấn phẩm</div>
                <div className="font-semibold text-[#0F172A]">{row.title}</div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Mã SKU" mono>
                  {row.sku}
                </Field>
                <Field label="Định dạng">{formatLabel(row.format)}</Field>
              </div>
            </div>
          </div>
        </Card>

        <Card
          title="Thông tin kho lưu trữ"
          extra={
            warehouse.data && (
              <WarehouseStatusTag status={warehouse.data.status} />
            )
          }
        >
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Mã kho" mono>
                {row.warehouse_code}
              </Field>
              <Field label="Tên kho">
                <Link
                  to="/admin/warehouses/$warehouseId"
                  params={{ warehouseId: row.warehouse_id }}
                  className="text-[#0F172A] hover:text-[#006A63]"
                >
                  {row.warehouse_name}
                </Link>
              </Field>
            </div>
            <Field label="Địa chỉ">
              {warehouse.isPending ? (
                <Skeleton.Input active size="small" block />
              ) : (
                (warehouse.data?.address ?? '—')
              )}
            </Field>
          </div>
        </Card>
      </div>

      <section className="flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-slate-50 text-[#475569]">
            <ClockCircleOutlined />
          </div>
          <div>
            <div className="text-xs text-[#475569]">
              Thời điểm cập nhật gần nhất
            </div>
            <div className="text-sm font-semibold tabular-nums text-[#0F172A]">
              {row.updated_at
                ? formatDateTime(row.updated_at)
                : 'Chưa phát sinh tồn'}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/admin/inventory">
            <Button icon={<UnorderedListOutlined />}>
              Quay lại danh sách tồn kho
            </Button>
          </Link>
          <MovementHistoryButton row={row} />
        </div>
      </section>
    </div>
  )
}

function StatCard({
  label,
  hint,
  value,
  caption,
  valueClass = 'text-[#0F172A]',
}: {
  label: string
  hint: string
  value: string
  caption: string
  valueClass?: string
}) {
  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
          {label}
        </span>
        <Tooltip title={hint}>
          <InfoCircleOutlined
            className="text-slate-400"
            aria-label={`Giải thích ${label}`}
          />
        </Tooltip>
      </div>
      <div
        className={`mt-2 text-3xl font-bold tabular-nums tracking-tight ${valueClass}`}
      >
        {value}
      </div>
      <div className="mt-1 text-xs text-[#475569]">{caption}</div>
    </section>
  )
}

/** Tỷ lệ khả dụng / giữ chỗ trên tồn thực tế. */
function AllocationBar({ row }: { row: InventoryView }) {
  const onHand = row.quantity_on_hand
  const percent = (n: number) =>
    onHand === 0 ? 0 : Math.round((n / onHand) * 100)
  const availablePct = percent(row.available_qty)
  const reservedPct = onHand === 0 ? 0 : 100 - availablePct
  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-[#0F172A]">
          Tỷ lệ phân bổ tồn thực tế
        </span>
        <div className="flex items-center gap-4 text-[#475569]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#2B6B60]" />
            Khả dụng:{' '}
            <b className="tabular-nums text-[#0F172A]">
              {qty(row.available_qty)} ({availablePct}%)
            </b>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
            Giữ chỗ:{' '}
            <b className="tabular-nums text-[#0F172A]">
              {qty(row.quantity_reserved)} ({reservedPct}%)
            </b>
          </span>
        </div>
      </div>
      <div
        className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-slate-100"
        role="img"
        aria-label={`Khả dụng ${availablePct}%, giữ chỗ ${reservedPct}%`}
      >
        <div className="bg-[#2B6B60]" style={{ width: `${availablePct}%` }} />
        <div className="bg-amber-400" style={{ width: `${reservedPct}%` }} />
      </div>
    </section>
  )
}

function Card({
  title,
  extra,
  children,
}: {
  title: string
  extra?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
        <h2 className="text-base font-semibold text-[#0F172A]">{title}</h2>
        {extra}
      </div>
      {children}
    </section>
  )
}

function Field({
  label,
  mono,
  children,
}: {
  label: string
  mono?: boolean
  children: ReactNode
}) {
  return (
    <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-2">
      <div className="text-xs text-[#475569]">{label}</div>
      <div
        className={`mt-0.5 text-sm font-medium text-[#0F172A] ${mono ? 'mono' : ''}`}
      >
        {children}
      </div>
    </div>
  )
}
