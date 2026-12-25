import { useEffect, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  Button,
  Input,
  Select,
  Table,
  Tooltip,
  type TableProps,
} from 'antd'
import {
  EyeOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import { formatDate } from '../../../lib/format'
import {
  assignedWarehouseIds,
  permissions,
  useCurrentUser,
} from '../../../modules/admin/current-user'
import { QueryErrorState } from '../../../modules/admin/states'
import {
  ReceiptStatusTag,
  ReceiptTypeTag,
} from '../../../modules/stock-receipt/components/receipt-status-tag'
import { stockReceiptListQuery } from '../../../modules/stock-receipt/queries'
import {
  PAGE_SIZE_OPTIONS,
  RECEIPT_STATUS_LABELS,
  RECEIPT_STATUSES,
  RECEIPT_TYPE_LABELS,
  RECEIPT_TYPES,
  type ReceiptStatus,
  type ReceiptType,
  type StockReceiptSummary,
} from '../../../modules/stock-receipt/types'
import { supplierListQuery } from '../../../modules/supplier/queries'
import { warehouseListQuery } from '../../../modules/warehouse/queries'

interface ReceiptListSearch {
  keyword?: string
  warehouse_id?: string
  receipt_type?: ReceiptType
  supplier_id?: string
  status?: ReceiptStatus
  from?: string
  to?: string
  page?: number
  limit?: number
}

const DEFAULT_LIMIT = 20
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const ID_RE = /^\d{1,19}$/

const oneOf = <T extends string>(list: readonly T[], value: unknown) =>
  list.includes(value as T) ? (value as T) : undefined

const positiveInt = (value: unknown) => {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : undefined
}

export const Route = createFileRoute('/admin/stock-receipts/')({
  validateSearch: (search: Record<string, unknown>): ReceiptListSearch => {
    const limit = positiveInt(search.limit)
    const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
    const wh = str(search.warehouse_id)
    const sup = str(search.supplier_id)
    const from = str(search.from)
    const to = str(search.to)
    return {
      keyword: str(search.keyword)
        ? str(search.keyword).slice(0, 100)
        : undefined,
      warehouse_id: wh && ID_RE.test(wh) ? wh : undefined,
      receipt_type: oneOf(RECEIPT_TYPES, search.receipt_type),
      supplier_id: sup && ID_RE.test(sup) ? sup : undefined,
      status: oneOf(RECEIPT_STATUSES, search.status),
      from: from && DATE_RE.test(from) ? from : undefined,
      to: to && DATE_RE.test(to) ? to : undefined,
      page: positiveInt(search.page),
      limit:
        limit && PAGE_SIZE_OPTIONS.some((n) => n === limit) ? limit : undefined,
    }
  },
  staticData: { crumbs: ['Quản lý nhập kho', 'Yêu cầu nhập kho'] },
  head: () => ({ meta: [{ title: 'Danh sách yêu cầu nhập kho | UniBook' }] }),
  component: StockReceiptListPage,
})

const typeOptions = [
  { value: '', label: 'Tất cả loại' },
  ...RECEIPT_TYPES.map((value) => ({
    value,
    label: RECEIPT_TYPE_LABELS[value],
  })),
]

const statusOptions = [
  { value: '', label: 'Tất cả trạng thái' },
  ...RECEIPT_STATUSES.map((value) => ({
    value,
    label: RECEIPT_STATUS_LABELS[value],
  })),
]

function StockReceiptListPage() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const user = useCurrentUser()
  const canManage = permissions.manageStockReceipts(user)

  const allowedWhIds = assignedWarehouseIds(user)
  const lockedWarehouseId =
    allowedWhIds !== 'ALL' && allowedWhIds.length === 1
      ? allowedWhIds[0]
      : undefined
  const effectiveWarehouseId =
    lockedWarehouseId ??
    (search.warehouse_id &&
    (allowedWhIds === 'ALL' || allowedWhIds.includes(search.warehouse_id))
      ? search.warehouse_id
      : undefined)

  const page = search.page ?? 1
  const limit = search.limit ?? DEFAULT_LIMIT
  const invalidDateRange = Boolean(
    search.from && search.to && search.from > search.to,
  )

  const query = useQuery({
    ...stockReceiptListQuery({
      keyword: search.keyword,
      warehouse_id: effectiveWarehouseId,
      receipt_type: search.receipt_type,
      supplier_id:
        search.receipt_type === 'INTERNAL_TRANSFER'
          ? undefined
          : search.supplier_id,
      status: search.status,
      from: invalidDateRange ? undefined : search.from,
      to: invalidDateRange ? undefined : search.to,
      page,
      limit,
    }),
    enabled: !invalidDateRange,
  })

  const warehousesQuery = useQuery(warehouseListQuery({ page: 1, limit: 100 }))
  const suppliersQuery = useQuery(supplierListQuery({ page: 1, limit: 100 }))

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

  const setFilter = (patch: Partial<ReceiptListSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch, page: undefined }) })

  const hasFilters = Boolean(
    search.keyword ||
    (!lockedWarehouseId && search.warehouse_id) ||
    search.receipt_type ||
    search.supplier_id ||
    search.status ||
    search.from ||
    search.to,
  )

  const resetFilters = () => {
    setKeyword('')
    navigate({ search: {} })
  }

  if (!permissions.viewStockReceipts(user) || (query.isError && !query.data))
    return (
      <>
        <PageHeader canManage={false} />
        <QueryErrorState
          error={query.error}
          subject="danh sách yêu cầu nhập kho"
          onRetry={() => query.refetch()}
        />
      </>
    )

  const visibleWarehouses = (warehousesQuery.data?.data ?? []).filter(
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

  const supplierOptions = [
    { value: '', label: 'Tất cả nhà cung cấp' },
    ...(suppliersQuery.data?.data ?? []).map((s) => ({
      value: s.id,
      label: `${s.code} – ${s.name}`,
    })),
  ]

  const columns: TableProps<StockReceiptSummary>['columns'] = [
    {
      title: 'Mã yêu cầu',
      dataIndex: 'receipt_code',
      width: 140,
      render: (code: string, r) => (
        <Link
          to="/admin/stock-receipts/$receiptId"
          params={{ receiptId: r.id }}
          className="mono whitespace-nowrap text-[13px] font-semibold text-[#006A63] hover:underline"
        >
          {code}
        </Link>
      ),
    },
    {
      title: 'Loại nhập kho',
      dataIndex: 'receipt_type',
      width: 145,
      render: (type: ReceiptType) => <ReceiptTypeTag type={type} />,
    },
    {
      title: 'Kho nhập',
      key: 'warehouse',
      width: 210,
      render: (_, r) => (
        <div className="leading-snug">
          <div className="mono text-xs font-semibold text-[#0F172A]">
            {r.warehouse_code}
          </div>
          <div className="text-xs text-[#475569]">{r.warehouse_name}</div>
        </div>
      ),
    },
    {
      title: 'Nhà cung cấp / Nguồn nhập',
      key: 'source',
      width: 250,
      render: (_, r) =>
        r.receipt_type === 'INTERNAL_TRANSFER' && r.source_issue_id ? (
          <div className="leading-snug">
            <Link
              to="/admin/stock-issues/$issueId"
              params={{ issueId: r.source_issue_id }}
              className="mono text-xs font-semibold text-[#006A63] hover:underline"
            >
              Từ {r.source_issue_code}
            </Link>
            <div className="text-[11px] text-[#475569]">
              Kho xuất: {r.source_warehouse_code} – {r.source_warehouse_name}
            </div>
          </div>
        ) : r.supplier_name ? (
          <div className="leading-snug">
            <div className="text-xs font-semibold text-[#0F172A]">
              {r.supplier_name}
            </div>
            <div className="mono text-[11px] text-[#475569]">
              {r.supplier_code}
            </div>
          </div>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
    {
      title: 'Người lập',
      dataIndex: 'created_by_name',
      width: 150,
      render: (name: string) => (
        <span className="text-xs text-[#334155]">{name}</span>
      ),
    },
    {
      title: 'Ngày tạo',
      dataIndex: 'created_at',
      width: 135,
      render: (iso: string) => (
        <span className="whitespace-nowrap text-xs text-[#475569] tabular-nums">
          {formatDate(iso)}
        </span>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 145,
      align: 'center',
      render: (status: ReceiptStatus) => <ReceiptStatusTag status={status} />,
    },
    {
      title: 'Cập nhật lần cuối',
      dataIndex: 'updated_at',
      width: 145,
      render: (iso: string) => (
        <span className="whitespace-nowrap text-xs text-[#475569] tabular-nums">
          {formatDate(iso)}
        </span>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      align: 'right',
      width: 80,
      render: (_, r) => (
        <Tooltip title="Xem chi tiết yêu cầu nhập kho">
          <Link
            to="/admin/stock-receipts/$receiptId"
            params={{ receiptId: r.id }}
            aria-label={`Xem chi tiết ${r.receipt_code}`}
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
      <PageHeader canManage={canManage} />
      <section className="flex flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-sm">
        {/* 2-Row Filter Bar */}
        <div className="space-y-3 border-b border-[#E2E8F0] bg-slate-50/50 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label>
              <span className="mb-1 block text-xs font-medium text-[#475569]">
                Tìm kiếm
              </span>
              <Input
                allowClear
                prefix={<SearchOutlined className="text-slate-400" />}
                placeholder="Tìm theo mã yêu cầu nhập kho..."
                aria-label="Tìm theo mã yêu cầu nhập kho"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                maxLength={100}
              />
            </label>

            <label>
              <span className="mb-1 block text-xs font-medium text-[#475569]">
                Kho nhập
              </span>
              <Select
                className="w-full"
                aria-label="Lọc theo kho nhập"
                options={warehouseOptions}
                value={effectiveWarehouseId ?? ''}
                disabled={Boolean(lockedWarehouseId)}
                onChange={(v) => setFilter({ warehouse_id: v || undefined })}
              />
            </label>

            <label>
              <span className="mb-1 block text-xs font-medium text-[#475569]">
                Loại nhập kho
              </span>
              <Select
                className="w-full"
                aria-label="Lọc theo loại nhập kho"
                options={typeOptions}
                value={search.receipt_type ?? ''}
                onChange={(v) =>
                  setFilter({
                    receipt_type: (v || undefined) as ReceiptType,
                    supplier_id:
                      v === 'INTERNAL_TRANSFER'
                        ? undefined
                        : search.supplier_id,
                  })
                }
              />
            </label>

            <label>
              <span className="mb-1 block text-xs font-medium text-[#475569]">
                Nhà cung cấp
              </span>
              <Select
                className="w-full"
                aria-label="Lọc theo nhà cung cấp"
                disabled={search.receipt_type === 'INTERNAL_TRANSFER'}
                options={supplierOptions}
                value={search.supplier_id ?? ''}
                onChange={(v) => setFilter({ supplier_id: v || undefined })}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label>
              <span className="mb-1 block text-xs font-medium text-[#475569]">
                Trạng thái
              </span>
              <Select
                className="w-full"
                aria-label="Lọc theo trạng thái"
                options={statusOptions}
                value={search.status ?? ''}
                onChange={(v) =>
                  setFilter({ status: (v || undefined) as ReceiptStatus })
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
                onChange={(e) =>
                  setFilter({ from: e.target.value || undefined })
                }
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
                onChange={(e) => setFilter({ to: e.target.value || undefined })}
              />
            </label>

            <div className="flex justify-end">
              <Button
                icon={<ReloadOutlined />}
                onClick={resetFilters}
                disabled={!hasFilters}
                className="w-full lg:w-auto"
              >
                Đặt lại bộ lọc
              </Button>
            </div>
          </div>

          {invalidDateRange && (
            <Alert
              type="error"
              showIcon
              message="Khoảng ngày tạo không hợp lệ: Từ ngày phải nhỏ hơn hoặc bằng Đến ngày."
            />
          )}

          {!invalidDateRange && query.data && (
            <div className="pt-1 text-xs font-medium text-[#475569] tabular-nums">
              Tìm thấy {total} yêu cầu nhập kho phù hợp
            </div>
          )}
        </div>

        <Table<StockReceiptSummary>
          rowKey="id"
          columns={columns}
          dataSource={invalidDateRange ? [] : (query.data?.data ?? [])}
          loading={query.isFetching}
          scroll={{ x: 1280 }}
          locale={{
            emptyText: query.isPending ? (
              ' '
            ) : (
              <EmptyState
                filtered={hasFilters}
                canManage={canManage}
                onReset={resetFilters}
              />
            ),
          }}
          pagination={{
            current: page,
            pageSize: limit,
            total: invalidDateRange ? 0 : total,
            hideOnSinglePage: false,
            showSizeChanger: true,
            pageSizeOptions: PAGE_SIZE_OPTIONS.map(String),
            locale: { items_per_page: '/ trang' },
            showTotal: (t, [fromIdx, toIdx]) =>
              t
                ? `Hiển thị ${fromIdx}–${toIdx} trên ${t} yêu cầu nhập kho`
                : '',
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

function PageHeader({ canManage }: { canManage: boolean }) {
  return (
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
          Danh sách yêu cầu nhập kho
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Quản lý, tra cứu và theo dõi tiến độ xử lý các yêu cầu nhập kho.
        </p>
      </div>
      {canManage && (
        <Link to="/admin/stock-receipts/new">
          <Button type="primary" size="large" icon={<PlusOutlined />}>
            Tạo yêu cầu nhập kho
          </Button>
        </Link>
      )}
    </div>
  )
}

function EmptyState({
  filtered,
  canManage,
  onReset,
}: {
  filtered: boolean
  canManage: boolean
  onReset: () => void
}) {
  return (
    <div className="py-8 text-center">
      {filtered ? (
        <>
          <SearchOutlined className="text-4xl text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-[#0F172A]">
            Không tìm thấy yêu cầu nhập kho phù hợp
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
          <p className="mt-2 text-sm font-semibold text-[#0F172A]">
            Chưa có yêu cầu nhập kho nào
          </p>
          <p className="mt-1 text-xs text-[#475569]">
            Các yêu cầu nhập kho được tạo sẽ hiển thị tại đây.
          </p>
          {canManage && (
            <Link to="/admin/stock-receipts/new">
              <Button className="mt-4" type="primary" icon={<PlusOutlined />}>
                Tạo yêu cầu nhập kho
              </Button>
            </Link>
          )}
        </>
      )}
    </div>
  )
}
