import {
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { http } from '../../lib/api/client'

export type ManagedRoleCode =
  | 'SYSTEM_ADMIN'
  | 'PRODUCT_MANAGER'
  | 'INVENTORY_MANAGER'
  | 'WAREHOUSE_STAFF'

export interface ManagedUser {
  id: string
  username: string
  display_name: string
  status: 'ACTIVE' | 'INACTIVE'
  role: ManagedRoleCode | null
  scope_type: 'GLOBAL' | 'WAREHOUSE' | null
  warehouse_id: string | null
  warehouse_code: string | null
  warehouse_name: string | null
  last_login_at: string | null
  created_at: string
  updated_at: string
}

export interface UserFilters {
  keyword?: string
  role?: ManagedRoleCode
  warehouse_id?: string
  status?: 'ACTIVE' | 'INACTIVE'
  page: number
  limit: number
}

export interface UserListResponse {
  data: ManagedUser[]
  meta: {
    page: number
    limit: number
    total: number
  }
}

export const userAdminKeys = {
  all: ['users-admin'] as const,
  list: (filters: UserFilters) => [...userAdminKeys.all, 'list', filters] as const,
}

export function usersAdminQuery(filters: UserFilters, enabled = true) {
  return queryOptions({
    queryKey: userAdminKeys.list(filters),
    enabled,
    queryFn: async (): Promise<UserListResponse> => {
      const params: Record<string, string | number> = {
        page: filters.page,
        limit: filters.limit,
      }
      if (filters.keyword?.trim()) params.keyword = filters.keyword.trim()
      if (filters.role) params.role = filters.role
      if (filters.warehouse_id) params.warehouse_id = filters.warehouse_id
      if (filters.status) params.status = filters.status
      const { data } = await http.get<UserListResponse>('/users', { params })
      return data
    },
  })
}

export function useCreateManagedUser() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      username: string
      display_name: string
      password: string
      role: ManagedRoleCode
      scope_type: 'GLOBAL' | 'WAREHOUSE'
      warehouse_id: string | null
    }) => {
      const { data } = await http.post<{ data: ManagedUser }>('/users', input)
      return data.data
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: userAdminKeys.all })
    },
  })
}

export function useUpdateManagedUser() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      userId,
      ...input
    }: {
      userId: string
      display_name: string
      role: ManagedRoleCode
      scope_type: 'GLOBAL' | 'WAREHOUSE'
      warehouse_id: string | null
    }) => {
      const { data } = await http.patch<{ data: ManagedUser }>(
        `/users/${encodeURIComponent(userId)}`,
        input,
      )
      return data.data
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: userAdminKeys.all })
    },
  })
}

export function useTransferUserWarehouse() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      userId,
      warehouse_id,
      reason,
    }: {
      userId: string
      warehouse_id: string
      reason: string
    }) => {
      const { data } = await http.post<{ data: ManagedUser }>(
        `/users/${encodeURIComponent(userId)}/transfer-warehouse`,
        { warehouse_id, reason },
      )
      return data.data
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: userAdminKeys.all })
    },
  })
}

export function useSetUserStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      userId,
      status,
    }: {
      userId: string
      status: 'ACTIVE' | 'INACTIVE'
    }) => {
      const { data } = await http.post<{ data: ManagedUser }>(
        `/users/${encodeURIComponent(userId)}/status`,
        { status },
      )
      return data.data
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: userAdminKeys.all })
    },
  })
}

export function useResetUserPassword() {
  return useMutation({
    mutationFn: async ({
      userId,
      password,
    }: {
      userId: string
      password: string
    }) => {
      await http.post(`/users/${encodeURIComponent(userId)}/reset-password`, {
        password,
      })
    },
  })
}
