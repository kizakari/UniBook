import { createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { booksQuery } from '../lib/queries'
import { BookList } from '../modules/catalog/book-list'
export const Route = createFileRoute('/products/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(booksQuery),
  head: () => ({ meta: [{ title: 'Ấn phẩm — Bookstore' }] }),
  component: Products,
})
function Products() {
  const { data } = useSuspenseQuery(booksQuery)
  return (
    <main>
      <h1>Ấn phẩm mẫu</h1>
      <BookList books={data} />
    </main>
  )
}
