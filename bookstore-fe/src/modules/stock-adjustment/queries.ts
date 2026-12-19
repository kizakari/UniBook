import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { inventoryKeys } from '../inventory/queries'
import { movementKeys } from '../stock-movement/queries'
import { stocktakeKeys } from '../stocktake/queries'
import { adjustmentApi } from './api'
import type { AdjustmentDetail, AdjustmentListQuery } from './types'

export const adjustmentKeys = {
  all: ['stock-adjustments'] as const,
  list: (query: AdjustmentListQuery) =>
    [...adjustmentKeys.all, 'list', query] as const,
  detail: (id: string) => [...adjustmentKeys.all, 'detail', id] as const,
}

export const adjustmentListQuery = (query: AdjustmentListQuery) =>
  queryOptions({
    queryKey: adjustmentKeys.list(query),
    queryFn: () => adjustmentApi.list(query),
    placeholderData: keepPreviousData,
  })

export const adjustmentDetailQuery = (id: string) =>
  queryOptions({
    queryKey: adjustmentKeys.detail(id),
    queryFn: () => adjustmentApi.get(id),
  })

/**
 * Mọi thao tác ghi trả AdjustmentDetail mới: đặt vào cache chi tiết, làm mới danh sách.
 * Duyệt làm đổi tồn kho và lịch sử biến động nên làm mới cả hai. Đề xuất lập từ kiểm kê thì
 * làm mới phiếu kiểm kê để nút "Tạo đề xuất điều chỉnh" / "Xem đề xuất" hiện đúng.
 */
export function useAdjustmentMutation<A>(
  fn: (args: A) => Promise<AdjustmentDetail>,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (detail) => {
      queryClient.setQueryData(adjustmentKeys.detail(detail.id), detail)
      void queryClient.invalidateQueries({
        queryKey: [...adjustmentKeys.all, 'list'],
      })
      if (detail.stocktake_id)
        void queryClient.invalidateQueries({
          queryKey: stocktakeKeys.detail(detail.stocktake_id),
        })
      if (detail.status === 'APPROVED') {
        void queryClient.invalidateQueries({ queryKey: inventoryKeys.all })
        void queryClient.invalidateQueries({ queryKey: movementKeys.all })
      }
    },
  })
}
