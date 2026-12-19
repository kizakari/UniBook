import { Button, Select, Tag } from 'antd'
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
} from '@ant-design/icons'
import {
  states,
  roles,
  options,
  type Product,
  type AuthorLink,
  type Refs,
} from './api'

export function State({ value }: { value: Product['status'] }) {
  return (
    <Tag
      color={
        {
          DRAFT: 'blue',
          ACTIVE: 'green',
          INACTIVE: 'orange',
          ARCHIVED: 'default',
        }[value]
      }
    >
      {states[value]}
    </Tag>
  )
}
export function Header({
  title,
  sub,
  children,
}: {
  title: string
  sub?: string
  children?: React.ReactNode
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 flex-1">
        <h1 className="break-words text-2xl font-bold text-slate-900">
          {title}
        </h1>
        {sub && <p className="mt-1 text-sm text-slate-600">{sub}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </header>
  )
}
export const panel =
  'min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm'
export const linksInput = (items: AuthorLink[]) =>
  items.map(({ author_id, role }, i) => ({
    author_id,
    role,
    author_order: i + 1,
  }))
export function Links({
  value,
  onChange,
  refs,
  disabled,
}: {
  value: AuthorLink[]
  onChange: (items: AuthorLink[]) => void
  refs: Refs
  disabled?: boolean
}) {
  function move(index: number, by: number) {
    const copy = value.slice()
    copy.splice(index + by, 0, ...copy.splice(index, 1))
    onChange(copy)
  }
  return (
    <div className="grid gap-3">
      {!disabled && (
        <Select<string | null>
          showSearch
          optionFilterProp="label"
          placeholder="Thêm tác giả theo tên hoặc mã"
          value={null}
          options={refs.authors.filter(
            (a) => !value.some((x) => x.author_id === a.value),
          )}
          onChange={(id) =>
            id &&
            onChange([
              ...value,
              {
                author_id: id,
                name: refs.authors.find((a) => a.value === id)?.label ?? id,
                role: 'AUTHOR',
                author_order: value.length + 1,
              },
            ])
          }
        />
      )}
      {!value.length && (
        <p className="text-slate-500">Chưa có tác giả liên kết.</p>
      )}
      {value.map((a, i) => (
        <div
          className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-3"
          key={a.author_id}
        >
          <strong className="min-w-36 flex-1 break-words">
            {i + 1}. {a.name}
          </strong>
          {disabled ? (
            (roles[a.role as keyof typeof roles] ?? a.role)
          ) : (
            <>
              <Select
                className="w-40"
                options={options(roles)}
                value={a.role}
                onChange={(role) =>
                  onChange(value.map((x) => (x === a ? { ...x, role } : x)))
                }
              />
              <Button
                aria-label="Lên"
                disabled={!i}
                icon={<ArrowUpOutlined />}
                onClick={() => move(i, -1)}
              />
              <Button
                aria-label="Xuống"
                disabled={i === value.length - 1}
                icon={<ArrowDownOutlined />}
                onClick={() => move(i, 1)}
              />
              <Button
                danger
                aria-label="Gỡ liên kết"
                icon={<DeleteOutlined />}
                onClick={() => onChange(value.filter((x) => x !== a))}
              />
            </>
          )}
        </div>
      ))}
    </div>
  )
}
