import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Button, Select, Table, type TableProps } from 'antd'
import {
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  SlidersOutlined,
} from '@ant-design/icons'
import { formatDateTime } from '../../../lib/format'
import {
  assignedWarehouseIds,
  canOperateWarehouse,
  permissions,
  useCurrentUser,
} from '../../../modules/admin/current-user'
import { QueryErrorState } from '../../../modules/admin/states'
import { AdjustmentStatusTag } from '../../../modules/stock-adjustment/components/adjustment-status-tag'
import { adjustmentListQuery } from '../../../modules/stock-adjustment/queries'
import {
  ADJUSTMENT_STATUS_LABELS,
  ADJUSTMENT_STATUSES,
  isOwnAdjustment,
  type Adjustment,
  type AdjustmentStatus,
} from '../../../modules/stock-adjustment/types'
import { warehouseListQuery } from '../../../modules/warehouse/queries'

// Bộ lọc nằm trên URL (giống query của API-039).
interface AdjustmentListSearch {
  warehouse_id?: number
  status?: AdjustmentStatus
  page?: number
  limit?: number
}

const PAGE_SIZES = [20, 50, 100] as const
const DEFAULT_LIMIT = 20

const positiveInt = (value: unknown) => {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : undefined
}

export const Route = createFileRoute('/admin/stock-adjustments/')({
  validateSearch: (search: Record<string, unknown>): AdjustmentListSearch => {
    const limit = positiveInt(search.limit)
    return {
      warehouse_id: positiveInt(search.warehouse_id),
      status: ADJUSTMENT_STATUSES.includes(search.status as AdjustmentStatus)
        ? (search.status as AdjustmentStatus)
        : undefined,
      page: positiveInt(search.page),
      limit: limit && PAGE_SIZES.some((n) => n === limit) ? limit : undefined,
    }
  },
  staticData: { crumbs: ['Quản lý kho', 'Điều chỉnh tồn kho'] },
  head: () => ({ meta: [{ title: 'Điều chỉnh tồn kho | UniBook' }] }),
  component: AdjustmentListPage,
})

const statusOptions = [
  { value: '', label: 'Tất cả trạng thái' },
  ...ADJUSTMENT_STATUSES.map((value) => ({
    value,
    label: ADJUSTMENT_STATUS_LABELS[value],
  })),
]

const actionClass =
  'inline-flex h-8 items-center whitespace-nowrap rounded-lg px-2.5 text-xs transition-colors'
const outline = `${actionClass} border border-[#E2E8F0] bg-white font-medium text-[#0F172A] hover:bg-slate-50 hover:text-[#0F172A]`

