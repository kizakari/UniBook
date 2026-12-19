import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { inventoryApi } from './api'
import type { InventoryListQuery } from './types'

export const inventoryKeys = {
  all: ['inventory'] as const,
  list: (query: InventoryListQuery) =>
    [...inventoryKeys.all, 'list', query] as const,
  detail: (warehouseId: string, variantId: string) =>
    [...inventoryKeys.all, 'detail', warehouseId, variantId] as const,
}

export const inventoryListQuery = (query: InventoryListQuery) =>
  queryOptions({
    queryKey: inventoryKeys.list(query),
    queryFn: () => inventoryApi.list(query),
    placeholderData: keepPreviousData,
  })

export const inventoryDetailQuery = (warehouseId: string, variantId: string) =>
  queryOptions({
    queryKey: inventoryKeys.detail(warehouseId, variantId),
    queryFn: () => inventoryApi.get(warehouseId, variantId),
  })
