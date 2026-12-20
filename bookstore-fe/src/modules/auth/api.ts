// API đăng nhập (/api/v1/auth). Luôn gọi backend thật, không có bản giả:
// khu quản trị cần backend chạy (`pnpm dev` chạy cả hai).
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { http } from '../../lib/api/client'

export type ScopeType = 'GLOBAL' | 'WAREHOUSE' | 'BRANCH' | 'STORE' | 'REGISTER'

export interface RoleAssignment {
  role: string
  scope_type: ScopeType
  scope_id: string | null
  scope_code: string | null
  scope_name: string | null
  is_default: boolean
}

export interface SessionUser {
  id: string
  username: string
  display_name: string
  roles: string[]
  assignments?: RoleAssignment[]
}

export interface LoginInput {
  username: string
  password: string
  remember: boolean
}

export const authApi = {
  async me() {
    const res = await http.get<{ data: { user: SessionUser } }>('/auth/me')
    return res.data.data.user
  },
  async login(input: LoginInput) {
    const res = await http.post<{
      data: { user: SessionUser; expires_at: string }
    }>('/auth/login', input)
    return res.data.data.user
  },
  async logout() {
    await http.post('/auth/logout')
  },
}

export const meQuery = queryOptions({
  queryKey: ['auth', 'me'],
  queryFn: authApi.me,
  staleTime: 5 * 60 * 1000,
  retry: false,
})

export function useLogin() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: authApi.login,
    onSuccess: (user) => queryClient.setQueryData(meQuery.queryKey, user),
  })
}

export function useLogout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: authApi.logout,
    // Xóa toàn bộ dữ liệu đã tải để người đăng nhập sau không thấy dữ liệu cũ.
    onSettled: () => queryClient.clear(),
  })
}

/** Chỉ cho chuyển hướng tới đường dẫn nội bộ (chặn open redirect qua ?redirect=). */
export function safeRedirect(value: unknown, fallback = '/admin/warehouses') {
  if (typeof value !== 'string') return fallback
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\'))
    return fallback
  if (value === '/login' || value.startsWith('/login?')) return fallback
  return value
}
