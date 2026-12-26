import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Avatar, Button, Drawer, Empty, Spin } from 'antd'
import { BookOutlined, EditOutlined } from '@ant-design/icons'
import { formatDateTime } from '../../../lib/format'
import { QueryErrorState } from '../../admin/states'
import { authorsApi } from '../api'
import { authorQuery } from '../queries'

export function AuthorDrawer({
  id,
  onClose,
  onEdit,
}: {
  id: string
  onClose: () => void
  onEdit?: () => void
}) {
  const [showBooks, setShowBooks] = useState(false)
  const detail = useQuery(authorQuery(id))
  const books = useQuery({
    queryKey: ['authors', 'products', id],
    queryFn: () => authorsApi.products(id),
    enabled: showBooks,
    retry: 1,
  })
  const author = detail.data?.data
  return (
    <Drawer
      open
      onClose={onClose}
      width="min(480px, 100vw)"
      title="Hồ sơ tác giả"
      extra={
        onEdit ? (
          <Button
            icon={<EditOutlined />}
            disabled={!author || detail.isError}
            onClick={onEdit}
          >
            Chỉnh sửa
          </Button>
        ) : undefined
      }
    >
      {detail.isPending ? (
        <Spin />
      ) : detail.isError ? (
        <QueryErrorState
          subject="hồ sơ tác giả"
          error={detail.error}
          onRetry={() => {
            void detail.refetch()
          }}
        />
      ) : (
        author && (
          <div className="flex flex-col gap-6">
            <div className="flex items-center gap-4">
              <Avatar
                size={56}
                className="!shrink-0 !bg-[#E1F4F0] !text-[#006A63]"
              >
                {author.name
                  .split(/\s+/)
                  .slice(-2)
                  .map((part) => part.charAt(0))
                  .join('')
                  .toUpperCase()}
              </Avatar>
              <div className="min-w-0">
                <h2 className="break-words text-xl font-bold">{author.name}</h2>
                <span className="text-slate-500">Mã tác giả #{id}</span>
              </div>
            </div>
            <section>
              <h3 className="mb-2 font-semibold">Tiểu sử &amp; chuyên môn</h3>
              <p className="whitespace-pre-wrap break-words leading-6 text-slate-600">
                {author.bio || 'Chưa có tiểu sử.'}
              </p>
            </section>
            <dl className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-500">Ngày tạo hồ sơ</dt>
                <dd>{formatDateTime(author.created_at)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Cập nhật gần nhất</dt>
                <dd>{formatDateTime(author.updated_at)}</dd>
              </div>
            </dl>
            <Button
              icon={<BookOutlined />}
              onClick={() => setShowBooks(!showBooks)}
              aria-expanded={showBooks}
            >
              {showBooks ? 'Ẩn ấn phẩm liên quan' : 'Xem ấn phẩm liên quan'}
            </Button>
            {showBooks &&
              (books.isPending ? (
                <Spin />
              ) : books.isError ? (
                <QueryErrorState
                  subject="ấn phẩm liên quan"
                  error={books.error}
                  onRetry={() => {
                    void books.refetch()
                  }}
                />
              ) : books.data.length ? (
                <ul className="divide-y divide-slate-200">
                  {books.data.map((book) => (
                    <li key={book.id + ':' + book.role} className="py-3">
                      <strong className="break-words">{book.title}</strong>
                      <div className="text-xs text-slate-500">
                        #{book.id} · {book.role}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty description="Chưa có ấn phẩm liên quan" />
              ))}
          </div>
        )
      )}
    </Drawer>
  )
}
