import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { stockIssueApi } from './api'
import type {
  CreateStockIssueInput,
  StockIssueListQuery,
  UpdateStockIssueInput,
} from './types'

export const stockIssueKeys = {
  all: ['stock-issues'] as const,
  lists: () => [...stockIssueKeys.all, 'list'] as const,
  list: (query: StockIssueListQuery) =>
    [...stockIssueKeys.lists(), query] as const,
  detail: (id: string) => [...stockIssueKeys.all, 'detail', id] as const,
  tracking: (id: string) => [...stockIssueKeys.all, 'tracking', id] as const,
  batch: (id: string, batchId: string) =>
    [...stockIssueKeys.all, 'batch', id, batchId] as const,
}

export const stockIssueListQuery = (query: StockIssueListQuery) =>
  queryOptions({
    queryKey: stockIssueKeys.list(query),
    queryFn: () => stockIssueApi.list(query),
    placeholderData: keepPreviousData,
  })

export const stockIssueDetailQuery = (id: string) =>
  queryOptions({
    queryKey: stockIssueKeys.detail(id),
    queryFn: () => stockIssueApi.get(id),
  })

export const transferTrackingQuery = (id: string) =>
  queryOptions({
    queryKey: stockIssueKeys.tracking(id),
    queryFn: () => stockIssueApi.getTracking(id),
  })

export const issueBatchDetailQuery = (id: string, batchId: string) =>
  queryOptions({
    queryKey: stockIssueKeys.batch(id, batchId),
    queryFn: () => stockIssueApi.getBatch(id, batchId),
  })

export function useCreateStockIssue() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateStockIssueInput) => stockIssueApi.create(input),
    onSuccess: (created) => {
      qc.setQueryData(stockIssueKeys.detail(created.id), created)
      void qc.invalidateQueries({ queryKey: stockIssueKeys.lists() })
      void qc.invalidateQueries({ queryKey: ['stock-receipts'] })
    },
  })
}

export function useUpdateStockIssue(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: UpdateStockIssueInput) =>
      stockIssueApi.update(id, input),
    onSuccess: (updated) => {
      qc.setQueryData(stockIssueKeys.detail(id), updated)
      void qc.invalidateQueries({ queryKey: stockIssueKeys.lists() })
      void qc.invalidateQueries({ queryKey: ['stock-receipts'] })
    },
  })
}

export function useSubmitStockIssue(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (version: number) => stockIssueApi.submit(id, version),
    onSuccess: (updated) => {
      qc.setQueryData(stockIssueKeys.detail(id), updated)
      void qc.invalidateQueries({ queryKey: stockIssueKeys.lists() })
      void qc.invalidateQueries({ queryKey: ['stock-receipts'] })
    },
  })
}

export function useReviewStockIssue(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      version: number
      decision: 'APPROVED' | 'REJECTED'
      note: string | null
    }) => stockIssueApi.review(id, input),
    onSuccess: (updated) => {
      qc.setQueryData(stockIssueKeys.detail(id), updated)
      void qc.invalidateQueries({ queryKey: stockIssueKeys.lists() })
      void qc.invalidateQueries({ queryKey: ['stock-receipts'] })
    },
  })
}

export function useCancelStockIssue(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { version: number; reason: string }) =>
      stockIssueApi.cancel(id, input),
    onSuccess: (updated) => {
      qc.setQueryData(stockIssueKeys.detail(id), updated)
      void qc.invalidateQueries({ queryKey: stockIssueKeys.lists() })
      void qc.invalidateQueries({ queryKey: ['stock-receipts'] })
    },
  })
}

export function useCloseStockIssue(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { version: number; reason: string }) =>
      stockIssueApi.closeRemaining(id, input),
    onSuccess: (updated) => {
      qc.setQueryData(stockIssueKeys.detail(id), updated)
      void qc.invalidateQueries({ queryKey: stockIssueKeys.lists() })
      void qc.invalidateQueries({ queryKey: ['stock-receipts'] })
    },
  })
}

export function useCreateIssueBatch(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      note: string | null
      items: {
        issue_item_id: string
        planned_qty: number
        note: string | null
      }[]
    }) => stockIssueApi.createBatch(id, input),
    onSuccess: (updated) => {
      qc.setQueryData(stockIssueKeys.detail(id), updated)
      void qc.invalidateQueries({ queryKey: stockIssueKeys.lists() })
      void qc.invalidateQueries({ queryKey: ['stock-receipts'] })
    },
  })
}

export function useCompleteIssueBatch(id: string) {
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
      stockIssueApi.completeBatch(id, args.batchId, {
        version: args.version,
        note: args.note,
        items: args.items,
      }),
    onSuccess: (updated, vars) => {
      qc.setQueryData(stockIssueKeys.detail(id), updated)
      void qc.invalidateQueries({
        queryKey: stockIssueKeys.batch(id, vars.batchId),
      })
      void qc.invalidateQueries({ queryKey: stockIssueKeys.lists() })
      void qc.invalidateQueries({ queryKey: ['inventory'] })
      void qc.invalidateQueries({ queryKey: ['stock-movements'] })
    },
  })
}

export function useSaveIssueBatchCounts(issueId: string, batchId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      version: number
      items: {
        batch_item_id: string
        actual_qty: number | null
        note: string | null
      }[]
    }) => stockIssueApi.saveBatchCounts(issueId, batchId, input),
    onSuccess: (updated) => {
      qc.setQueryData(stockIssueKeys.batch(issueId, batchId), updated)
      void qc.invalidateQueries({ queryKey: stockIssueKeys.detail(issueId) })
    },
  })
}

export function useSubmitIssueDiscrepancy(issueId: string, batchId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { version: number; reason: string }) =>
      stockIssueApi.submitDiscrepancy(issueId, batchId, input),
    onSuccess: (updated) => {
      qc.setQueryData(stockIssueKeys.batch(issueId, batchId), updated)
      void qc.invalidateQueries({ queryKey: stockIssueKeys.detail(issueId) })
    },
  })
}

export function useReviewIssueDiscrepancy(issueId: string, batchId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      version: number
      decision: 'APPROVED' | 'REJECTED'
      note: string | null
    }) => stockIssueApi.reviewDiscrepancy(issueId, batchId, input),
    onSuccess: (updated) => {
      qc.setQueryData(stockIssueKeys.batch(issueId, batchId), updated)
      void qc.invalidateQueries({ queryKey: stockIssueKeys.detail(issueId) })
    },
  })
}

export function useCancelIssueBatch(issueId: string, batchId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { version: number; reason: string }) =>
      stockIssueApi.cancelBatch(issueId, batchId, input),
    onSuccess: (updated) => {
      qc.setQueryData(stockIssueKeys.batch(issueId, batchId), updated)
      void qc.invalidateQueries({ queryKey: stockIssueKeys.detail(issueId) })
      void qc.invalidateQueries({ queryKey: stockIssueKeys.lists() })
    },
  })
}
