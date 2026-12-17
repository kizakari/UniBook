import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { warehouseApi } from './api'
import type {
  Warehouse,
  WarehouseCreateInput,
  WarehouseListQuery,
  WarehouseStatusInput,
  WarehouseUpdateInput,
} from './types'

export const warehouseKeys = {
  all: ['warehouses'] as const,
  list: (query: WarehouseListQuery) =>
    [...warehouseKeys.all, 'list', query] as const,
  detail: (id: string) => [...warehouseKeys.all, 'detail', id] as const,
}

export const warehouseListQuery = (query: WarehouseListQuery) =>
  queryOptions({
    queryKey: warehouseKeys.list(query),
    queryFn: () => warehouseApi.list(query),
    placeholderData: keepPreviousData,
  })

export const warehouseDetailQuery = (id: string) =>
  queryOptions({
    queryKey: warehouseKeys.detail(id),
    queryFn: () => warehouseApi.get(id),
  })

function useOnSaved() {
  const queryClient = useQueryClient()
  return (warehouse: Warehouse) => {
    queryClient.setQueryData(warehouseKeys.detail(warehouse.id), warehouse)
    return queryClient.invalidateQueries({
      queryKey: [...warehouseKeys.all, 'list'],
    })
  }
}

export function useCreateWarehouse() {
  const onSaved = useOnSaved()
  return useMutation({
    mutationFn: (input: WarehouseCreateInput) => warehouseApi.create(input),
    onSuccess: onSaved,
  })
}

export function useUpdateWarehouse(id: string) {
  const onSaved = useOnSaved()
  return useMutation({
    mutationFn: (args: { input: WarehouseUpdateInput; ifMatch: string }) =>
      warehouseApi.update(id, args.input, args.ifMatch),
    onSuccess: onSaved,
  })
}

export function useChangeWarehouseStatus(id: string) {
  const onSaved = useOnSaved()
  return useMutation({
    mutationFn: (args: { input: WarehouseStatusInput; ifMatch: string }) =>
      warehouseApi.changeStatus(id, args.input, args.ifMatch),
    onSuccess: onSaved,
  })
}
