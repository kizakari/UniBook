import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { stockReceiptApi } from './api'
import type {
  CreateStockReceiptInput,
  StockReceiptListQuery,
  UpdateStockReceiptInput,
} from './types'

export const stockReceiptKeys = {
  all: ['stock-receipts'] as const,
  lists: () => [...stockReceiptKeys.all, 'list'] as const,
  list: (query: StockReceiptListQuery) =>
    [...stockReceiptKeys.lists(), query] as const,
  detail: (id: string) => [...stockReceiptKeys.all, 'detail', id] as const,
  batch: (id: string, batchId: string) =>
    [...stockReceiptKeys.all, 'batch', id, batchId] as const,
  variants: (keyword?: string) =>
    [...stockReceiptKeys.all, 'variants', keyword ?? ''] as const,
  eligibleTransferIssues: () =>
    [...stockReceiptKeys.all, 'eligible-transfer-issues'] as const,
}

export const stockReceiptListQuery = (query: StockReceiptListQuery) =>
  queryOptions({
    queryKey: stockReceiptKeys.list(query),
    queryFn: () => stockReceiptApi.list(query),
    placeholderData: keepPreviousData,
  })

export const stockReceiptDetailQuery = (id: string) =>
  queryOptions({
    queryKey: stockReceiptKeys.detail(id),
    queryFn: () => stockReceiptApi.get(id),
  })

export const receiptBatchDetailQuery = (id: string, batchId: string) =>
  queryOptions({
    queryKey: stockReceiptKeys.batch(id, batchId),
    queryFn: () => stockReceiptApi.getBatch(id, batchId),
  })

export const physicalVariantsQuery = (keyword?: string) =>
  queryOptions({
    queryKey: stockReceiptKeys.variants(keyword),
    queryFn: () => stockReceiptApi.listVariants(keyword),
    staleTime: 60_000,
  })

export const eligibleTransferIssuesQuery = () =>
  queryOptions({
    queryKey: stockReceiptKeys.eligibleTransferIssues(),
    queryFn: () => stockReceiptApi.listEligibleTransferIssues(),
  })

export function useCreateStockReceipt() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateStockReceiptInput) =>
      stockReceiptApi.create(input),
    onSuccess: (created) => {
      qc.setQueryData(stockReceiptKeys.detail(created.id), created)
      void qc.invalidateQueries({ queryKey: stockReceiptKeys.lists() })
      void qc.invalidateQueries({
        queryKey: stockReceiptKeys.eligibleTransferIssues(),
      })
      void qc.invalidateQueries({ queryKey: ['stock-issues'] })
    },
  })
}

export function useUpdateStockReceipt(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: UpdateStockReceiptInput) =>
      stockReceiptApi.update(id, input),
    onSuccess: (updated) => {
      qc.setQueryData(stockReceiptKeys.detail(id), updated)
      void qc.invalidateQueries({ queryKey: stockReceiptKeys.lists() })
    },
  })
}

export function useSubmitStockReceipt(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (version: number) => stockReceiptApi.submit(id, version),
    onSuccess: (updated) => {
      qc.setQueryData(stockReceiptKeys.detail(id), updated)
      void qc.invalidateQueries({ queryKey: stockReceiptKeys.lists() })
    },
  })
}

export function useReviewStockReceipt(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      version: number
      decision: 'APPROVED' | 'REJECTED'
      note: string | null
    }) => stockReceiptApi.review(id, input),
    onSuccess: (updated) => {
      qc.setQueryData(stockReceiptKeys.detail(id), updated)
      void qc.invalidateQueries({ queryKey: stockReceiptKeys.lists() })
    },
  })
}

export function useCancelStockReceipt(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { version: number; reason: string }) =>
      stockReceiptApi.cancel(id, input),
    onSuccess: (updated) => {
      qc.setQueryData(stockReceiptKeys.detail(id), updated)
      void qc.invalidateQueries({ queryKey: stockReceiptKeys.lists() })
    },
  })
}

