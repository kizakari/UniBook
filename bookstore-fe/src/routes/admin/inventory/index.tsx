import { useEffect, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Button, Input, Select, Table, Tooltip, type TableProps } from 'antd'
import {
  EyeOutlined,
  InboxOutlined,
  InfoCircleOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import { formatDateTime } from '../../../lib/format'
import {
  allowedScopeIds,
  useCurrentUser,
} from '../../../modules/admin/current-user'
import { QueryErrorState } from '../../../modules/admin/states'
import {
  availableClass,
  CoverPlaceholder,
  StockLevelTag,
} from '../../../modules/inventory/components/stock-level-tag'
import { inventoryListQuery } from '../../../modules/inventory/queries'
import {
  formatLabel,
  INVENTORY_PAGE_SIZE_OPTIONS,
  PHYSICAL_FORMATS,
  type InventoryView,
  type PhysicalFormat,
} from '../../../modules/inventory/types'
import { warehouseListQuery } from '../../../modules/warehouse/queries'

// Bộ lọc nằm trên URL (giống query của API-031) để giữ khi tải lại hoặc chia sẻ link.
interface InventoryListSearch {
  keyword?: string
  /** Số (không phải chuỗi) để URL gọn: ?warehouse_id=3 */
  warehouse_id?: number
  format?: PhysicalFormat
  level?: 'low' | 'ok'
  page?: number
  limit?: number
}

const DEFAULT_LIMIT = 20

const positiveInt = (value: unknown) => {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : undefined
}

export const Route = createFileRoute('/admin/inventory/')({
  validateSearch: (search: Record<string, unknown>): InventoryListSearch => {
    const limit = positiveInt(search.limit)
    return {
      keyword:
        typeof search.keyword === 'string' && search.keyword.trim()
          ? search.keyword.slice(0, 100)
          : undefined,
      warehouse_id: positiveInt(search.warehouse_id),
      format: PHYSICAL_FORMATS.includes(search.format as PhysicalFormat)
        ? (search.format as PhysicalFormat)
        : undefined,
      level:
        search.level === 'low' || search.level === 'ok'
          ? search.level
          : undefined,
      page: positiveInt(search.page),
      limit:
        limit && INVENTORY_PAGE_SIZE_OPTIONS.some((n) => n === limit)
          ? limit
          : undefined,
    }
  },
  staticData: { crumbs: ['Quản lý kho', 'Tồn kho'] },
  head: () => ({ meta: [{ title: 'Tồn kho | UniBook' }] }),
  component: InventoryListPage,
})

const formatOptions = [
  { value: '', label: 'Tất cả định dạng' },
  ...PHYSICAL_FORMATS.map((value) => ({ value, label: formatLabel(value) })),
]

const levelOptions = [
  { value: '', label: 'Tất cả' },
  { value: 'low', label: 'Dưới ngưỡng' },
  { value: 'ok', label: 'Không dưới ngưỡng' },
]

const qty = (n: number) => n.toLocaleString('vi-VN')

function InventoryListPage() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const user = useCurrentUser()

  const allowedWhIds = allowedScopeIds(user, 'WAREHOUSE', [
    'SYSTEM_ADMIN',
    'INVENTORY_MANAGER',
    'WAREHOUSE_STAFF',
    'PRODUCT_MANAGER',
  ])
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
    inventoryListQuery({
      keyword: search.keyword,
      warehouse_id: effectiveWarehouseId,
      format: search.format,
      low_stock: search.level ? search.level === 'low' : undefined,
      page,
      limit,
    }),
  )
  // Danh sách kho cho bộ lọc (API-026 tối đa 100 dòng/trang, đủ cho số kho hiện có).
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

  // Ô tìm kiếm gõ tới đâu lọc tới đó, nhưng chỉ cập nhật URL sau 300 ms.
  const [keyword, setKeyword] = useState(search.keyword ?? '')
  useEffect(() => setKeyword(search.keyword ?? ''), [search.keyword])
  useEffect(() => {
    const next = keyword.trim() || undefined
    if (next === search.keyword) return
    const timer = setTimeout(
      () =>
        navigate({
          search: (prev) => ({ ...prev, keyword: next, page: undefined }),
          replace: true,
        }),
      300,
    )
    return () => clearTimeout(timer)
  }, [keyword, search.keyword, navigate])

  const setFilter = (patch: Partial<InventoryListSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch, page: undefined }) })

  const hasFilters = Boolean(
    search.keyword ||
      (!lockedWarehouseId && search.warehouse_id) ||
      search.format ||
      search.level,
  )
  const resetFilters = () => {
    setKeyword('')
    navigate({ search: {} })
  }

  if (query.isError && !query.data)
    return (
      <>
        <PageHeader />
        <QueryErrorState
          error={query.error}
          subject="danh sách tồn kho"
          onRetry={() => query.refetch()}
        />
      </>
    )

  const detailLink = (row: InventoryView) => ({
    to: '/admin/inventory/$warehouseId/$variantId' as const,
    params: { warehouseId: row.warehouse_id, variantId: row.variant_id },
  })

  const columns: TableProps<InventoryView>['columns'] = [
    {
      title: 'Ấn phẩm / SKU',
      key: 'product',
      width: 230,
      render: (_, row) => (
        <div className="flex items-center gap-2">
          <CoverPlaceholder />
          <div className="min-w-0 max-w-[170px]">
            <Link
              {...detailLink(row)}
              className="block truncate font-semibold leading-snug text-[#0F172A] hover:text-[#006A63]"
              title={row.title}
            >
              {row.title}
            </Link>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#475569]">
              <span className="mono font-medium text-[#1E293B]">{row.sku}</span>
              <span className="text-slate-300">·</span>
              <span className="whitespace-nowrap">
                {formatLabel(row.format)}
              </span>
            </div>
          </div>
        </div>
      ),
    },
    {
      title: 'Kho lưu trữ',
      key: 'warehouse',
      width: 205,
      render: (_, row) => (
        <div>
          <div className="whitespace-nowrap text-xs font-medium leading-snug text-[#0F172A]">
            {row.warehouse_name}
          </div>
          <div className="mono mt-0.5 text-xs text-[#475569]">
            {row.warehouse_code}
          </div>
        </div>
      ),
    },
    {
      title: 'Tồn thực tế',
      dataIndex: 'quantity_on_hand',
      align: 'right',
      width: 95,
      render: (n: number) => (
        <span className="font-semibold tabular-nums text-[#0F172A]">
          {qty(n)}
        </span>
      ),
    },
    {
      title: 'Giữ chỗ',
      dataIndex: 'quantity_reserved',
      align: 'right',
      width: 75,
      render: (n: number) => (
        <span className="tabular-nums text-[#475569]">{qty(n)}</span>
      ),
    },
    {
      title: 'Khả dụng',
      dataIndex: 'available_qty',
      align: 'right',
      width: 85,
      render: (n: number, row) => (
        <span
          className={`font-bold tabular-nums ${availableClass(n, row.low_stock)}`}
        >
          {qty(n)}
        </span>
      ),
    },
    {
      title: 'Ngưỡng tồn',
      dataIndex: 'reorder_point',
      align: 'right',
      width: 90,
      render: (n: number) => (
        <span className="tabular-nums text-[#475569]">{qty(n)}</span>
      ),
    },
    {
      title: 'Mức tồn',
      dataIndex: 'low_stock',
      align: 'center',
      width: 145,
      render: (low: boolean) => <StockLevelTag low={low} />,
    },
    {
      // Tiêu đề 2 dòng để bảng vừa khung không cần cuộn ngang.
      title: <span className="whitespace-normal">Cập nhật gần nhất</span>,
      dataIndex: 'updated_at',
      width: 105,
      render: (iso: string | null) => {
        if (!iso) return <span className="text-xs text-slate-400">—</span>
        const [date, time] = formatDateTime(iso).split(' ')
        return (
          <div className="whitespace-nowrap text-xs tabular-nums text-[#475569]">
            <div>{date}</div>
            <div>{time}</div>
          </div>
        )
      },
    },
    {
      title: 'Thao tác',
      key: 'actions',
      align: 'right',
      width: 75,
      render: (_, row) => (
        <Tooltip title="Xem chi tiết tồn kho">
          <Link
            {...detailLink(row)}
            aria-label={`Xem chi tiết tồn kho ${row.sku} tại ${row.warehouse_code}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#475569] hover:bg-slate-100 hover:text-[#0F172A]"
          >
            <EyeOutlined />
          </Link>
        </Tooltip>
      ),
    },
  ]

  const total = query.data?.meta.total ?? 0

  return (
    <>
      <PageHeader />
      <section className="flex flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-sm">
        <div className="space-y-3 border-b border-[#E2E8F0] bg-slate-50/50 p-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <label className="max-w-md flex-1">
              <span className="mb-1 block text-xs font-medium text-[#475569]">
                Tìm kiếm
              </span>
              <Input
                allowClear
                prefix={<SearchOutlined className="text-slate-400" />}
                placeholder="Tìm theo SKU hoặc tên ấn phẩm..."
                aria-label="Tìm theo SKU hoặc tên ấn phẩm"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                maxLength={100}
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label>
              <span className="mb-1 block text-xs font-medium text-[#475569]">
                Kho lưu trữ
              </span>
              <Select
                className="w-full"
                aria-label="Lọc theo kho lưu trữ"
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
                Định dạng vật lý
              </span>
              <Select
                className="w-full"
                aria-label="Lọc theo định dạng vật lý"
                options={formatOptions}
                value={search.format ?? ''}
                onChange={(v) =>
                  setFilter({ format: (v || undefined) as PhysicalFormat })
                }
              />
            </label>
            <label>
              <span className="mb-1 block text-xs font-medium text-[#475569]">
                Mức tồn
              </span>
              <Select
                className="w-full"
                aria-label="Lọc theo mức tồn"
                options={levelOptions}
                value={search.level ?? ''}
                onChange={(v) =>
                  setFilter({
                    level: (v || undefined) as InventoryListSearch['level'],
                  })
                }
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#475569]">
            <span className="font-medium tabular-nums">
              {query.data ? `Tìm thấy ${total} dòng tồn kho phù hợp` : ' '}
            </span>
            <span>
              Chỉ hiển thị biến thể vật lý · Khả dụng = Tồn thực tế − Giữ chỗ
            </span>
          </div>
        </div>

        <Table<InventoryView>
          rowKey={(row) => `${row.warehouse_id}-${row.variant_id}`}
          columns={columns}
          dataSource={query.data?.data ?? []}
          loading={query.isFetching}
          scroll={{ x: 1100 }}
          size="small"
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
            pageSizeOptions: INVENTORY_PAGE_SIZE_OPTIONS.map(String),
            locale: { items_per_page: '/ trang' },
            showTotal: (t, [from, to]) =>
              t ? `Hiển thị ${from}–${to} trên ${t} dòng tồn kho` : '',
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
  return (
    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
          Danh sách tồn kho
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Tra cứu số lượng tồn thực tế, giữ chỗ và khả dụng của từng ấn phẩm tại
          mỗi kho.
        </p>
      </div>
      <div className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[#E2E8F0] bg-slate-100 px-3.5 py-2 text-xs text-[#475569]">
        <InfoCircleOutlined className="text-[#006A63]" />
        <span>
          Số lượng tồn kho được quản lý thông qua nghiệp vụ nhập, xuất và điều
          chỉnh tồn kho.
        </span>
      </div>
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
  return (
    <div className="py-8 text-center">
      {filtered ? (
        <>
          <SearchOutlined className="text-4xl text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-[#0F172A]">
            Không tìm thấy dòng tồn kho phù hợp
          </p>
          <p className="mt-1 text-xs text-[#475569]">
            Hãy thử thay đổi từ khóa hoặc bộ lọc đang chọn.
          </p>
          <Button className="mt-4" icon={<ReloadOutlined />} onClick={onReset}>
            Đặt lại bộ lọc
          </Button>
        </>
      ) : (
        <>
          <InboxOutlined className="text-4xl text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-[#0F172A]">
            Chưa có dữ liệu tồn kho
          </p>
          <p className="mt-1 text-xs text-[#475569]">
            Số lượng tồn kho sẽ xuất hiện khi phát sinh nghiệp vụ nhập, xuất
            hoặc điều chỉnh.
          </p>
        </>
      )}
    </div>
  )
}
