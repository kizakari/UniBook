import { createFileRoute, notFound, Link } from '@tanstack/react-router'
import { bookQuery } from '../lib/queries'
import { price } from '../modules/catalog/book-list'
export const Route = createFileRoute('/products/$slug')({
  loader: async ({ context, params }) => {
    const book = await context.queryClient.ensureQueryData(
      bookQuery(params.slug),
    )
    if (!book) throw notFound()
    return book
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: (loaderData?.title ?? 'Ấn phẩm') + ' — Bookstore' },
      { name: 'description', content: loaderData?.description ?? '' },
    ],
  }),
  component: Product,
})
function Product() {
  const book = Route.useLoaderData()
  return (
    <main>
      <Link to="/products">← Danh mục</Link>
      <article className="detail">
        <h1>{book.title}</h1>
        <p>{book.author}</p>
        <strong>{price(book.price)}</strong>
        <p>{book.description}</p>
        <p className="text-slate-500">
          Ấn phẩm minh họa, chưa có chức năng mua hàng.
        </p>
      </article>
    </main>
  )
}