export function useCloseStockReceipt(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { version: number; reason: string }) =>
      stockReceiptApi.closeRemaining(id, input),
    onSuccess: (updated) => {
      qc.setQueryData(stockReceiptKeys.detail(id), updated)
      void qc.invalidateQueries({ queryKey: stockReceiptKeys.lists() })
    },
  })
}

export function useStopTransferReceipt(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { version: number; reason: string }) =>
      stockReceiptApi.stopTransfer(id, input),
    onSuccess: (updated) => {
      qc.setQueryData(stockReceiptKeys.detail(id), updated)
      void qc.invalidateQueries({ queryKey: stockReceiptKeys.lists() })
    },
  })
}

export function useCreateReceiptBatch(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      note: string | null
      items: {
        receipt_item_id: string
        planned_qty: number
        note: string | null
      }[]
    }) => stockReceiptApi.createBatch(id, input),
    onSuccess: (updated) => {
      qc.setQueryData(stockReceiptKeys.detail(id), updated)
      void qc.invalidateQueries({ queryKey: stockReceiptKeys.lists() })
    },
  })
}

export function useCompleteReceiptBatch(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (args: {
      batchId: string
      version: number
      note: string | null
      items: {
        batch_item_id: string
        actual_qty: number
        note: string | null
      }[]
    }) =>
      stockReceiptApi.completeBatch(id, args.batchId, {
        version: args.version,
        note: args.note,
        items: args.items,
      }),
    onSuccess: (updated, vars) => {
      qc.setQueryData(stockReceiptKeys.detail(id), updated)
      void qc.invalidateQueries({
        queryKey: stockReceiptKeys.batch(id, vars.batchId),
      })
      void qc.invalidateQueries({ queryKey: stockReceiptKeys.lists() })
      void qc.invalidateQueries({ queryKey: ['inventory'] })
      void qc.invalidateQueries({ queryKey: ['stock-movements'] })
    },
  })
}

export function useSaveBatchCounts(receiptId: string, batchId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      version: number
      items: {
        batch_item_id: string
        actual_qty: number | null
        note: string | null
      }[]
    }) => stockReceiptApi.saveBatchCounts(receiptId, batchId, input),
    onSuccess: (updated) => {
      qc.setQueryData(stockReceiptKeys.batch(receiptId, batchId), updated)
      void qc.invalidateQueries({
        queryKey: stockReceiptKeys.detail(receiptId),
      })
    },
  })
}

export function useSubmitDiscrepancy(receiptId: string, batchId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { version: number; reason: string }) =>
      stockReceiptApi.submitDiscrepancy(receiptId, batchId, input),
    onSuccess: (updated) => {
      qc.setQueryData(stockReceiptKeys.batch(receiptId, batchId), updated)
      void qc.invalidateQueries({
        queryKey: stockReceiptKeys.detail(receiptId),
      })
    },
  })
}

export function useReviewDiscrepancy(receiptId: string, batchId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      version: number
      decision: 'APPROVED' | 'REJECTED'
      note: string | null
    }) => stockReceiptApi.reviewDiscrepancy(receiptId, batchId, input),
    onSuccess: (updated) => {
      qc.setQueryData(stockReceiptKeys.batch(receiptId, batchId), updated)
      void qc.invalidateQueries({
        queryKey: stockReceiptKeys.detail(receiptId),
      })
    },
  })
}

export function useCancelReceiptBatch(receiptId: string, batchId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { version: number; reason: string }) =>
      stockReceiptApi.cancelBatch(receiptId, batchId, input),
    onSuccess: (updated) => {
      qc.setQueryData(stockReceiptKeys.batch(receiptId, batchId), updated)
      void qc.invalidateQueries({
        queryKey: stockReceiptKeys.detail(receiptId),
      })
      void qc.invalidateQueries({ queryKey: stockReceiptKeys.lists() })
    },
  })
}
