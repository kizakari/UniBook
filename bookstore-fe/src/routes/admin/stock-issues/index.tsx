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
  IssueStatusTag,
  IssueTypeTag,
} from '../../../modules/stock-issue/components/issue-status-tag'
import { stockIssueListQuery } from '../../../modules/stock-issue/queries'
import {
  ISSUE_STATUS_LABELS,
  ISSUE_STATUSES,
  ISSUE_TYPE_LABELS,
  ISSUE_TYPES,
  PAGE_SIZE_OPTIONS,
  type IssueStatus,
  type IssueType,
  type StockIssueSummary,
} from '../../../modules/stock-issue/types'
import { warehouseListQuery } from '../../../modules/warehouse/queries'

interface IssueListSearch {
  keyword?: string
  warehouse_id?: string
  issue_type?: IssueType
  destination_warehouse_id?: string
  status?: IssueStatus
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

export const Route = createFileRoute('/admin/stock-issues/')({
  validateSearch: (search: Record<string, unknown>): IssueListSearch => {
    const limit = positiveInt(search.limit)
    const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
    const wh = str(search.warehouse_id)
    const dest = str(search.destination_warehouse_id)
    const from = str(search.from)
    const to = str(search.to)
    return {
      keyword: str(search.keyword)
        ? str(search.keyword).slice(0, 100)
        : undefined,
      warehouse_id: wh && ID_RE.test(wh) ? wh : undefined,
      issue_type: oneOf(ISSUE_TYPES, search.issue_type),
      destination_warehouse_id: dest && ID_RE.test(dest) ? dest : undefined,
      status: oneOf(ISSUE_STATUSES, search.status),
      from: from && DATE_RE.test(from) ? from : undefined,
      to: to && DATE_RE.test(to) ? to : undefined,
      page: positiveInt(search.page),
      limit:
        limit && PAGE_SIZE_OPTIONS.some((n) => n === limit) ? limit : undefined,
    }
  },
  staticData: { crumbs: ['Quản lý xuất kho', 'Yêu cầu xuất kho'] },
  head: () => ({ meta: [{ title: 'Danh sách yêu cầu xuất kho | UniBook' }] }),
  component: StockIssueListPage,
})

const typeOptions = [
  { value: '', label: 'Tất cả loại' },
  ...ISSUE_TYPES.map((value) => ({
    value,
    label: ISSUE_TYPE_LABELS[value],
  })),
]

const statusOptions = [
  { value: '', label: 'Tất cả trạng thái' },
  ...ISSUE_STATUSES.map((value) => ({
    value,
    label: ISSUE_STATUS_LABELS[value],
  })),
]

function StockIssueListPage() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const user = useCurrentUser()
  const canManage = permissions.manageStockIssues(user)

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

  const destDisabled =
    Boolean(search.issue_type) && search.issue_type !== 'INTERNAL_TRANSFER'

  const query = useQuery({
    ...stockIssueListQuery({
      keyword: search.keyword,
      warehouse_id: effectiveWarehouseId,
      issue_type: search.issue_type,
      destination_warehouse_id: destDisabled
        ? undefined
        : search.destination_warehouse_id,
      status: search.status,
      from: invalidDateRange ? undefined : search.from,
      to: invalidDateRange ? undefined : search.to,
      page,
      limit,
    }),
    enabled: !invalidDateRange,
  })

  const warehousesQuery = useQuery(warehouseListQuery({ page: 1, limit: 100 }))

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

