import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { movementApi } from './api'
import type { MovementListQuery } from './types'

export const movementKeys = {
  all: ['stock-movements'] as const,
  list: (query: MovementListQuery) =>
    [...movementKeys.all, 'list', query] as const,
  detail: (id: string) => [...movementKeys.all, 'detail', id] as const,
}

export const movementListQuery = (query: MovementListQuery) =>
  queryOptions({
    queryKey: movementKeys.list(query),
    queryFn: () => movementApi.list(query),
    placeholderData: keepPreviousData,
  })

export const movementDetailQuery = (id: string) =>
  queryOptions({
    queryKey: movementKeys.detail(id),
    queryFn: () => movementApi.get(id),
  })
