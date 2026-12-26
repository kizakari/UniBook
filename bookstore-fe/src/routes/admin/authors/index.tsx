import { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Button, Empty, Input, Pagination, Table, Tooltip } from 'antd'
import {
  EditOutlined,
  EyeOutlined,
  ReloadOutlined,
  SearchOutlined,
  UserAddOutlined,
} from '@ant-design/icons'
import { formatDate, formatDateTime } from '../../../lib/format'
import {
  permissions,
  useCurrentUser,
} from '../../../modules/admin/current-user'
import { QueryErrorState } from '../../../modules/admin/states'
import type { Author } from '../../../modules/authors/api'
import { authorsQuery } from '../../../modules/authors/queries'
import { AuthorDrawer } from '../../../modules/authors/components/author-drawer'
import { AuthorFormModal } from '../../../modules/authors/components/author-form-modal'

type Search = { keyword?: string; page?: number; limit?: number }
const sizes = [10, 20, 50, 100]

export const Route = createFileRoute('/admin/authors/')({
  validateSearch: (raw: Record<string, unknown>): Search => {
    const page = Number(raw.page)
    const limit = Number(raw.limit)
    return {
      keyword:
        typeof raw.keyword === 'string'
          ? raw.keyword.trim().slice(0, 255) || undefined
          : undefined,
      page: Number.isInteger(page) && page > 0 && page < 1e9 ? page : undefined,
      limit: sizes.includes(limit) ? limit : undefined,
    }
  },
  staticData: { crumbs: ['Quản lý sản phẩm', 'Tác giả'] },
  head: () => ({ meta: [{ title: 'Quản lý tác giả | UniBook' }] }),
  component: AuthorPage,
})

