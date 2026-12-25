import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Button, Select, Table, type TableProps } from 'antd'
import {
  AuditOutlined,
  EditOutlined,
  EyeOutlined,
  FileSearchOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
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
import { stocktakeListQuery } from '../../../modules/stocktake/queries'
import {
  isOwnStocktake,
  SCOPE_LABELS,
  STOCKTAKE_STATUS_LABELS,
  STOCKTAKE_STATUSES,
  type Stocktake,
  type StocktakeScope,
  type StocktakeStatus,
} from '../../../modules/stocktake/types'
import { warehouseListQuery } from '../../../modules/warehouse/queries'

// Màn WH-05 (Stitch 08-checklist). Bộ lọc nằm trên URL (giống query của API-033).
interface StocktakeListSearch {
  warehouse_id?: number
  status?: StocktakeStatus
  page?: number
  limit?: number
}

const PAGE_SIZES = [20, 50, 100] as const
const DEFAULT_LIMIT = 20

const positiveInt = (value: unknown) => {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : undefined
}

export const Route = createFileRoute('/admin/stocktakes/')({
  validateSearch: (search: Record<string, unknown>): StocktakeListSearch => {
    const limit = positiveInt(search.limit)
    return {
      warehouse_id: positiveInt(search.warehouse_id),
      status: STOCKTAKE_STATUSES.includes(search.status as StocktakeStatus)
        ? (search.status as StocktakeStatus)
        : undefined,
      page: positiveInt(search.page),
      limit: limit && PAGE_SIZES.some((n) => n === limit) ? limit : undefined,
    }
  },
  staticData: { crumbs: ['Quản lý kho', 'Kiểm kê'] },
  head: () => ({ meta: [{ title: 'Danh sách phiếu kiểm kê | UniBook' }] }),
  component: StocktakeListPage,
})

const statusOptions = [
  { value: '', label: 'Tất cả trạng thái' },
  ...STOCKTAKE_STATUSES.map((value) => ({
    value,
    label: STOCKTAKE_STATUS_LABELS[value],
  })),
]

const actionClass =
  'inline-flex h-8 items-center whitespace-nowrap rounded-lg px-2.5 text-xs transition-colors'
const outline = `${actionClass} border border-[#E2E8F0] bg-white font-medium text-[#0F172A] hover:bg-slate-50 hover:text-[#0F172A]`

function StocktakeListPage() {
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
    stocktakeListQuery({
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

  const setFilter = (patch: Partial<StocktakeListSearch>) =>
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
          subject="danh sách phiếu kiểm kê"
          onRetry={() => query.refetch()}
        />
      </>
    )

  const detail = (st: Stocktake) => ({
    to: '/admin/stocktakes/$stocktakeId' as const,
    params: { stocktakeId: st.id },
  })

  const columns: TableProps<Stocktake>['columns'] = [
    {
      title: 'Mã phiếu',
      dataIndex: 'stocktake_code',
      width: 130,
      render: (code: string, st) => (
        <Link
          {...detail(st)}
          className="mono whitespace-nowrap text-xs font-semibold text-[#1E293B] hover:text-[#006A63]"
        >
          {code}
        </Link>
      ),
    },
    {
      title: 'Kho kiểm kê',
      key: 'warehouse',
      render: (_, st) => (
        <div>
          <div className="text-xs font-semibold leading-snug text-[#0F172A]">
            {st.warehouse_name}
          </div>
          <div className="mono text-[11px] text-[#475569]">
            {st.warehouse_code}
          </div>
        </div>
      ),
    },
    {
      title: 'Phạm vi',
      dataIndex: 'scope',
      width: 100,
      render: (scope: StocktakeScope) => (
        <span
          className={`whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-semibold ${
            scope === 'PARTIAL'
              ? 'border-emerald-200 bg-emerald-50 text-[#006A63]'
              : 'border-[#E2E8F0] bg-slate-100 text-[#334155]'
          }`}
        >
          {SCOPE_LABELS[scope]}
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
      width: 125,
      render: (iso: string) => (
        <span className="whitespace-nowrap text-xs tabular-nums text-[#475569]">
          {formatDateTime(iso)}
        </span>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 115,
      render: (status: StocktakeStatus) => (
        <AdjustmentStatusTag status={status} />
      ),
    },
    {
      title: <span className="whitespace-normal">Cập nhật gần nhất</span>,
      dataIndex: 'updated_at',
      width: 125,
      render: (iso: string) => (
        <span className="whitespace-nowrap text-xs tabular-nums text-[#475569]">
          {formatDateTime(iso)}
        </span>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      align: 'right',
      width: 170,
      render: (_, st) => {
        if (
          st.status === 'DRAFT' &&
          canOperateWarehouse(user, st.warehouse_id)
        )
          return (
            <div className="inline-flex items-center justify-end gap-1.5">
              <Link {...detail(st)} className={outline}>
                <EditOutlined className="mr-1" /> Ghi nhận
              </Link>
            </div>
          )
        if (
          st.status === 'PENDING_APPROVAL' &&
          permissions.approveStocktakes(user, st.warehouse_id) &&
          !isOwnStocktake(st, user.id)
        )
          return (
            <Link
              {...detail(st)}
              className={`${actionClass} bg-[#006A63] font-semibold text-white hover:bg-[#005550] hover:text-white`}
            >
              <FileSearchOutlined className="mr-1" /> Đối chiếu &amp; duyệt
            </Link>
          )
        return (
          <Link {...detail(st)} className={outline}>
            <EyeOutlined className="mr-1" /> Xem chi tiết
          </Link>
        )
      },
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
                  Kho kiểm kê
                </span>
                <Select
                  className="w-full"
                  aria-label="Lọc theo kho kiểm kê"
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
                  Trạng thái phiếu
                </span>
                <Select
                  className="w-full"
                  aria-label="Lọc theo trạng thái phiếu"
                  options={statusOptions}
                  value={search.status ?? ''}
                  onChange={(v) =>
                    setFilter({ status: (v || undefined) as StocktakeStatus })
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
              {query.data ? `Tìm thấy ${total} phiếu kiểm kê phù hợp` : ' '}
            </span>
            <span>Xem danh sách không làm thay đổi số lượng tồn kho</span>
          </div>
        </div>

        <Table<Stocktake>
          rowKey="id"
          size="small"
          columns={columns}
          dataSource={query.data?.data ?? []}
          loading={query.isFetching}
          scroll={{ x: 1060 }}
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
              t ? `Hiển thị ${from}–${to} trên ${t} phiếu kiểm kê` : '',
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

function CreateButtons() {
  const user = useCurrentUser()
  if (!permissions.manageStocktakes(user)) return null
  return (
    <div className="flex flex-wrap gap-2">
      <Link to="/admin/stocktakes/new">
        <Button size="large" icon={<PlusOutlined />}>
          Kiểm kê theo SKU
        </Button>
      </Link>
      <Link to="/admin/stocktakes/new" search={{ scope: 'FULL' }}>
        <Button type="primary" size="large" icon={<PlusOutlined />}>
          Kiểm kê toàn kho
        </Button>
      </Link>
    </div>
  )
}

function PageHeader() {
  return (
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
          Danh sách phiếu kiểm kê
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Theo dõi và quản lý các đợt kiểm kê hàng hóa tại từng kho.
        </p>
      </div>
      <CreateButtons />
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
        Không tìm thấy phiếu kiểm kê phù hợp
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
      <AuditOutlined className="text-4xl text-slate-300" />
      <p className="mt-2 text-sm font-semibold text-[#0F172A]">
        Chưa có phiếu kiểm kê nào
      </p>
      <p className="mt-1 text-xs text-[#475569]">
        Tạo phiếu kiểm kê theo SKU hoặc toàn kho để bắt đầu.
      </p>
      <div className="mt-4 flex justify-center">
        <CreateButtons />
      </div>
    </div>
  )
}
