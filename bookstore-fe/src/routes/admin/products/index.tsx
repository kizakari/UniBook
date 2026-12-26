import { useRef, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Spin } from 'antd'
import { ApiError, isApiError } from '../../../lib/api/client'
import {
  permissions,
  useCurrentUser,
} from '../../../modules/admin/current-user'
import { QueryErrorState } from '../../../modules/admin/states'
import {
  detailQuery,
  references,
  send,
  states,
  formats,
  kinds,
  type Command,
  type Filters,
} from '../../../modules/products/api'
import { ProductList } from '../../../modules/products/list'
import { Editor } from '../../../modules/products/editor'
import { Profile } from '../../../modules/products/profile'

type Search = Filters & { id?: string; mode?: 'edit' | 'new' }
function parse(raw: Record<string, unknown>): Search {
  const str = (x: unknown, n = 255) =>
    typeof x === 'string' ? x.trim().slice(0, n) || undefined : undefined
  const id = (x: unknown) =>
    /^[1-9]\d{0,18}$/.test(String(x)) ? String(x) : undefined
  const num = (x: unknown, max: number) =>
    Number.isInteger(Number(x)) && Number(x) > 0 && Number(x) <= max
      ? Number(x)
      : undefined
  const choice = (value: unknown, opts: object) =>
    typeof value === 'string' && Object.hasOwn(opts, value) ? value : undefined
  const pid = raw.mode === 'new' ? undefined : id(raw.id)
  return {
    id: pid,
    mode:
      raw.mode === 'new'
        ? 'new'
        : pid && raw.mode === 'edit'
          ? 'edit'
          : undefined,
    page: num(raw.page, 999999999),
    limit: num(raw.limit, 100),
    keyword: str(raw.keyword),
    author_id: id(raw.author_id),
    category_id: id(raw.category_id),
    language: str(raw.language, 20),
    publisher: str(raw.publisher),
    publication_year: num(raw.publication_year, 9999),
    status: choice(raw.status, states),
    variant_type: choice(raw.variant_type, kinds),
    format: choice(raw.format, formats),
  }
}
export const Route = createFileRoute('/admin/products/')({
  validateSearch: parse,
  staticData: { crumbs: ['Quản lý sản phẩm', 'Ấn phẩm'] },
  head: () => ({ meta: [{ title: 'Quản lý ấn phẩm | UniBook' }] }),
  component: Products,
})
function Products() {
  const search = Route.useSearch()
  return <Screen key={[search.id, search.mode].join('/')} search={search} />
}
function Screen({ search }: { search: Search }) {
  const { id, mode, ...filters } = search
  const user = useCurrentUser()
  const canManage = permissions.manageProducts(user)
  const navigate = Route.useNavigate()
  const go = (next: Search) => {
    void navigate({ search: next })
  }
  const back = () => go(filters)
  const client = useQueryClient()
  const { message } = App.useApp()
  const refs = useQuery(references)
  const detail = useQuery(detailQuery(id ?? ''))
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const lock = useRef(false)
  const snapshot = detail.data
  async function reload() {
    setFailure('')
    await Promise.all([
      refs.refetch(),
      id ? detail.refetch() : Promise.resolve(),
    ])
  }
  async function run(cmd: Command) {
    if (lock.current || detail.isFetching || (!snapshot && mode !== 'new'))
      return false
    lock.current = true
    setBusy(true)
    setFailure('')
    try {
      const created = await send(cmd, snapshot?.etag)
      await Promise.all([
        client.invalidateQueries({ queryKey: ['products', 'list'] }),
        client.invalidateQueries({ queryKey: ['authors', 'products'] }),
        client.invalidateQueries({ queryKey: ['catalog'] }),
      ])
      if (id) await detail.refetch()
      if (mode === 'new' && created) go({ id: created })
      if (mode === 'edit') go({ ...filters, id })
      message.success('Đã lưu thay đổi.')
      return true
    } catch (error) {
      const text =
        isApiError(error) && error.status === 412
          ? 'Hồ sơ đã thay đổi ở phiên khác. Hãy đóng biểu mẫu và tải lại.'
          : error instanceof Error
            ? error.message
            : 'Không thể lưu. Hãy kiểm tra lại dữ liệu.'
      setFailure(text)
      message.error(text)
      return false
    } finally {
      setBusy(false)
      lock.current = false
    }
  }
  if (refs.isError || (id && detail.isError))
    return (
      <div className="grid gap-4">
        {id && <Button onClick={back}>Quay lại danh sách</Button>}
        <QueryErrorState
          subject="dữ liệu ấn phẩm"
          error={refs.error ?? detail.error}
          onRetry={() => {
            void reload()
          }}
        />
      </div>
    )
  if (!refs.data || (id && !snapshot))
    return (
      <div className="py-16 text-center">
        <Spin size="large" />
      </div>
    )
  return (
    <div className="flex min-w-0 flex-col gap-5">
      {failure && (
        <Alert
          type="error"
          showIcon
          message={failure}
          action={
            <Button
              onClick={() => {
                void reload()
              }}
            >
              Tải lại
            </Button>
          }
        />
      )}
      {mode && !canManage ? (
        <div className="grid gap-4">
          <Button onClick={back}>Quay lại danh sách</Button>
          <QueryErrorState
            subject="chức năng chỉnh sửa ấn phẩm"
            error={
              new ApiError(
                403,
                'FORBIDDEN',
                'Chỉ Quản lý sản phẩm mới có quyền thêm hoặc chỉnh sửa ấn phẩm.',
              )
            }
          />
        </div>
      ) : mode ? (
        <Editor
          key={snapshot?.etag ?? 'new'}
          p={snapshot?.product}
          refs={refs.data}
          busy={busy}
          run={run}
          back={() => (id ? go({ ...filters, id }) : back())}
        />
      ) : snapshot ? (
        <Profile
          p={snapshot.product}
          version={snapshot.etag}
          canManage={canManage}
          locked={snapshot.product.status === 'ARCHIVED' || !canManage}
          refs={refs.data}
          busy={busy || detail.isFetching}
          run={run}
          back={back}
          edit={() => go({ ...filters, id, mode: 'edit' })}
          reload={() => {
            void reload()
          }}
        />
      ) : (
        <ProductList
          key={JSON.stringify(filters)}
          filters={filters}
          refs={refs.data}
          apply={go}
          open={(pid, edit) =>
            go({
              ...filters,
              id: pid,
              mode: !pid ? 'new' : edit ? 'edit' : undefined,
            })
          }
        />
      )}
    </div>
  )
}
