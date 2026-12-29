import { cleanParams, http, type Page } from '../../lib/api/client'
import type {
  CreateStockReceiptInput,
  EligibleTransferIssue,
  PhysicalVariantOption,
  StockReceiptBatchDetail,
  StockReceiptDetail,
  StockReceiptListQuery,
  StockReceiptSummary,
  UpdateStockReceiptInput,
} from './types'

export const stockReceiptApi = {
  async list(query: StockReceiptListQuery): Promise<Page<StockReceiptSummary>> {
    const res = await http.get<Page<StockReceiptSummary>>('/stock-receipts', {
      params: cleanParams(query),
    })
    return res.data
  },

  async listVariants(keyword?: string): Promise<PhysicalVariantOption[]> {
    const res = await http.get<{ data: PhysicalVariantOption[] }>(
      '/stock-receipts/variants',
      { params: cleanParams({ keyword }) },
    )
    return res.data.data
  },

  async listEligibleTransferIssues(): Promise<EligibleTransferIssue[]> {
    const res = await http.get<{ data: EligibleTransferIssue[] }>(
      '/stock-receipts/eligible-transfer-issues',
    )
    return res.data.data
  },

  async get(id: string): Promise<StockReceiptDetail> {
    const res = await http.get<{ data: StockReceiptDetail }>(
      `/stock-receipts/${encodeURIComponent(id)}`,
    )
    return res.data.data
  },

  async create(input: CreateStockReceiptInput): Promise<StockReceiptDetail> {
    const res = await http.post<{ data: StockReceiptDetail }>(
      '/stock-receipts',
      input,
    )
    return res.data.data
  },

  async update(
    id: string,
    input: UpdateStockReceiptInput,
  ): Promise<StockReceiptDetail> {
    const res = await http.patch<{ data: StockReceiptDetail }>(
      `/stock-receipts/${encodeURIComponent(id)}`,
      input,
    )
    return res.data.data
  },

  async submit(id: string, version: number): Promise<StockReceiptDetail> {
    const res = await http.post<{ data: StockReceiptDetail }>(
      `/stock-receipts/${encodeURIComponent(id)}/submit`,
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
  ): Promise<StockReceiptDetail> {
    const res = await http.post<{ data: StockReceiptDetail }>(
      `/stock-receipts/${encodeURIComponent(id)}/review`,
      input,
    )
    return res.data.data
  },

  async cancel(
    id: string,
    input: { version: number; reason: string },
  ): Promise<StockReceiptDetail> {
    const res = await http.post<{ data: StockReceiptDetail }>(
      `/stock-receipts/${encodeURIComponent(id)}/cancel`,
      input,
    )
    return res.data.data
  },

  async closeRemaining(
    id: string,
    input: { version: number; reason: string },
  ): Promise<StockReceiptDetail> {
    const res = await http.post<{ data: StockReceiptDetail }>(
      `/stock-receipts/${encodeURIComponent(id)}/close`,
      input,
    )
    return res.data.data
  },

  async stopTransfer(
    id: string,
    input: { version: number; reason: string },
  ): Promise<StockReceiptDetail> {
    const res = await http.post<{ data: StockReceiptDetail }>(
      `/stock-receipts/${encodeURIComponent(id)}/stop-transfer`,
      input,
    )
    return res.data.data
  },

  async createBatch(
    id: string,
    input: {
      note: string | null
      items: {
        receipt_item_id: string
        planned_qty: number
        note: string | null
      }[]
    },
  ): Promise<StockReceiptDetail> {
    const res = await http.post<{ data: StockReceiptDetail }>(
      `/stock-receipts/${encodeURIComponent(id)}/batches`,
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
  ): Promise<StockReceiptDetail> {
    const res = await http.post<{ data: StockReceiptDetail }>(
      `/stock-receipts/${encodeURIComponent(id)}/batches/${encodeURIComponent(batchId)}/complete`,
      input,
    )
    return res.data.data
  },

  async getBatch(
    id: string,
    batchId: string,
  ): Promise<StockReceiptBatchDetail> {
    const res = await http.get<{ data: StockReceiptBatchDetail }>(
      `/stock-receipts/${encodeURIComponent(id)}/batches/${encodeURIComponent(batchId)}`,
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
  ): Promise<StockReceiptBatchDetail> {
    const res = await http.post<{ data: StockReceiptBatchDetail }>(
      `/stock-receipts/${encodeURIComponent(id)}/batches/${encodeURIComponent(batchId)}/counts`,
      input,
    )
    return res.data.data
  },

  async submitDiscrepancy(
    id: string,
    batchId: string,
    input: { version: number; reason: string },
  ): Promise<StockReceiptBatchDetail> {
    const res = await http.post<{ data: StockReceiptBatchDetail }>(
      `/stock-receipts/${encodeURIComponent(id)}/batches/${encodeURIComponent(batchId)}/discrepancy`,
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
  ): Promise<StockReceiptBatchDetail> {
    const res = await http.post<{ data: StockReceiptBatchDetail }>(
      `/stock-receipts/${encodeURIComponent(id)}/batches/${encodeURIComponent(batchId)}/discrepancy/review`,
      input,
    )
    return res.data.data
  },

  async cancelBatch(
    id: string,
    batchId: string,
    input: { version: number; reason: string },
  ): Promise<StockReceiptBatchDetail> {
    const res = await http.post<{ data: StockReceiptBatchDetail }>(
      `/stock-receipts/${encodeURIComponent(id)}/batches/${encodeURIComponent(batchId)}/cancel`,
      input,
    )
    return res.data.data
  },
}
