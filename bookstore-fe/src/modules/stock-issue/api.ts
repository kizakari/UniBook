import { cleanParams, http, type Page } from '../../lib/api/client'
import type {
  CreateStockIssueInput,
  StockIssueBatchDetail,
  StockIssueDetail,
  StockIssueListQuery,
  StockIssueSummary,
  TransferTrackingDetail,
  UpdateStockIssueInput,
} from './types'

export const stockIssueApi = {
  async list(query: StockIssueListQuery): Promise<Page<StockIssueSummary>> {
    const res = await http.get<Page<StockIssueSummary>>('/stock-issues', {
      params: cleanParams(query),
    })
    return res.data
  },

  async get(id: string): Promise<StockIssueDetail> {
    const res = await http.get<{ data: StockIssueDetail }>(
      `/stock-issues/${encodeURIComponent(id)}`,
    )
    return res.data.data
  },

  async getTracking(id: string): Promise<TransferTrackingDetail> {
    const res = await http.get<{ data: TransferTrackingDetail }>(
      `/stock-issues/${encodeURIComponent(id)}/tracking`,
    )
    return res.data.data
  },

  async create(input: CreateStockIssueInput): Promise<StockIssueDetail> {
    const res = await http.post<{ data: StockIssueDetail }>(
      '/stock-issues',
      input,
    )
    return res.data.data
  },

  async update(
    id: string,
    input: UpdateStockIssueInput,
  ): Promise<StockIssueDetail> {
    const res = await http.patch<{ data: StockIssueDetail }>(
      `/stock-issues/${encodeURIComponent(id)}`,
      input,
    )
    return res.data.data
  },

  async submit(id: string, version: number): Promise<StockIssueDetail> {
    const res = await http.post<{ data: StockIssueDetail }>(
      `/stock-issues/${encodeURIComponent(id)}/submit`,
      { version },
    )
    return res.data.data
  },

  async review(
    id: string,
    input: {
      version: number
      decision: 'APPROVED' | 'REJECTED'
      note: string | null
    },
  ): Promise<StockIssueDetail> {
    const res = await http.post<{ data: StockIssueDetail }>(
      `/stock-issues/${encodeURIComponent(id)}/review`,
      input,
    )
    return res.data.data
  },

  async cancel(
    id: string,
    input: { version: number; reason: string },
  ): Promise<StockIssueDetail> {
    const res = await http.post<{ data: StockIssueDetail }>(
      `/stock-issues/${encodeURIComponent(id)}/cancel`,
      input,
    )
    return res.data.data
  },

  async closeRemaining(
    id: string,
    input: { version: number; reason: string },
  ): Promise<StockIssueDetail> {
    const res = await http.post<{ data: StockIssueDetail }>(
      `/stock-issues/${encodeURIComponent(id)}/close`,
      input,
    )
    return res.data.data
  },

  async createBatch(
    id: string,
    input: {
      note: string | null
      items: {
        issue_item_id: string
        planned_qty: number
        note: string | null
      }[]
    },
  ): Promise<StockIssueDetail> {
    const res = await http.post<{ data: StockIssueDetail }>(
      `/stock-issues/${encodeURIComponent(id)}/batches`,
      input,
    )
    return res.data.data
  },

  async completeBatch(
    id: string,
    batchId: string,
    input: {
      version: number
      note: string | null
      items: {
        batch_item_id: string
        actual_qty: number
        note: string | null
      }[]
    },
  ): Promise<StockIssueDetail> {
    const res = await http.post<{ data: StockIssueDetail }>(
      `/stock-issues/${encodeURIComponent(id)}/batches/${encodeURIComponent(batchId)}/complete`,
      input,
    )
    return res.data.data
  },

  async getBatch(id: string, batchId: string): Promise<StockIssueBatchDetail> {
    const res = await http.get<{ data: StockIssueBatchDetail }>(
      `/stock-issues/${encodeURIComponent(id)}/batches/${encodeURIComponent(batchId)}`,
    )
    return res.data.data
  },

  async saveBatchCounts(
    id: string,
    batchId: string,
    input: {
      version: number
      items: {
        batch_item_id: string
        actual_qty: number | null
        note: string | null
      }[]
    },
  ): Promise<StockIssueBatchDetail> {
    const res = await http.post<{ data: StockIssueBatchDetail }>(
      `/stock-issues/${encodeURIComponent(id)}/batches/${encodeURIComponent(batchId)}/counts`,
      input,
    )
    return res.data.data
  },

  async submitDiscrepancy(
    id: string,
    batchId: string,
    input: { version: number; reason: string },
  ): Promise<StockIssueBatchDetail> {
    const res = await http.post<{ data: StockIssueBatchDetail }>(
      `/stock-issues/${encodeURIComponent(id)}/batches/${encodeURIComponent(batchId)}/discrepancy`,
      input,
    )
    return res.data.data
  },

  async reviewDiscrepancy(
    id: string,
    batchId: string,
    input: {
      version: number
      decision: 'APPROVED' | 'REJECTED'
      note: string | null
    },
  ): Promise<StockIssueBatchDetail> {
    const res = await http.post<{ data: StockIssueBatchDetail }>(
      `/stock-issues/${encodeURIComponent(id)}/batches/${encodeURIComponent(batchId)}/discrepancy/review`,
      input,
    )
    return res.data.data
  },

  async cancelBatch(
    id: string,
    batchId: string,
    input: { version: number; reason: string },
  ): Promise<StockIssueBatchDetail> {
    const res = await http.post<{ data: StockIssueBatchDetail }>(
      `/stock-issues/${encodeURIComponent(id)}/batches/${encodeURIComponent(batchId)}/cancel`,
      input,
    )
    return res.data.data
  },
}
