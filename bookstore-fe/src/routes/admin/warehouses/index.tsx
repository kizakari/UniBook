import { useEffect, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Button, Input, Select, Table, Tooltip, type TableProps } from 'antd'
import {
  EditOutlined,
  EyeOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import { formatDate } from '../../../lib/format'
import {
  permissions,
  useCurrentUser,
} from '../../../modules/admin/current-user'
import { QueryErrorState } from '../../../modules/admin/states'
import {
  WarehouseStatusTag,
  WarehouseTypeTag,
} from '../../../modules/warehouse/components/warehouse-status-tag'
import { warehouseListQuery } from '../../../modules/warehouse/queries'
import {
  PAGE_SIZE_OPTIONS,
  WAREHOUSE_STATUS_LABELS,
  WAREHOUSE_STATUSES,
  WAREHOUSE_TYPE_LABELS,
  WAREHOUSE_TYPES,
  type Warehouse,
  type WarehouseStatus,
  type WarehouseType,
} from '../../../modules/warehouse/types'

// Bộ lọc nằm trên URL (giống query của API-026) để giữ khi tải lại hoặc chia sẻ link.
interface WarehouseListSearch {
  keyword?: string
  status?: WarehouseStatus
  warehouse_type?: WarehouseType
  page?: number
  limit?: number
}

const DEFAULT_LIMIT = 20

const oneOf = <T extends string>(list: readonly T[], value: unknown) =>
  list.includes(value as T) ? (value as T) : undefined

const positiveInt = (value: unknown) => {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : undefined
}

export const Route = createFileRoute('/admin/warehouses/')({
  validateSearch: (search: Record<string, unknown>): WarehouseListSearch => {
    const limit = positiveInt(search.limit)
    return {
      keyword:
        typeof search.keyword === 'string' && search.keyword.trim()
          ? search.keyword.slice(0, 100)
          : undefined,
      status: oneOf(WAREHOUSE_STATUSES, search.status),
      warehouse_type: oneOf(WAREHOUSE_TYPES, search.warehouse_type),
      page: positiveInt(search.page),
      limit:
        limit && PAGE_SIZE_OPTIONS.some((n) => n === limit) ? limit : undefined,
    }
  },
  staticData: { crumbs: ['Quản lý kho', 'Danh sách kho'] },
  head: () => ({ meta: [{ title: 'Danh sách kho | UniBook' }] }),
  component: WarehouseListPage,
})

const statusOptions = [
  { value: '', label: 'Tất cả trạng thái' },
  ...WAREHOUSE_STATUSES.map((value) => ({
    value,
    label: WAREHOUSE_STATUS_LABELS[value],
  })),
]

const typeOptions = [
  { value: '', label: 'Tất cả loại kho' },
  ...WAREHOUSE_TYPES.map((value) => ({
    value,
    label: WAREHOUSE_TYPE_LABELS[value],
  })),
]

function WarehouseListPage() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const user = useCurrentUser()
  const canManage = permissions.manageWarehouses(user)

  const page = search.page ?? 1
  const limit = search.limit ?? DEFAULT_LIMIT
  const query = useQuery(
    warehouseListQuery({
      keyword: search.keyword,
      status: search.status,
      warehouse_type: search.warehouse_type,
      page,
      limit,
    }),
  )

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

  const setFilter = (patch: Partial<WarehouseListSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch, page: undefined }) })

  const hasFilters = Boolean(
    search.keyword || search.status || search.warehouse_type,
  )
  const resetFilters = () => {
    setKeyword('')
    navigate({ search: {} })
  }

  if (!permissions.viewWarehouses(user) || (query.isError && !query.data))
    return (
      <>
        <PageHeader canManage={false} />
        <QueryErrorState
          error={query.error}
          subject="danh sách kho"
          onRetry={() => query.refetch()}
        />
      </>
    )

  const columns: TableProps<Warehouse>['columns'] = [
    {
      title: 'Mã kho',
      dataIndex: 'code',
      width: 120,
      render: (code: string) => (
        <span className="mono whitespace-nowrap text-[13px] font-medium">
          {code}
        </span>
      ),
    },
    {
      title: 'Tên kho',
      width: 270,
      dataIndex: 'name',
      render: (name: string, w) => (
        <Link
          to="/admin/warehouses/$warehouseId"
          params={{ warehouseId: w.id }}
          className="whitespace-nowrap font-semibold text-[#0F172A] hover:text-[#006A63]"
        >
          {name}
        </Link>
      ),
    },
    {
      title: 'Loại kho',
      width: 170,
      dataIndex: 'warehouse_type',
      render: (type: WarehouseType) => (
        <WarehouseTypeTag label={WAREHOUSE_TYPE_LABELS[type]} />
      ),
    },
    {
      title: 'Địa chỉ',
      dataIndex: 'address',
      ellipsis: true,
      render: (address: string) => (
        <span className="text-xs text-[#475569]">{address}</span>
      ),
    },
    {
      title: 'Trạng thái',
      width: 160,
      dataIndex: 'status',
      align: 'center',
      render: (status: WarehouseStatus) => (
        <WarehouseStatusTag status={status} />
      ),
    },
    {
      title: 'Cập nhật gần nhất',
      width: 160,
      dataIndex: 'updated_at',
      render: (iso: string) => (
        <span className="whitespace-nowrap text-xs text-[#475569]">
          {formatDate(iso)}
        </span>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      align: 'right',
      width: 100,
      render: (_, w) => (
        <div className="flex justify-end gap-1">
          <Tooltip title="Xem chi tiết kho">
            <Link
              to="/admin/warehouses/$warehouseId"
              params={{ warehouseId: w.id }}
              aria-label={`Xem chi tiết ${w.name}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#475569] hover:bg-slate-100 hover:text-[#0F172A]"
            >
              <EyeOutlined />
            </Link>
          </Tooltip>
          {permissions.manageWarehouse(user, w.id) && (
            <Tooltip title="Chỉnh sửa kho">
              <Link
                to="/admin/warehouses/$warehouseId"
                params={{ warehouseId: w.id }}
                search={{ mode: 'edit' }}
                aria-label={`Chỉnh sửa ${w.name}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#475569] hover:bg-slate-100 hover:text-[#0F172A]"
              >
                <EditOutlined />
              </Link>
            </Tooltip>
          )}
        </div>
      ),
    },
  ]

  const total = query.data?.meta.total ?? 0

  return (
    <>
      <PageHeader canManage={canManage} />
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
                placeholder="Tìm theo mã hoặc tên kho..."
                aria-label="Tìm theo mã hoặc tên kho"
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
          <div className="grid max-w-xl grid-cols-1 gap-3 sm:grid-cols-2">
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
                  setFilter({ status: (v || undefined) as WarehouseStatus })
                }
              />
            </label>
            <label>
              <span className="mb-1 block text-xs font-medium text-[#475569]">
                Loại kho
              </span>
              <Select
                className="w-full"
                aria-label="Lọc theo loại kho"
                options={typeOptions}
                value={search.warehouse_type ?? ''}
                onChange={(v) =>
                  setFilter({
                    warehouse_type: (v || undefined) as WarehouseType,
                  })
                }
              />
            </label>
          </div>
        </div>

        <Table<Warehouse>
          rowKey="id"
          columns={columns}
          dataSource={query.data?.data ?? []}
          loading={query.isFetching}
          scroll={{ x: 1150 }}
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
            total,
            hideOnSinglePage: false,
            showSizeChanger: true,
            pageSizeOptions: PAGE_SIZE_OPTIONS.map(String),
            locale: { items_per_page: '/ trang' },
            showTotal: (t, [from, to]) =>
              t ? `Hiển thị ${from}–${to} trên ${t} kho` : '',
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
          Danh sách kho
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Tra cứu và quản lý thông tin các kho trong hệ thống.
        </p>
      </div>
      {canManage && (
        <Link to="/admin/warehouses/new">
          <Button type="primary" size="large" icon={<PlusOutlined />}>
            Thêm kho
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
            Không tìm thấy kho phù hợp
          </p>
          <p className="mt-1 text-xs text-[#475569]">
            Thử từ khóa khác hoặc đặt lại bộ lọc.
          </p>
          <Button className="mt-4" icon={<ReloadOutlined />} onClick={onReset}>
            Đặt lại bộ lọc
          </Button>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm font-semibold text-[#0F172A]">
            Chưa có kho nào
          </p>
          <p className="mt-1 text-xs text-[#475569]">
            Các kho được tạo sẽ hiển thị tại đây.
          </p>
          {canManage && (
            <Link to="/admin/warehouses/new">
              <Button className="mt-4" type="primary" icon={<PlusOutlined />}>
                Thêm kho
              </Button>
            </Link>
          )}
        </>
      )}
    </div>
  )
}
