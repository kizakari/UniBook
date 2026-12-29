import { queryOptions } from '@tanstack/react-query'
import { http } from '../../lib/api/client'

export interface AuditLogItem {
  id: string
  actor_id: string
  actor_username: string | null
  actor_name: string
  entity_type: string
  entity_id: string
  action: string
  old_values: Record<string, unknown> | null
  new_values: Record<string, unknown> | null
  created_at: string
}

export interface AuditLogFilters {
  keyword?: string
  entity_type?: string
  action?: string
  from?: string
  to?: string
  page: number
  limit: number
}

export interface AuditLogListResponse {
  data: AuditLogItem[]
  meta: {
    page: number
    limit: number
    total: number
  }
}

export const auditLogKeys = {
  all: ['audit-logs'] as const,
  list: (filters: AuditLogFilters) =>
    [...auditLogKeys.all, 'list', filters] as const,
}

export function auditLogsQuery(filters: AuditLogFilters, enabled = true) {
  return queryOptions({
    queryKey: auditLogKeys.list(filters),
    enabled,
    queryFn: async (): Promise<AuditLogListResponse> => {
      const params: Record<string, string | number> = {
        page: filters.page,
        limit: filters.limit,
      }
      if (filters.keyword?.trim()) params.keyword = filters.keyword.trim()
      if (filters.entity_type) params.entity_type = filters.entity_type
      if (filters.action) params.action = filters.action
      if (filters.from) params.from = filters.from
      if (filters.to) params.to = filters.to
      const { data } = await http.get<AuditLogListResponse>('/audit-logs', {
        params,
      })
      return data
    },
  })
}
