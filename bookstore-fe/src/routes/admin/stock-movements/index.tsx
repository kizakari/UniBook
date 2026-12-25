import { useEffect, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  Button,
  Descriptions,
  Input,
  Modal,
  Select,
  Skeleton,
  Table,
  Tooltip,
  type TableProps,
} from 'antd'
import {
  EyeOutlined,
  HistoryOutlined,
  LockOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import { formatDateTime } from '../../../lib/format'
import {
  assignedWarehouseIds,
  useCurrentUser,
} from '../../../modules/admin/current-user'
import { QueryErrorState } from '../../../modules/admin/states'
import { formatLabel } from '../../../modules/inventory/types'
import {
  MovementTypeTag,
  QuantityChange,
} from '../../../modules/stock-movement/components/movement-type-tag'
import {
  movementDetailQuery,
  movementListQuery,
} from '../../../modules/stock-movement/queries'
import {
  MOVEMENT_TYPE_LABELS,
  MOVEMENT_TYPES,
  type Movement,
  type MovementType,
} from '../../../modules/stock-movement/types'
import { warehouseListQuery } from '../../../modules/warehouse/queries'

// Bộ lọc nằm trên URL (giống query của API-044).
interface MovementSearch {
  sku?: string
  warehouse_id?: number
  movement_type?: MovementType
  from?: string
  to?: string
  page?: number
  limit?: number
}

const PAGE_SIZES = [20, 50, 100] as const
const DEFAULT_LIMIT = 20
const DATE = /^\d{4}-\d{2}-\d{2}$/

const positiveInt = (value: unknown) => {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : undefined
}
const dateParam = (value: unknown) =>
  typeof value === 'string' && DATE.test(value) ? value : undefined

export const Route = createFileRoute('/admin/stock-movements/')({
  validateSearch: (search: Record<string, unknown>): MovementSearch => {
    const limit = positiveInt(search.limit)
    let from = dateParam(search.from)
    let to = dateParam(search.to)
    if (from && to && from > to) [from, to] = [to, from]
    return {
      sku:
        typeof search.sku === 'string' && search.sku.trim()
          ? search.sku.slice(0, 50)
          : undefined,
      warehouse_id: positiveInt(search.warehouse_id),
      movement_type: MOVEMENT_TYPES.includes(
        search.movement_type as MovementType,
      )
        ? (search.movement_type as MovementType)
        : undefined,
      from,
      to,
      page: positiveInt(search.page),
      limit: limit && PAGE_SIZES.some((n) => n === limit) ? limit : undefined,
    }
  },
  staticData: { crumbs: ['Quản lý kho', 'Lịch sử biến động kho'] },
  head: () => ({ meta: [{ title: 'Lịch sử biến động kho | UniBook' }] }),
  component: MovementHistoryPage,
})

const typeOptions = [
  { value: '', label: 'Tất cả loại' },
  ...MOVEMENT_TYPES.map((value) => ({
    value,
    label: MOVEMENT_TYPE_LABELS[value],
  })),
]

const qty = (n: number) => n.toLocaleString('vi-VN')

function MovementHistoryPage() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const user = useCurrentUser()
  const [viewing, setViewing] = useState<string | null>(null)

  const allowedWhIds = assignedWarehouseIds(user)
  const lockedWarehouseId =
    allowedWhIds !== 'ALL' && allowedWhIds.length === 1
      ? allowedWhIds[0]
      : undefined
  const effectiveWarehouseId =
    lockedWarehouseId ??
    (search.warehouse_id &&
    (allowedWhIds === 'ALL' ||
      allowedWhIds.includes(search.warehouse_id.toString()))
      ? search.warehouse_id.toString()
      : undefined)

  const page = search.page ?? 1
  const limit = search.limit ?? DEFAULT_LIMIT
  const query = useQuery(
    movementListQuery({
      sku: search.sku,
      warehouse_id: effectiveWarehouseId,
      movement_type: search.movement_type,
      from: search.from,
      to: search.to,
      page,
      limit,
    }),
  )
  const warehouses = useQuery(warehouseListQuery({ page: 1, limit: 100 }))
  const visibleWarehouses = (warehouses.data?.data ?? []).filter(
    (w) => allowedWhIds === 'ALL' || allowedWhIds.includes(w.id),
  )
  const lockedFallbackOption =
    lockedWarehouseId &&
    !visibleWarehouses.some((w) => w.id === lockedWarehouseId)
      ? (() => {
          const a = (user.assignments ?? []).find(
            (x) =>
              x.scope_type === 'WAREHOUSE' && x.scope_id === lockedWarehouseId,
          )
          return [
            {
              value: lockedWarehouseId,
              label: a?.scope_code
                ? `${a.scope_code} – ${a.scope_name ?? a.scope_code}`
                : `Kho #${lockedWarehouseId}`,
            },
          ]
        })()
      : []
  const warehouseOptions = [
    ...(lockedWarehouseId
      ? []
      : [
          {
            value: '',
            label:
              allowedWhIds === 'ALL'
                ? 'Tất cả kho'
                : 'Tất cả kho được phân công',
          },
        ]),
    ...visibleWarehouses.map((w) => ({
      value: w.id,
      label: `${w.code} – ${w.name}`,
    })),
    ...lockedFallbackOption,
  ]

  // Ô SKU lọc sau 300 ms ngừng gõ.
  const [sku, setSku] = useState(search.sku ?? '')
  useEffect(() => setSku(search.sku ?? ''), [search.sku])
  useEffect(() => {
    const next = sku.trim() || undefined
    if (next === search.sku) return
    const timer = setTimeout(
      () =>
        navigate({
          search: (prev) => ({ ...prev, sku: next, page: undefined }),
          replace: true,
        }),
      300,
    )
    return () => clearTimeout(timer)
  }, [sku, search.sku, navigate])

  const setFilter = (patch: Partial<MovementSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch, page: undefined }) })
  const hasFilters = Boolean(
    search.sku ||
    (!lockedWarehouseId && search.warehouse_id) ||
    search.movement_type ||
    search.from ||
    search.to,
  )
  const resetFilters = () => {
    setSku('')
    navigate({ search: {} })
  }

  if (query.isError && !query.data)
    return (
      <>
        <PageHeader />
        <QueryErrorState
          error={query.error}
          subject="lịch sử biến động kho"
          onRetry={() => query.refetch()}
        />
      </>
    )

  const columns: TableProps<Movement>['columns'] = [
    {
      title: 'Thời gian',
      dataIndex: 'created_at',
      width: 125,
      render: (iso: string) => (
        <span className="whitespace-nowrap text-xs tabular-nums text-[#475569]">
          {formatDateTime(iso)}
        </span>
      ),
    },
    {
      title: 'SKU & ấn phẩm',
      key: 'sku',
      width: 200,
      render: (_, m) => (
        <div className="min-w-0">
          <div className="mono text-xs font-bold text-[#1E293B]">{m.sku}</div>
          <div
            className="max-w-[200px] truncate text-xs text-[#475569]"
            title={m.title}
          >
            {m.title}
          </div>
        </div>
      ),
    },
    {
      title: 'Kho',
      dataIndex: 'warehouse_code',
      width: 100,
      render: (code: string, m) => (
        <Tooltip title={m.warehouse_name}>
          <span className="whitespace-nowrap text-xs font-semibold text-[#0F172A]">
            {code}
          </span>
        </Tooltip>
      ),
    },
    {
      title: 'Loại',
      dataIndex: 'movement_type',
      width: 110,
      render: (t: MovementType) => <MovementTypeTag type={t} />,
    },
    {
      title: 'Tồn trước',
      dataIndex: 'quantity_before',
      align: 'right',
      width: 90,
      render: (n: number) => <span className="tabular-nums">{qty(n)}</span>,
    },
    {
      title: 'Thay đổi',
      dataIndex: 'quantity_change',
      align: 'right',
      width: 90,
      render: (n: number) => <QuantityChange value={n} />,
    },
    {
      title: 'Tồn sau',
      dataIndex: 'quantity_after',
      align: 'right',
      width: 90,
      render: (n: number) => (
        <span className="font-bold tabular-nums text-[#0F172A]">{qty(n)}</span>
      ),
    },
    {
      title: 'Chứng từ',
      dataIndex: 'source_code',
      width: 120,
      render: (code: string, m) => <SourceLink movement={m} code={code} />,
    },
    {
      title: 'Người thực hiện',
      dataIndex: 'created_by_name',
      width: 125,
      render: (name: string) => (
        <span className="whitespace-nowrap text-xs text-[#0F172A]">{name}</span>
      ),
    },
    {
      title: 'Chi tiết',
      key: 'detail',
      align: 'center',
      width: 70,
      render: (_, m) => (
        <Tooltip title="Xem chi tiết biến động">
          <Button
            type="text"
            icon={<EyeOutlined />}
            aria-label={`Xem chi tiết biến động ${m.sku} lúc ${formatDateTime(m.created_at)}`}
            onClick={() => setViewing(m.id)}
          />
        </Tooltip>
      ),
    },
  ]

  const total = query.data?.meta.total ?? 0

  return (
    <>
      <PageHeader />
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
          <label>
            <span className="mb-1 block text-xs font-medium text-[#475569]">
              Tìm kiếm mã SKU
            </span>
            <Input
              allowClear
              prefix={<SearchOutlined className="text-slate-400" />}
              placeholder="Nhập mã SKU..."
              aria-label="Tìm kiếm mã SKU"
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              maxLength={50}
            />
          </label>
          <label>
            <span className="mb-1 block text-xs font-medium text-[#475569]">
              Kho
            </span>
            <Select
              className="w-full"
              aria-label="Lọc theo kho"
              options={warehouseOptions}
              loading={warehouses.isPending && !lockedFallbackOption.length}
              value={effectiveWarehouseId ?? ''}
              disabled={Boolean(lockedWarehouseId)}
              onChange={(v) =>
                setFilter({ warehouse_id: v ? Number(v) : undefined })
              }
              showSearch
              optionFilterProp="label"
              popupMatchSelectWidth={false}
            />
          </label>
          <label>
            <span className="mb-1 block text-xs font-medium text-[#475569]">
              Loại biến động
            </span>
            <Select
              className="w-full"
              aria-label="Lọc theo loại biến động"
              options={typeOptions}
              value={search.movement_type ?? ''}
              onChange={(v) =>
                setFilter({
                  movement_type: (v || undefined) as MovementType,
                })
              }
            />
          </label>
          <label>
            <span className="mb-1 block text-xs font-medium text-[#475569]">
              Từ ngày
            </span>
            <Input
              type="date"
              aria-label="Từ ngày"
              value={search.from ?? ''}
              max={search.to}
              onChange={(e) => setFilter({ from: e.target.value || undefined })}
            />
          </label>
          <label>
            <span className="mb-1 block text-xs font-medium text-[#475569]">
              Đến ngày
            </span>
            <Input
              type="date"
              aria-label="Đến ngày"
              value={search.to ?? ''}
              min={search.from}
              onChange={(e) => setFilter({ to: e.target.value || undefined })}
            />
          </label>
          <Button
            icon={<ReloadOutlined />}
            onClick={resetFilters}
            disabled={!hasFilters}
          >
            Đặt lại bộ lọc
          </Button>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
        <span className="tabular-nums">
          {query.data
            ? total
              ? `Hiển thị ${(page - 1) * limit + 1}–${Math.min(page * limit, total)} / ${total} bản ghi phù hợp`
              : 'Không có bản ghi phù hợp'
            : ' '}
        </span>
        <span>Sắp xếp mặc định: Mới nhất lên đầu</span>
      </div>

      <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-sm">
        <Table<Movement>
          rowKey="id"
          size="small"
          columns={columns}
          dataSource={query.data?.data ?? []}
          loading={query.isFetching}
          scroll={{ x: 1120 }}
          locale={{
            emptyText: query.isPending ? (
              ' '
            ) : (
              <EmptyState filtered={hasFilters} onReset={resetFilters} />
            ),
          }}
          pagination={{
            current: page,
            pageSize: limit,
            total,
            hideOnSinglePage: false,
            showSizeChanger: true,
            pageSizeOptions: PAGE_SIZES.map(String),
            locale: { items_per_page: 'dòng / trang' },
            onChange: (nextPage, nextLimit) =>
              navigate({
                search: (prev) => ({
                  ...prev,
                  page:
                    nextLimit !== limit || nextPage === 1
                      ? undefined
                      : nextPage,
                  limit: nextLimit === DEFAULT_LIMIT ? undefined : nextLimit,
                }),
              }),
            className: '!px-4',
          }}
        />
      </section>

      <MovementDetailModal id={viewing} onClose={() => setViewing(null)} />
    </>
  )
}

