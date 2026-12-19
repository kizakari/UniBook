import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { booksQuery } from '../lib/queries'
import { Hero } from '../modules/storefront/hero'
import {
  Faculties,
  FeaturedBooks,
  Perks,
  Promo,
  SearchBar,
  StoreFooter,
} from '../modules/storefront/sections'

export const Route = createFileRoute('/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(booksQuery),
  head: () => ({
    meta: [{ title: 'UniBook — Nhà sách giáo trình đại học' }],
    links: [
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      {
        rel: 'preconnect',
        href: 'https://fonts.gstatic.com',
        crossOrigin: 'anonymous',
      },
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Anton&family=Be+Vietnam+Pro:wght@400;500;600;700&display=swap',
      },
    ],
  }),
  component: Home,
})

function Home() {
  const { data: books } = useSuspenseQuery(booksQuery)
  const [query, setQuery] = useState('')
  return (
    <div className="min-h-screen bg-[#F8FAFC] font-['Be_Vietnam_Pro',system-ui,sans-serif] text-[#0F172A]">
      <Hero />
      <main>
        <SearchBar onSearch={setQuery} />
        <Faculties />
        <FeaturedBooks
          books={books}
          query={query}
          onClear={() => setQuery('')}
        />
        <Perks />
        <Promo />
      </main>
      <StoreFooter />
    </div>
  )
}
