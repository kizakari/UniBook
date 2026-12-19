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
import {
  permissions,
  useCurrentUser,
} from '../../../modules/admin/current-user'
import { QueryErrorState } from '../../../modules/admin/states'
import { SupplierStatusTag } from '../../../modules/supplier/components/supplier-status-tag'
import { supplierListQuery } from '../../../modules/supplier/queries'
import {
  PAGE_SIZE_OPTIONS,
  SUPPLIER_STATUS_LABELS,
  SUPPLIER_STATUSES,
  type Supplier,
  type SupplierStatus,
} from '../../../modules/supplier/types'

interface SupplierListSearch {
  keyword?: string
  status?: SupplierStatus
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

export const Route = createFileRoute('/admin/suppliers/')({
  validateSearch: (search: Record<string, unknown>): SupplierListSearch => {
    const limit = positiveInt(search.limit)
    return {
      keyword:
        typeof search.keyword === 'string' && search.keyword.trim()
          ? search.keyword.slice(0, 100)
          : undefined,
      status: oneOf(SUPPLIER_STATUSES, search.status),
      page: positiveInt(search.page),
      limit:
        limit && PAGE_SIZE_OPTIONS.some((n) => n === limit) ? limit : undefined,
    }
  },
  staticData: { crumbs: ['Quản lý nhập kho', 'Nhà cung cấp'] },
  head: () => ({ meta: [{ title: 'Danh sách nhà cung cấp | UniBook' }] }),
  component: SupplierListPage,
})

const statusOptions = [
  { value: '', label: 'Tất cả' },
  ...SUPPLIER_STATUSES.map((value) => ({
    value,
    label: SUPPLIER_STATUS_LABELS[value],
  })),
]

function SupplierListPage() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const user = useCurrentUser()
  const canManage = permissions.manageSuppliers(user)

  const page = search.page ?? 1
  const limit = search.limit ?? DEFAULT_LIMIT
  const query = useQuery(
    supplierListQuery({
      keyword: search.keyword,
      status: search.status,
      page,
      limit,
    }),
  )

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

  const setFilter = (patch: Partial<SupplierListSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch, page: undefined }) })

  const hasFilters = Boolean(search.keyword || search.status)
  const resetFilters = () => {
    setKeyword('')
    navigate({ search: {} })
  }

  if (!permissions.viewSuppliers(user) || (query.isError && !query.data))
    return (
      <>
        <PageHeader canManage={false} />
        <QueryErrorState
          error={query.error}
          subject="danh sách nhà cung cấp"
          onRetry={() => query.refetch()}
        />
      </>
    )

  const columns: TableProps<Supplier>['columns'] = [
    {
      title: 'Mã nhà cung cấp',
      dataIndex: 'code',
      width: 140,
      render: (code: string) => (
        <span className="mono whitespace-nowrap text-[13px] font-medium text-[#334155]">
          {code}
        </span>
      ),
    },
    {
      title: 'Tên nhà cung cấp',
      dataIndex: 'name',
      width: 260,
      render: (name: string, s) => (
        <Link
          to="/admin/suppliers/$supplierId"
          params={{ supplierId: s.id }}
          className="font-semibold text-[#0F172A] hover:text-[#006A63]"
        >
          {name}
        </Link>
      ),
    },
    {
      title: 'Mã số thuế',
      dataIndex: 'tax_code',
      width: 130,
      render: (tax: string | null) =>
        tax ? (
          <span className="mono whitespace-nowrap text-xs text-[#475569]">
            {tax}
          </span>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
    {
      title: 'Người liên hệ',
      dataIndex: 'contact_name',
      width: 170,
      render: (name: string | null) => (
        <span className="text-xs text-[#334155]">{name || '—'}</span>
      ),
    },
    {
      title: 'Số điện thoại',
      dataIndex: 'phone',
      width: 135,
      render: (phone: string | null) => (
        <span className="mono whitespace-nowrap text-xs text-[#475569]">
          {phone || '—'}
        </span>
      ),
    },
    {
      title: 'Email',
      dataIndex: 'email',
      width: 210,
      ellipsis: true,
      render: (email: string | null) => (
        <span className="text-xs text-[#475569]">{email || '—'}</span>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 155,
      align: 'center',
      render: (status: SupplierStatus) => <SupplierStatusTag status={status} />,
    },
    {
      title: 'Thao tác',
      key: 'actions',
      align: 'right',
      width: 100,
      render: (_, s) => (
        <div className="flex justify-end gap-1">
          <Tooltip title="Xem chi tiết nhà cung cấp">
            <Link
              to="/admin/suppliers/$supplierId"
              params={{ supplierId: s.id }}
              aria-label={`Xem chi tiết ${s.name}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#475569] hover:bg-slate-100 hover:text-[#0F172A]"
            >
              <EyeOutlined />
            </Link>
          </Tooltip>
          {canManage && (
            <Tooltip title="Chỉnh sửa nhà cung cấp">
              <Link
                to="/admin/suppliers/$supplierId"
                params={{ supplierId: s.id }}
                search={{ mode: 'edit' }}
                aria-label={`Chỉnh sửa ${s.name}`}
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
        <div className="flex flex-col gap-3 border-b border-[#E2E8F0] bg-slate-50/50 p-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-end">
            <label className="max-w-lg flex-1">
              <span className="mb-1 block text-xs font-medium text-[#475569]">
                Tìm kiếm
              </span>
              <Input
                allowClear
                prefix={<SearchOutlined className="text-slate-400" />}
                placeholder="Tìm theo tên nhà cung cấp, số điện thoại hoặc email..."
                aria-label="Tìm theo tên nhà cung cấp, số điện thoại hoặc email"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                maxLength={100}
              />
            </label>
            <label className="w-full sm:w-52">
              <span className="mb-1 block text-xs font-medium text-[#475569]">
                Trạng thái
              </span>
              <Select
                className="w-full"
                aria-label="Lọc theo trạng thái"
                options={statusOptions}
                value={search.status ?? ''}
                onChange={(v) =>
                  setFilter({ status: (v || undefined) as SupplierStatus })
                }
              />
            </label>
          </div>
          <Button
            icon={<ReloadOutlined />}
            onClick={resetFilters}
            disabled={!hasFilters}
          >
            Đặt lại bộ lọc
          </Button>
        </div>

        <Table<Supplier>
          rowKey="id"
          columns={columns}
          dataSource={query.data?.data ?? []}
          loading={query.isFetching}
          scroll={{ x: 1220 }}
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
              t ? `Hiển thị ${from}–${to} trên ${t} nhà cung cấp` : '',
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
          Danh sách nhà cung cấp
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Quản lý và tra cứu thông tin các nhà cung cấp ấn phẩm phục vụ nghiệp
          vụ nhập kho.
        </p>
      </div>
      {canManage && (
        <Link to="/admin/suppliers/new">
          <Button type="primary" size="large" icon={<PlusOutlined />}>
            Thêm nhà cung cấp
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
            Không tìm thấy nhà cung cấp phù hợp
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
            Chưa có nhà cung cấp nào
          </p>
          <p className="mt-1 text-xs text-[#475569]">
            Các nhà cung cấp được tạo sẽ hiển thị tại đây.
          </p>
          {canManage && (
            <Link to="/admin/suppliers/new">
              <Button className="mt-4" type="primary" icon={<PlusOutlined />}>
                Thêm nhà cung cấp
              </Button>
            </Link>
          )}
        </>
      )}
    </div>
  )
}
