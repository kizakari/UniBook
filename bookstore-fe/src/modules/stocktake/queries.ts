import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { stocktakeApi } from './api'
import type { StocktakeDetail, StocktakeListQuery } from './types'

export const stocktakeKeys = {
  all: ['stocktakes'] as const,
  list: (query: StocktakeListQuery) =>
    [...stocktakeKeys.all, 'list', query] as const,
  detail: (id: string) => [...stocktakeKeys.all, 'detail', id] as const,
}

export const stocktakeListQuery = (query: StocktakeListQuery) =>
  queryOptions({
    queryKey: stocktakeKeys.list(query),
    queryFn: () => stocktakeApi.list(query),
    placeholderData: keepPreviousData,
  })

export const stocktakeDetailQuery = (id: string) =>
  queryOptions({
    queryKey: stocktakeKeys.detail(id),
    queryFn: () => stocktakeApi.get(id),
  })

/** Thao tác ghi trả StocktakeDetail mới: đặt vào cache chi tiết, làm mới danh sách. Kiểm kê không đổi tồn. */
export function useStocktakeMutation<A>(
  fn: (args: A) => Promise<StocktakeDetail>,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (detail) => {
      queryClient.setQueryData(stocktakeKeys.detail(detail.id), detail)
      void queryClient.invalidateQueries({
        queryKey: [...stocktakeKeys.all, 'list'],
      })
    },
  })
}
