import { queryOptions } from '@tanstack/react-query'
import { http, type Page } from '../../lib/api/client'
import { authorsApi } from '../authors/api'
import { categoryApi } from '../categories/api'

export const states = {
  DRAFT: 'Bản nháp',
  ACTIVE: 'Đang hoạt động',
  INACTIVE: 'Ngừng hoạt động',
  ARCHIVED: 'Đã lưu trữ',
}
export const formats = {
  PAPERBACK: 'Bìa mềm',
  HARDCOVER: 'Bìa cứng',
  PDF: 'PDF',
  EPUB: 'EPUB',
}
export const kinds = { PHYSICAL: 'Vật lý', DIGITAL: 'Bản số' }
export const roles = {
  AUTHOR: 'Tác giả',
  EDITOR: 'Biên tập',
  TRANSLATOR: 'Dịch giả',
  COMPILER: 'Biên soạn',
  CO_AUTHOR: 'Đồng tác giả',
}
export const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }))
export type AuthorLink = {
  author_id: string
  name: string
  role: string
  author_order: number
}
export type Variant = {
  id: string
  sku: string
  format: keyof typeof formats
  variant_type: keyof typeof kinds
  price: string
  isbn: string | null
  weight_grams: number | null
  page_count: number | null
  status: 'ACTIVE' | 'INACTIVE'
}
export type Picture = {
  id: string
  variant_id: string | null
  alt_text: string | null
  file_name: string
  sort_order: number
  is_primary: boolean
  image_type: string
}
export type Asset = {
  id: string
  variant_id: string
  file_name: string
  version: number
  version_notes: string | null
  file_size_bytes: string
  is_active: boolean
  created_at: string
  mime_type: string
}
export interface Product {
  id: string
  title: string
  category_id: string
  category_name: string
  status: keyof typeof states
  description: string | null
  publisher: string | null
  publication_year: number | null
  language: string | null
  edition: string | null
  slug: string
  created_at: string
  updated_at: string
  archived_at: string | null
}
export type Summary = Product & {
  variant_count: number
  primary_image: Picture | null
}
export type Detail = Product & {
  authors: AuthorLink[]
  variants: Variant[]
  images: Picture[]
  assets: Asset[]
}
export type Snapshot = { product: Detail; etag: string }
export type Filters = {
  keyword?: string
  category_id?: string
  author_id?: string
  publisher?: string
  publication_year?: number
  language?: string
  status?: string
  variant_type?: string
  format?: string
  page?: number
  limit?: number
}
export type Command = {
  method: 'post' | 'patch' | 'put' | 'delete'
  url: string
  body?: unknown
}
export const path = (id: string) => '/products/' + id
export const src = (id: string, img: string) =>
  http.getUri({ url: path(id) + '/images/' + img + '/content' })
export const listQuery = (params: Filters) =>
  queryOptions({
    queryKey: ['products', 'list', params],
    queryFn: async () =>
      (await http.get<Page<Summary>>('/products', { params })).data,
    retry: 1,
  })
export const detailQuery = (id: string) =>
  queryOptions({
    queryKey: ['products', 'detail', id],
    enabled: Boolean(id),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: 0,
    refetchOnMount: 'always',
    queryFn: async (): Promise<Snapshot> => {
      const result = await http.get<{ data: Detail }>(path(id))
      const etag = result.headers.etag
      if (typeof etag !== 'string' || !etag)
        throw new Error('Không nhận được phiên bản hồ sơ.')
      return { product: result.data.data, etag }
    },
  })
export const references = queryOptions({
  queryKey: ['products', 'references'],
  retry: 1,
  queryFn: async () => {
    const [categories, first] = await Promise.all([
      categoryApi.listAll(),
      authorsApi.list({ page: 1, limit: 100 }),
    ])
    const authors = [...first.data]
    for (let page = 2; page <= Math.ceil(first.meta.total / 100); page++)
      authors.push(...(await authorsApi.list({ page, limit: 100 })).data)
    return {
      categories,
      authors: authors.map((a) => ({
        value: a.id,
        label: a.name + ' · #' + a.id,
      })),
    }
  },
})
export type Refs = {
  categories: { id: string; name: string; status: string }[]
  authors: { value: string; label: string }[]
}
export const send = async (cmd: Command, etag?: string) => {
  const res = await http.request<{ data: { id: string } }>({
    method: cmd.method,
    url: cmd.url,
    data: cmd.body,
    timeout: cmd.body instanceof FormData ? 120000 : 15000,
    headers: etag ? { 'If-Match': etag } : {},
  })
  return res.data?.data?.id
}
export type Actions = {
  p: Detail
  refs: Refs
  locked: boolean
  busy: boolean
  run: (command: Command) => Promise<boolean>
}
