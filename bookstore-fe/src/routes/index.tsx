import { createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { booksQuery } from '../lib/queries'
import { BookList } from '../modules/catalog/book-list'
export const Route = createFileRoute('/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(booksQuery),
  component: Home,
})
function Home() {
  const { data: books } = useSuspenseQuery(booksQuery)
  return (
    <main>
      <p className="text-blue-700 font-semibold">SÁCH & GIÁO TRÌNH ĐẠI HỌC</p>
      <h1>Chào mừng đến Bookstore</h1>
      <p>
        Nền tảng khởi đầu cho hệ thống quản lý và kinh doanh ấn phẩm học thuật.
      </p>
      <BookList books={books} />
    </main>
  )
}
