import { http, type Page } from '../../lib/api/client'

export interface Author {
  id: string
  name: string
  bio: string | null
  created_at: string
  updated_at: string
}

export type AuthorInput = Pick<Author, 'name' | 'bio'>
export type AuthorDetail = { data: Author; etag: string }
export type Match = Pick<Author, 'id' | 'name' | 'bio'>
export type BookLink = { id: string; title: string; role: string }
export type ListParams = { keyword?: string; page: number; limit: number }

export const authorsApi = {
  async list(params: ListParams) {
    return (await http.get<Page<Author>>('/authors', { params })).data
  },
  async get(id: string): Promise<AuthorDetail> {
    const result = await http.get<{ data: Author }>(
      '/authors/' + encodeURIComponent(id),
    )
    const etag = result.headers.etag
    if (typeof etag !== 'string' || !etag)
      throw new Error('Không nhận được phiên bản tác giả.')
    return { data: result.data.data, etag }
  },
  async matches(name: string) {
    return (
      await http.get<{ data: Match[] }>('/authors/matches', {
        params: { name },
      })
    ).data.data
  },
  async products(id: string) {
    return (
      await http.get<{ data: BookLink[] }>(
        '/authors/' + encodeURIComponent(id) + '/products',
      )
    ).data.data
  },
  async save(input: AuthorInput, detail?: AuthorDetail) {
    if (!detail)
      return (await http.post<{ data: Author }>('/authors', input)).data.data
    const changes: Partial<AuthorInput> = {}
    if (input.name !== detail.data.name) changes.name = input.name
    if (input.bio !== detail.data.bio) changes.bio = input.bio
    if (Object.keys(changes).length === 0) return detail.data
    return (
      await http.patch<{ data: Author }>(
        '/authors/' + encodeURIComponent(detail.data.id),
        changes,
        { headers: { 'If-Match': detail.etag } },
      )
    ).data.data
  },
}