function AdjustmentListPage() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const user = useCurrentUser()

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
    adjustmentListQuery({
      warehouse_id: effectiveWarehouseId,
      status: search.status,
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

  const setFilter = (patch: Partial<AdjustmentListSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch, page: undefined }) })
  const hasFilters = Boolean(
    (!lockedWarehouseId && search.warehouse_id) || search.status,
  )
  const resetFilters = () => navigate({ search: {} })

  if (query.isError && !query.data)
    return (
      <>
        <PageHeader />
        <QueryErrorState
          error={query.error}
          subject="danh sách đề xuất điều chỉnh"
          onRetry={() => query.refetch()}
        />
      </>
    )

  const detail = (a: Adjustment) => ({
    to: '/admin/stock-adjustments/$adjustmentId' as const,
    params: { adjustmentId: a.id },
  })

  const columns: TableProps<Adjustment>['columns'] = [
    {
      title: 'Mã đề xuất',
      dataIndex: 'adjustment_code',
      width: 130,
      render: (code: string, a) => (
        <Link
          {...detail(a)}
          className="mono whitespace-nowrap text-xs font-semibold text-[#1E293B] hover:text-[#006A63]"
        >
          {code}
        </Link>
      ),
    },
    {
      title: 'Kho điều chỉnh',
      key: 'warehouse',
      width: 190,
      render: (_, a) => (
        <div>
          <div className="whitespace-nowrap text-xs font-semibold text-[#0F172A]">
            {a.warehouse_code}
          </div>
          <div className="text-xs leading-snug text-[#475569]">
            {a.warehouse_name}
          </div>
        </div>
      ),
    },
    {
      title: <span className="whitespace-normal">Phiếu kiểm kê liên quan</span>,
      dataIndex: 'stocktake_code',
      width: 110,
      render: (code: string | null) =>
        code ? (
          <span className="mono text-xs font-semibold text-[#006A63]">
            {code}
          </span>
        ) : (
          <span className="text-[#475569]">—</span>
        ),
    },
    {
      title: 'Lý do điều chỉnh',
      dataIndex: 'reason',
      render: (reason: string) => (
        <span className="line-clamp-2 text-xs leading-snug text-[#0F172A]">
          {reason}
        </span>
      ),
    },
    {
      title: 'Người lập',
      dataIndex: 'created_by_name',
      width: 140,
      render: (name: string) => (
        <span className="whitespace-nowrap text-xs font-medium text-[#0F172A]">
          {name}
        </span>
      ),
    },
    {
      title: 'Thời gian lập',
      dataIndex: 'created_at',
      width: 130,
      render: (iso: string) => (
        <span className="whitespace-nowrap text-xs tabular-nums text-[#475569]">
          {formatDateTime(iso)}
        </span>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 120,
      render: (status: AdjustmentStatus) => (
        <AdjustmentStatusTag status={status} />
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      align: 'right',
      width: 190,
      render: (_, a) => (
        <div className="inline-flex items-center justify-end gap-1.5">
          {a.status === 'APPROVED' ? (
            <Link {...detail(a)} className={outline}>
              Xem kết quả
            </Link>
          ) : (
            <Link {...detail(a)} className={outline}>
              Xem chi tiết
            </Link>
          )}
          {a.status === 'DRAFT' &&
            canOperateWarehouse(user, a.warehouse_id) && (
              <Link
                {...detail(a)}
                className={`${actionClass} bg-[#006A63] font-semibold text-white hover:bg-[#005550] hover:text-white`}
              >
                Chỉnh sửa
              </Link>
            )}
          {a.status === 'PENDING_APPROVAL' &&
            permissions.approveStockAdjustments(user, a.warehouse_id) &&
            !isOwnAdjustment(a, user.id) && (
              <Link
                {...detail(a)}
                className={`${actionClass} bg-[#1E293B] font-semibold text-white hover:bg-[#0F172A] hover:text-white`}
              >
                Xét duyệt
              </Link>
            )}
        </div>
      ),
    },
  ]

  const total = query.data?.meta.total ?? 0

  return (
    <>
      <PageHeader />
      <section className="flex flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-sm">
        <div className="space-y-3 border-b border-[#E2E8F0] bg-slate-50/50 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="grid flex-1 grid-cols-1 gap-3 sm:max-w-2xl sm:grid-cols-2">
              <label>
                <span className="mb-1 block text-xs font-medium text-[#475569]">
                  Kho điều chỉnh
                </span>
                <Select
                  className="w-full"
                  aria-label="Lọc theo kho điều chỉnh"
                  options={warehouseOptions}
                  loading={warehouses.isPending && !lockedFallbackOption.length}
                  value={effectiveWarehouseId ?? ''}
                  disabled={Boolean(lockedWarehouseId)}
                  onChange={(v) =>
                    setFilter({ warehouse_id: v ? Number(v) : undefined })
                  }
                  showSearch
                  optionFilterProp="label"
                />
              </label>
              <label>
                <span className="mb-1 block text-xs font-medium text-[#475569]">
                  Trạng thái đề xuất
                </span>
                <Select
                  className="w-full"
                  aria-label="Lọc theo trạng thái đề xuất"
                  options={statusOptions}
                  value={search.status ?? ''}
                  onChange={(v) =>
                    setFilter({ status: (v || undefined) as AdjustmentStatus })
                  }
                />
              </label>
            </div>
            <Button
              className="sm:ml-auto"
              icon={<ReloadOutlined />}
              onClick={resetFilters}
              disabled={!hasFilters}
            >
              Đặt lại bộ lọc
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#475569]">
            <span className="font-medium tabular-nums">
              {query.data
                ? `Tìm thấy ${total} đề xuất điều chỉnh phù hợp`
                : ' '}
            </span>
            <span>Xem danh sách không làm thay đổi số lượng tồn kho</span>
          </div>
        </div>

        <Table<Adjustment>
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
            locale: { items_per_page: '/ trang' },
            showTotal: (t, [from, to]) =>
              t ? `Hiển thị ${from}–${to} trên ${t} đề xuất điều chỉnh` : '',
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
    </>
  )
}

function PageHeader() {
  const user = useCurrentUser()
  return (
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
          Danh sách đề xuất điều chỉnh tồn kho
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Theo dõi và quản lý các đề xuất tăng, giảm số lượng tồn kho.
        </p>
      </div>
      {permissions.manageStockAdjustments(user) && (
        <Link to="/admin/stock-adjustments/new">
          <Button type="primary" size="large" icon={<PlusOutlined />}>
            Tạo đề xuất điều chỉnh
          </Button>
        </Link>
      )}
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
  const user = useCurrentUser()
  return filtered ? (
    <div className="py-8 text-center">
      <SearchOutlined className="text-4xl text-slate-300" />
      <p className="mt-2 text-sm font-semibold text-[#0F172A]">
        Không tìm thấy đề xuất điều chỉnh phù hợp
      </p>
      <p className="mt-1 text-xs text-[#475569]">
        Hãy thử thay đổi bộ lọc kho hoặc trạng thái đang chọn.
      </p>
      <Button className="mt-4" icon={<ReloadOutlined />} onClick={onReset}>
        Đặt lại bộ lọc
      </Button>
    </div>
  ) : (
    <div className="py-8 text-center">
      <SlidersOutlined className="text-4xl text-slate-300" />
      <p className="mt-2 text-sm font-semibold text-[#0F172A]">
        Chưa có đề xuất điều chỉnh tồn kho nào
      </p>
      <p className="mt-1 text-xs text-[#475569]">
        Tạo đề xuất điều chỉnh mới để bắt đầu.
      </p>
      {permissions.manageStockAdjustments(user) && (
        <Link to="/admin/stock-adjustments/new">
          <Button className="mt-4" type="primary" icon={<PlusOutlined />}>
            Tạo đề xuất điều chỉnh
          </Button>
        </Link>
      )}
    </div>
  )
}