  const setFilter = (patch: Partial<IssueListSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch, page: undefined }) })

  const hasFilters = Boolean(
    search.keyword ||
    (!lockedWarehouseId && search.warehouse_id) ||
    search.issue_type ||
    search.destination_warehouse_id ||
    search.status ||
    search.from ||
    search.to,
  )

  const resetFilters = () => {
    setKeyword('')
    navigate({ search: {} })
  }

  if (!permissions.viewStockIssues(user) || (query.isError && !query.data))
    return (
      <>
        <PageHeader canManage={false} />
        <QueryErrorState
          error={query.error}
          subject="danh sách yêu cầu xuất kho"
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

  const destOptions = [
    { value: '', label: 'Tất cả kho đích' },
    ...(warehousesQuery.data?.data ?? []).map((w) => ({
      value: w.id,
      label: `${w.code} – ${w.name}`,
    })),
  ]

  const columns: TableProps<StockIssueSummary>['columns'] = [
    {
      title: 'Mã yêu cầu',
      dataIndex: 'issue_code',
      width: 140,
      render: (code: string, r) => (
        <Link
          to="/admin/stock-issues/$issueId"
          params={{ issueId: r.id }}
          className="mono whitespace-nowrap text-[13px] font-semibold text-[#006A63] hover:underline"
        >
          {code}
        </Link>
      ),
    },
    {
      title: 'Loại xuất & thông tin mục đích',
      key: 'purpose',
      width: 300,
      render: (_, r) => (
        <div className="space-y-1">
          <IssueTypeTag type={r.issue_type} />
          {r.issue_type === 'INTERNAL_ALLOCATION' && (
            <div className="leading-snug">
              <div className="text-xs font-semibold text-[#0F172A]">
                {r.recipient || '—'}
              </div>
              {r.purpose && (
                <div className="text-xs text-[#475569]">{r.purpose}</div>
              )}
            </div>
          )}
          {r.issue_type === 'INTERNAL_TRANSFER' && (
            <div className="text-xs text-[#475569]">
              Chuyển đến:{' '}
              <span className="mono font-semibold text-[#0F172A]">
                {r.destination_warehouse_code || '—'}
              </span>
            </div>
          )}
          {r.issue_type === 'DAMAGED_GOODS_DISPOSAL' && (
            <div className="text-xs font-medium text-red-700">
              {r.disposal_reason || '—'}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Kho xuất',
      key: 'warehouse',
      width: 195,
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
      title: 'Kho đích',
      key: 'destination',
      width: 195,
      render: (_, r) =>
        r.destination_warehouse_code ? (
          <div className="leading-snug">
            <div className="mono text-xs font-semibold text-[#0F172A]">
              {r.destination_warehouse_code}
            </div>
            <div className="text-xs text-[#475569]">
              {r.destination_warehouse_name}
            </div>
          </div>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
    {
      title: 'Người lập',
      dataIndex: 'created_by_name',
      width: 145,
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
      render: (status: IssueStatus) => <IssueStatusTag status={status} />,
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
        <Tooltip title="Xem chi tiết yêu cầu xuất kho">
          <Link
            to="/admin/stock-issues/$issueId"
            params={{ issueId: r.id }}
            aria-label={`Xem chi tiết ${r.issue_code}`}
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
                placeholder="Tìm theo mã yêu cầu xuất kho..."
                aria-label="Tìm theo mã yêu cầu xuất kho"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                maxLength={100}
              />
            </label>

            <label>
              <span className="mb-1 block text-xs font-medium text-[#475569]">
                Kho xuất
              </span>
              <Select
                className="w-full"
                aria-label="Lọc theo kho xuất"
                options={warehouseOptions}
                value={effectiveWarehouseId ?? ''}
                disabled={Boolean(lockedWarehouseId)}
                onChange={(v) => setFilter({ warehouse_id: v || undefined })}
              />
            </label>

            <label>
              <span className="mb-1 block text-xs font-medium text-[#475569]">
                Loại xuất kho
              </span>
              <Select
                className="w-full"
                aria-label="Lọc theo loại xuất kho"
                options={typeOptions}
                value={search.issue_type ?? ''}
                onChange={(v) =>
                  setFilter({
                    issue_type: (v || undefined) as IssueType,
                    destination_warehouse_id:
                      v && v !== 'INTERNAL_TRANSFER'
                        ? undefined
                        : search.destination_warehouse_id,
                  })
                }
              />
            </label>

            <label>
              <span className="mb-1 block text-xs font-medium text-[#475569]">
                Kho đích
              </span>
              <Select
                className="w-full"
                aria-label="Lọc theo kho đích"
                disabled={destDisabled}
                options={destOptions}
                value={search.destination_warehouse_id ?? ''}
                onChange={(v) =>
                  setFilter({
                    destination_warehouse_id: v || undefined,
                    issue_type: v ? 'INTERNAL_TRANSFER' : search.issue_type,
                  })
                }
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
                  setFilter({ status: (v || undefined) as IssueStatus })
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
              Tìm thấy {total} yêu cầu xuất kho phù hợp
            </div>
          )}
        </div>

        <Table<StockIssueSummary>
          rowKey="id"
          columns={columns}
          dataSource={invalidDateRange ? [] : (query.data?.data ?? [])}
          loading={query.isFetching}
          scroll={{ x: 1320 }}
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
                ? `Hiển thị ${fromIdx}–${toIdx} trên ${t} yêu cầu xuất kho`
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
          Danh sách yêu cầu xuất kho
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Quản lý, tra cứu và theo dõi tiến độ xử lý các yêu cầu xuất kho.
        </p>
      </div>
      {canManage && (
        <Link to="/admin/stock-issues/new">
          <Button type="primary" size="large" icon={<PlusOutlined />}>
            Tạo yêu cầu xuất kho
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
            Không tìm thấy yêu cầu xuất kho phù hợp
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
            Chưa có yêu cầu xuất kho nào
          </p>
          <p className="mt-1 text-xs text-[#475569]">
            Các yêu cầu xuất kho được tạo sẽ hiển thị tại đây.
          </p>
          {canManage && (
            <Link to="/admin/stock-issues/new">
              <Button className="mt-4" type="primary" icon={<PlusOutlined />}>
                Tạo yêu cầu xuất kho
              </Button>
            </Link>
          )}
        </>
      )}
    </div>
  )
}