/** Chứng từ gốc: hiện có màn chi tiết cho đề xuất điều chỉnh; phiếu nhập/xuất chưa làm. */
function SourceLink({ movement, code }: { movement: Movement; code: string }) {
  if (movement.movement_type === 'ADJUSTMENT')
    return (
      <Link
        to="/admin/stock-adjustments/$adjustmentId"
        params={{ adjustmentId: movement.source_id }}
        className="mono whitespace-nowrap text-xs font-semibold text-[#006A63] hover:underline"
      >
        {code}
      </Link>
    )
  return (
    <span className="mono whitespace-nowrap text-xs font-semibold text-[#006A63]">
      {code}
    </span>
  )
}

function PageHeader() {
  return (
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
          Lịch sử biến động kho
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Tra cứu và theo dõi các biến động tăng, giảm tồn kho phát sinh từ
          nghiệp vụ nhập kho, xuất kho và điều chỉnh tồn kho.
        </p>
      </div>
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3 py-1 text-xs font-semibold text-[#0F172A]">
        <LockOutlined /> Dữ liệu chỉ đọc
      </span>
    </div>
  )
}

function EmptyState({
  filtered,
  onReset,
}: {
  filtered: boolean
  onReset: () => void
}) {
  return filtered ? (
    <div className="py-8 text-center">
      <SearchOutlined className="text-4xl text-slate-300" />
      <p className="mt-2 text-sm font-semibold text-[#0F172A]">
        Không tìm thấy biến động phù hợp
      </p>
      <p className="mt-1 text-xs text-[#475569]">
        Hãy thử thay đổi mã SKU, kho, loại biến động hoặc khoảng thời gian.
      </p>
      <Button className="mt-4" icon={<ReloadOutlined />} onClick={onReset}>
        Đặt lại bộ lọc
      </Button>
    </div>
  ) : (
    <div className="py-8 text-center">
      <HistoryOutlined className="text-4xl text-slate-300" />
      <p className="mt-2 text-sm font-semibold text-[#0F172A]">
        Chưa có biến động tồn kho
      </p>
      <p className="mt-1 text-xs text-[#475569]">
        Biến động được ghi nhận khi phiếu nhập, xuất hoặc đề xuất điều chỉnh
        được duyệt.
      </p>
    </div>
  )
}

/** UC-WH-24 / API-045: chi tiết một biến động. */
function MovementDetailModal({
  id,
  onClose,
}: {
  id: string | null
  onClose: () => void
}) {
  const query = useQuery({
    ...movementDetailQuery(id ?? ''),
    enabled: Boolean(id),
  })
  const m = query.data
  return (
    <Modal
      title="Chi tiết biến động kho"
      open={Boolean(id)}
      onCancel={onClose}
      footer={<Button onClick={onClose}>Đóng</Button>}
      width={620}
      destroyOnHidden
    >
      {query.isPending ? (
        <Skeleton active paragraph={{ rows: 6 }} />
      ) : query.isError || !m ? (
        <QueryErrorState
          error={query.error}
          subject="chi tiết biến động"
          onRetry={() => query.refetch()}
        />
      ) : (
        <Descriptions
          column={2}
          size="small"
          bordered
          items={[
            {
              key: 'time',
              label: 'Thời gian',
              children: formatDateTime(m.created_at),
            },
            {
              key: 'type',
              label: 'Loại',
              children: <MovementTypeTag type={m.movement_type} />,
            },
            {
              key: 'sku',
              label: 'SKU',
              span: 2,
              children: (
                <div>
                  <span className="mono font-semibold">{m.sku}</span>
                  <div className="text-xs text-[#475569]">
                    {m.title} · {formatLabel(m.format)}
                  </div>
                </div>
              ),
            },
            {
              key: 'warehouse',
              label: 'Kho',
              span: 2,
              children: `${m.warehouse_code} – ${m.warehouse_name}`,
            },
            {
              key: 'before',
              label: 'Tồn trước',
              children: qty(m.quantity_before),
            },
            {
              key: 'change',
              label: 'Thay đổi',
              children: <QuantityChange value={m.quantity_change} />,
            },
            {
              key: 'after',
              label: 'Tồn sau',
              children: <b>{qty(m.quantity_after)}</b>,
            },
            {
              key: 'version',
              label: 'Phiên bản tồn',
              children: <span className="mono">{m.stock_version}</span>,
            },
            {
              key: 'source',
              label: 'Chứng từ',
              children: <SourceLink movement={m} code={m.source_code} />,
            },
            {
              key: 'actor',
              label: 'Người thực hiện',
              children: m.created_by_name,
            },
            {
              key: 'note',
              label: 'Ghi chú',
              span: 2,
              children: m.note || '—',
            },
          ]}
        />
      )}
    </Modal>
  )
}
