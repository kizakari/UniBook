import { createFileRoute, notFound } from '@tanstack/react-router'
import { bookQuery, booksQuery } from '../lib/queries'
import { ProductDetailPage } from '../modules/storefront/product-detail-page'

export const Route = createFileRoute('/products/$slug')({
  loader: async ({ context, params }) => {
    const [book, allBooks] = await Promise.all([
      context.queryClient.ensureQueryData(bookQuery(params.slug)),
      context.queryClient.ensureQueryData(booksQuery),
    ])
    if (!book) throw notFound()
    const relatedBooks = allBooks
      .filter((item) => item.slug !== book.slug)
      .slice(0, 4)
    return { book, relatedBooks }
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: (loaderData?.book.title ?? 'Ấn phẩm') + ' — UniBook' },
      { name: 'description', content: loaderData?.book.description ?? '' },
    ],
  }),
  component: Product,
})

function Product() {
  const { book, relatedBooks } = Route.useLoaderData()
  return <ProductDetailPage book={book} relatedBooks={relatedBooks} />
}
