import { createServerFn } from '@tanstack/react-start'
import axios from 'axios'
import type { ApiResponse, Book } from './types'
async function request<T>(path: string, allowNotFound = false): Promise<T> {
  try {
    return (
      await axios.get<ApiResponse<T>>(
        (process.env.API_INTERNAL_URL || 'http://127.0.0.1:4000') +
          '/api' +
          path,
        {
          timeout: 5000,
        },
      )
    ).data.data
  } catch (error) {
    if (
      allowNotFound &&
      axios.isAxiosError(error) &&
      error.response?.status === 404
    )
      return null as T
    throw new Error('Không thể tải dữ liệu từ API.')
  }
}
export const getBooks = createServerFn({ method: 'GET' }).handler(() =>
  request<Book[]>('/products'),
)
export const getBook = createServerFn({ method: 'GET' })
  .validator((slug: unknown) => {
    if (typeof slug !== 'string' || !slug || slug.length > 255)
      throw new Error('Đường dẫn sản phẩm không hợp lệ.')
    return slug
  })
  .handler(({ data: slug }) =>
    request<Book | null>('/products/' + encodeURIComponent(slug), true),
  )
