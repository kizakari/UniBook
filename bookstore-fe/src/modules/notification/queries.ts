import { useEffect } from 'react'
import { queryOptions, useQueryClient } from '@tanstack/react-query'
import { notificationApi } from './api'

export const notificationKeys = {
  all: ['notifications'] as const,
  pendingSummary: () => [...notificationKeys.all, 'pending-summary'] as const,
}

export function pendingSummaryQuery(enabled: boolean) {
  return queryOptions({
    queryKey: notificationKeys.pendingSummary(),
    queryFn: () => notificationApi.getPendingSummary(),
    enabled,
    staleTime: 10_000,
    refetchOnWindowFocus: true,
    refetchInterval: enabled ? 60_000 : false,
  })
}

/** Kết nối SSE thời gian thực cho Quản lý kho để cập nhật tức thì số yêu cầu chờ duyệt chưa xem. */
export function usePendingApprovalStream(enabled: boolean) {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || !('EventSource' in window))
      return

    const source = new EventSource('/api/v1/notifications/stream')
    const handleChanged = () => {
      void queryClient.invalidateQueries({
        queryKey: notificationKeys.pendingSummary(),
      })
    }

    source.addEventListener('pending_changed', handleChanged)

    return () => {
      source.removeEventListener('pending_changed', handleChanged)
      source.close()
    }
  }, [enabled, queryClient])
}
