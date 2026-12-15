import { queryOptions } from '@tanstack/react-query'
import { getBooks, getBook } from './server-functions'
export const booksQuery = queryOptions({
  queryKey: ['books'],
  queryFn: () => getBooks(),
  staleTime: 30000,
})
export const bookQuery = (slug: string) =>
  queryOptions({
    queryKey: ['books', slug],
    queryFn: () => getBook({ data: slug }),
    staleTime: 30000,
  })