function AuthorPage() {
  const user = useCurrentUser()
  const canManage = permissions.manageProducts(user)
  const { keyword = '', page = 1, limit = 20 } = Route.useSearch()
  const navigate = Route.useNavigate()
  const [text, setText] = useState(keyword)
  const [selected, setSelected] = useState<string>()
  const [form, setForm] = useState<{ id: string | null }>()
  const query = useQuery(
    authorsQuery({ keyword: keyword || undefined, page, limit }),
  )
  const total = query.data?.meta.total ?? 0

  useEffect(() => {
    setText(keyword)
  }, [keyword])
  useEffect(() => {
    if (text.trim() === keyword) return
    const timer = window.setTimeout(() => {
      void navigate({
        search: { keyword: text.trim() || undefined, limit },
        replace: true,
      })
    }, 350)
    return () => window.clearTimeout(timer)
  }, [text, keyword, limit, navigate])

  useEffect(() => {
    if (!query.data || query.isFetching || query.isError) return
    const last = Math.max(1, Math.ceil(total / limit))
    if (page > last)
      void navigate({
        search: { keyword: keyword || undefined, page: last, limit },
        replace: true,
      })
  }, [
    query.data,
    query.isFetching,
    query.isError,
    page,
    total,
    limit,
    navigate,
    keyword,
  ])

  function reset() {
    setText('')
    void navigate({ search: {}, replace: true })
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Quản lý tác giả
          </h1>
          <p className="mt-2 text-sm text-[#475569]">
            Quản lý hồ sơ, tiểu sử và các ấn phẩm liên quan đến từng tác giả.
          </p>
        </div>
        {canManage && (
          <Button
            type="primary"
            icon={<UserAddOutlined />}
            onClick={() => setForm({ id: null })}
          >
            Thêm mới
          </Button>
        )}
      </header>
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
        <Input
          prefix={<SearchOutlined className="text-slate-400" />}
          aria-label="Tìm tên tác giả"
          className="!w-auto min-w-0 flex-1 !basis-56"
          allowClear
          maxLength={255}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Tìm theo tên tác giả…"
        />
        <Button icon={<ReloadOutlined />} onClick={reset}>
          Đặt lại
        </Button>
        <span
          className="rounded-full bg-[#E6F5F2] px-3 py-1 text-sm font-semibold text-[#006A63]"
          aria-live="polite"
        >
          {query.isPending || query.isError ? '—' : total} tác giả
        </span>
      </div>
      {query.isError ? (
        <QueryErrorState
          subject="danh sách tác giả"
          error={query.error}
          onRetry={() => {
            void query.refetch()
          }}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-sm">
          <Table<Author>
            rowKey="id"
            loading={query.isFetching}
            pagination={false}
            dataSource={query.data?.data ?? []}
            size="middle"
            tableLayout="fixed"
            scroll={{ x: 820 }}
            locale={{
              emptyText: (
                <Empty
                  description={
                    keyword
                      ? 'Không tìm thấy tác giả phù hợp'
                      : 'Chưa có tác giả'
                  }
                >
                  {keyword && <Button onClick={reset}>Đặt lại</Button>}
                </Empty>
              ),
            }}
            columns={[
              {
                title: 'Tên tác giả',
                dataIndex: 'name',
                width: 245,
                render: (name: string, row) => (
                  <button
                    type="button"
                    className="cursor-pointer break-words text-left font-semibold text-[#006A63] hover:underline"
                    onClick={() => setSelected(row.id)}
                  >
                    {name}
                  </button>
                ),
              },
              {
                title: 'Tiểu sử tóm tắt',
                dataIndex: 'bio',
                render: (bio: string | null) => (
                  <div className="line-clamp-2 break-words text-slate-600">
                    {bio || '—'}
                  </div>
                ),
              },
              {
                title: 'Cập nhật',
                dataIndex: 'updated_at',
                width: 145,
                render: (value: string) => (
                  <Tooltip title={formatDateTime(value)}>
                    {formatDate(value)}
                  </Tooltip>
                ),
              },
              {
                title: 'Thao tác',
                key: 'actions',
                fixed: 'right',
                align: 'right',
                width: 120,
                render: (_, row) => (
                  <>
                    <Tooltip title="Xem hồ sơ">
                      <Button
                        type="text"
                        aria-label={'Xem hồ sơ ' + row.name}
                        icon={<EyeOutlined />}
                        onClick={() => setSelected(row.id)}
                      />
                    </Tooltip>
                    {canManage && (
                      <Tooltip title="Chỉnh sửa">
                        <Button
                          type="text"
                          aria-label={'Chỉnh sửa ' + row.name}
                          icon={<EditOutlined />}
                          onClick={() => setForm({ id: row.id })}
                        />
                      </Tooltip>
                    )}
                  </>
                ),
              },
            ]}
          />
          {total > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="text-sm text-slate-600">
                Hiển thị {(page - 1) * limit + 1}–
                {Math.min(page * limit, total)} trên {total} bản ghi
              </div>
              <Pagination
                current={page}
                total={total}
                pageSize={limit}
                showSizeChanger
                pageSizeOptions={sizes}
                responsive
                onChange={(next, size) =>
                  void navigate({
                    search: {
                      keyword: keyword || undefined,
                      page: size === limit ? next : 1,
                      limit: size,
                    },
                  })
                }
              />
            </div>
          )}
        </div>
      )}
      {selected && (
        <AuthorDrawer
          key={selected}
          id={selected}
          onClose={() => setSelected(undefined)}
          onEdit={
            canManage
              ? () => {
                  setForm({ id: selected })
                  setSelected(undefined)
                }
              : undefined
          }
        />
      )}
      {canManage && form && (
        <AuthorFormModal
          key={form.id ?? 'create'}
          id={form.id}
          onClose={() => setForm(undefined)}
          onSaved={() => {
            setForm(undefined)
            if (!form.id) {
              setText('')
              void navigate({ search: { limit }, replace: true })
            }
          }}
        />
      )}
    </div>
  )
}
