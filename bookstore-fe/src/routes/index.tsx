import { createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { booksQuery } from '../lib/queries'
import { HomePage } from '../modules/storefront/home-page'

export const Route = createFileRoute('/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(booksQuery),
  head: () => ({
    meta: [{ title: 'UniBook — Nền tảng Giáo trình & Ấn phẩm Đại học' }],
  }),
  component: Home,
})

function Home() {
  const { data: books } = useSuspenseQuery(booksQuery)
  return <HomePage books={books} />
}
