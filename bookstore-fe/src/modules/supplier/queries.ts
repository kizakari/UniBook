import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { supplierApi } from './api'
import type {
  Supplier,
  SupplierCreateInput,
  SupplierListQuery,
  SupplierStatusInput,
  SupplierUpdateInput,
} from './types'

export const supplierKeys = {
  all: ['suppliers'] as const,
  list: (query: SupplierListQuery) =>
    [...supplierKeys.all, 'list', query] as const,
  detail: (id: string) => [...supplierKeys.all, 'detail', id] as const,
}

export const supplierListQuery = (query: SupplierListQuery) =>
  queryOptions({
    queryKey: supplierKeys.list(query),
    queryFn: () => supplierApi.list(query),
    placeholderData: keepPreviousData,
  })

export const supplierDetailQuery = (id: string) =>
  queryOptions({
    queryKey: supplierKeys.detail(id),
    queryFn: () => supplierApi.get(id),
  })

function useOnSaved() {
  const queryClient = useQueryClient()
  return (supplier: Supplier) => {
    queryClient.setQueryData(supplierKeys.detail(supplier.id), supplier)
    return queryClient.invalidateQueries({
      queryKey: [...supplierKeys.all, 'list'],
    })
  }
}

export function useCreateSupplier() {
  const onSaved = useOnSaved()
  return useMutation({
    mutationFn: (input: SupplierCreateInput) => supplierApi.create(input),
    onSuccess: onSaved,
  })
}

export function useUpdateSupplier(id: string) {
  const onSaved = useOnSaved()
  return useMutation({
    mutationFn: (args: { input: SupplierUpdateInput; ifMatch: string }) =>
      supplierApi.update(id, args.input, args.ifMatch),
    onSuccess: onSaved,
  })
}

export function useChangeSupplierStatus(id: string) {
  const onSaved = useOnSaved()
  return useMutation({
    mutationFn: (args: { input: SupplierStatusInput; ifMatch: string }) =>
      supplierApi.changeStatus(id, args.input, args.ifMatch),
    onSuccess: onSaved,
  })
}
