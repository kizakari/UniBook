import { createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { booksQuery } from '../lib/queries'
import { ProductsPage } from '../modules/storefront/products-page'

export const Route = createFileRoute('/products/')({
  validateSearch: (search: Record<string, unknown>): { q?: string } => ({
    q:
      typeof search.q === 'string' && search.q.trim()
        ? search.q.trim()
        : undefined,
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(booksQuery),
  head: () => ({
    meta: [{ title: 'Kho Giáo trình & Ấn phẩm Học thuật — UniBook' }],
  }),
  component: Products,
})

function Products() {
  const { q } = Route.useSearch()
  const { data } = useSuspenseQuery(booksQuery)
  return <ProductsPage books={data} initialQuery={q} />
}
