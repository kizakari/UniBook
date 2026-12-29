import { beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { createApp } from '../config/app.js'
import { createAuthService, hashPassword } from '../modules/auth/service.js'
import {
  assertCanCancel,
  assertCanCloseRemaining,
  assertCanReview,
  assertCanSubmit,
  formatBatchCode,
  formatReceiptCode,
} from '../modules/stock-receipt/rules.js'
import type { StockReceiptStore } from '../modules/stock-receipt/store.js'
import type {
  StockReceiptBatchDetail,
  StockReceiptDetail,
} from '../modules/stock-receipt/types.js'
import {
  fakeAdjustmentStore,
  fakeInventoryStore,
  fakeMovementStore,
  fakeStocktakeStore,
  memoryUserStore,
  memoryWarehouseStore,
} from './support/memory.js'

const ORIGIN = 'http://localhost:3000'
const PASSWORD = 'mat-khau-dung-1'
const BASE = '/api/v1/stock-receipts'

function fakeReceiptStore(overrides: Partial<StockReceiptStore> = {}) {
  const calls: { method: string; args: unknown[] }[] = []
  const sampleDetail: StockReceiptDetail = {
    id: '1',
    receipt_code: 'YCN-2026-001',
    receipt_type: 'SUPPLIER',
    warehouse_id: '1',
    warehouse_code: 'WH-LTK01',
    warehouse_name: 'Kho Trung tâm Lý Thường Kiệt',
    supplier_id: '1',
    supplier_code: 'NCC-001',
    supplier_name: 'Đơn vị cung ứng Giáo trình Bách Khoa',
    source_issue_id: null,
    source_issue_code: null,
    source_warehouse_code: null,
    source_warehouse_name: null,
    status: 'DRAFT',
    note: null,
    created_by: '1',
    created_by_name: 'Nhân viên kho',
    submitted_by: null,
    submitted_by_name: null,
    submitted_at: null,
    reviewed_by: null,
    reviewed_by_name: null,
    reviewed_at: null,
    review_decision: null,
    review_note: null,
    cancelled_by: null,
    cancelled_by_name: null,
    cancelled_at: null,
    cancellation_reason: null,
    closed_by: null,
    closed_by_name: null,
    closed_at: null,
    closure_reason: null,
    completed_at: null,
    version: 1,
    created_at: '2026-05-12T03:00:00.000000Z',
    updated_at: '2026-05-12T03:00:00.000000Z',
    summary: {
      total_requested: 100,
      total_approved: 0,
      total_received: 0,
      total_in_progress: 0,
      total_closed: 0,
      total_remaining: 0,
    },
    items: [],
    batches: [],
    movements: [],
  }

  const store: StockReceiptStore = {
    list: async (...args) => {
      calls.push({ method: 'list', args })
      return { rows: [], total: 0 }
    },
    get: async (...args) => {
      calls.push({ method: 'get', args })
      return args[0] === '1' ? sampleDetail : null
    },
    listPhysicalVariants: async (...args) => {
      calls.push({ method: 'listPhysicalVariants', args })
      return []
    },
    listEligibleTransferIssues: async (...args) => {
      calls.push({ method: 'listEligibleTransferIssues', args })
      return []
    },
    create: async (...args) => {
      calls.push({ method: 'create', args })
      return sampleDetail
    },
    update: async (...args) => {
      calls.push({ method: 'update', args })
      return sampleDetail
    },
    submit: async (...args) => {
      calls.push({ method: 'submit', args })
      return { ...sampleDetail, status: 'PENDING_APPROVAL', version: 2 }
    },
    review: async (...args) => {
      calls.push({ method: 'review', args })
      return { ...sampleDetail, status: 'APPROVED', version: 3 }
    },
    cancel: async (...args) => {
      calls.push({ method: 'cancel', args })
      return { ...sampleDetail, status: 'CANCELLED', version: 2 }
    },
    closeRemaining: async (...args) => {
      calls.push({ method: 'closeRemaining', args })
      return { ...sampleDetail, status: 'CLOSED', version: 4 }
    },
    stopTransfer: async (...args) => {
      calls.push({ method: 'stopTransfer', args })
      return { ...sampleDetail, status: 'APPROVED', version: 4 }
    },
    createBatch: async (...args) => {
      calls.push({ method: 'createBatch', args })
      return sampleDetail
    },
    completeBatch: async (...args) => {
      calls.push({ method: 'completeBatch', args })
      return { ...sampleDetail, status: 'PARTIAL', version: 4 }
    },
    getBatch: async (...args) => {
      calls.push({ method: 'getBatch', args })
      if (args[1] !== '1') return null
      return sampleBatch
    },
    saveBatchCounts: async (...args) => {
      calls.push({ method: 'saveBatchCounts', args })
      return { ...sampleBatch, version: 2 }
    },
    submitDiscrepancy: async (...args) => {
      calls.push({ method: 'submitDiscrepancy', args })
      return { ...sampleBatch, status: 'PENDING_REVIEW', version: 3 }
    },
    reviewDiscrepancy: async (...args) => {
      calls.push({ method: 'reviewDiscrepancy', args })
      return { ...sampleBatch, status: 'APPROVED', version: 4 }
    },
    cancelBatch: async (...args) => {
      calls.push({ method: 'cancelBatch', args })
      return { ...sampleBatch, status: 'CANCELLED', version: 2 }
    },
    ...overrides,
  }
  return { store, calls }
}

const sampleBatch: StockReceiptBatchDetail = {
  id: '1',
  batch_code: 'LN-2026-001-01',
  batch_no: 1,
  status: 'DRAFT',
  note: null,
  created_by: '1',
  created_by_name: 'Nhân viên kho',
  received_by: null,
  received_by_name: null,
  received_at: null,
  completed_by: null,
  completed_by_name: null,
  completed_at: null,
  cancelled_by: null,
  cancelled_by_name: null,
  cancelled_at: null,
  cancellation_reason: null,
  version: 1,
  created_at: '2026-05-12T03:00:00.000000Z',
  updated_at: '2026-05-12T03:00:00.000000Z',
  receipt: {
    id: '1',
    receipt_code: 'YCN-2026-001',
    receipt_type: 'SUPPLIER',
    status: 'APPROVED',
    warehouse_id: '1',
    warehouse_code: 'WH-LTK01',
    warehouse_name: 'Kho Trung tâm Lý Thường Kiệt',
    supplier_id: '1',
    supplier_code: 'NCC-001',
    supplier_name: 'Đơn vị cung ứng Giáo trình Bách Khoa',
    created_by_name: 'Nhân viên kho',
  },
  summary: {
    total_planned: 50,
    total_actual: 0,
    counted_lines: 0,
    total_lines: 1,
    discrepancy_lines: 0,
  },
  items: [],
  discrepancy: null,
  movements: [],
}

let app: Express
let cookie: string
let receipts: ReturnType<typeof fakeReceiptStore>

beforeEach(async () => {
  const users = memoryUserStore()
  await users.store.createUser({
    username: 'nvkho',
    display_name: 'Nhân viên kho',
    password_hash: await hashPassword(PASSWORD, 4),
  })
  receipts = fakeReceiptStore()
  app = createApp({
    books: { list: async () => [], get: async () => Promise.reject() },
    auth: createAuthService(users.store),
    warehouses: memoryWarehouseStore().store,
    inventory: fakeInventoryStore().store,
    adjustments: fakeAdjustmentStore().store,
    movements: fakeMovementStore().store,
    stocktakes: fakeStocktakeStore().store,
    stockReceipts: receipts.store,
    ready: async () => {},
    appOrigins: [ORIGIN],
    cookieSecure: false,
  })
  const res = await request(app)
    .post('/api/v1/auth/login')
    .set('Origin', ORIGIN)
    .send({ username: 'nvkho', password: PASSWORD })
  cookie = ([] as string[])
    .concat(res.headers['set-cookie'] ?? [])[0]!
    .split(';')[0]!
})

const get = (url: string) => request(app).get(url).set('Cookie', cookie)
const post = (url: string, body: object) =>
  request(app).post(url).set('Origin', ORIGIN).set('Cookie', cookie).send(body)

describe('stock receipt rules', () => {
  it('formats receipt and batch codes', () => {
    expect(formatReceiptCode(2026, 3)).toBe('YCN-2026-003')
    expect(formatBatchCode('YCN-2026-003', 1)).toBe('LN-2026-003-01')
  })

  it('enforces maker-checker and rejection reason on review', () => {
    expect(() =>
      assertCanReview('PENDING_APPROVAL', '1', '1', '1', 'APPROVED', null),
    ).toThrow('FORBIDDEN')
    expect(() =>
      assertCanReview('PENDING_APPROVAL', '1', '1', '2', 'REJECTED', '  '),
    ).toThrow('VALIDATION_ERROR')
    expect(() =>
      assertCanReview('PENDING_APPROVAL', '1', '1', '2', 'APPROVED', null),
    ).not.toThrow()
  })

  it('enforces submit, cancel, and close-remaining preconditions', () => {
    expect(() => assertCanSubmit('DRAFT', 0)).toThrow('VALIDATION_ERROR')
    expect(() => assertCanCancel('APPROVED', 1)).toThrow('INVALID_STATE')
    expect(() => assertCanCloseRemaining('PARTIAL', 1, 50)).toThrow(
      'INVALID_STATE',
    )
    expect(() => assertCanCloseRemaining('PARTIAL', 0, 50)).not.toThrow()
  })
})

describe('stock receipt API', () => {
  it('requires authentication on all endpoints', async () => {
    expect((await request(app).get(BASE)).status).toBe(401)
    expect((await request(app).get(`${BASE}/1`)).status).toBe(401)
  })

  it('validates date range and query filters on GET /', async () => {
    const ok = await get(`${BASE}?status=PARTIAL&from=2026-05-01&to=2026-05-12`)
    expect(ok.status).toBe(200)
    expect(receipts.calls[0]?.method).toBe('list')

    const bad = await get(`${BASE}?from=2026-05-20&to=2026-05-10`)
    expect(bad.status).toBe(422)
  })

  it('validates create payload and creates a draft receipt', async () => {
    const missingSupplier = await post(BASE, {
      receipt_type: 'SUPPLIER',
      warehouse_id: '1',
      items: [{ variant_id: '1', requested_qty: 10 }],
    })
    expect(missingSupplier.status).toBe(422)

    const duplicateSku = await post(BASE, {
      receipt_type: 'SUPPLIER',
      warehouse_id: '1',
      supplier_id: '1',
      items: [
        { variant_id: '1', requested_qty: 10 },
        { variant_id: '1', requested_qty: 5 },
      ],
    })
    expect(duplicateSku.status).toBe(422)

    const ok = await post(BASE, {
      receipt_type: 'SUPPLIER',
      warehouse_id: '1',
      supplier_id: '1',
      note: 'Nhập đợt 1',
      items: [{ variant_id: '1', requested_qty: 50, unit_cost: 85000 }],
    })
    expect(ok.status).toBe(201)
    expect(ok.body.data.receipt_code).toBe('YCN-2026-001')
  })

  it('handles submit, review, cancel, close, and batch endpoints', async () => {
    expect((await post(`${BASE}/1/submit`, { version: 1 })).status).toBe(200)
    expect(
      (
        await post(`${BASE}/1/review`, {
          version: 2,
          decision: 'APPROVED',
          note: 'OK',
        })
      ).status,
    ).toBe(200)
    expect(
      (
        await post(`${BASE}/1/batches`, {
          items: [{ receipt_item_id: '1', planned_qty: 50 }],
        })
      ).status,
    ).toBe(201)
    expect(
      (
        await post(`${BASE}/1/batches/1/complete`, {
          version: 1,
          items: [{ batch_item_id: '1', actual_qty: 50 }],
        })
      ).status,
    ).toBe(200)
    expect(
      (await post(`${BASE}/1/close`, { version: 3, reason: 'NCC hết hàng' }))
        .status,
    ).toBe(200)
    expect(
      (
        await post(`${BASE}/1/stop-transfer`, {
          version: 3,
          reason: 'Chỉ cần nhận phần đang vận chuyển',
        })
      ).status,
    ).toBe(200)
    expect((await get(`${BASE}/999`)).status).toBe(404)
    expect((await get(`${BASE}/1/batches/1`)).status).toBe(200)
    expect((await get(`${BASE}/1/batches/999`)).status).toBe(404)
    expect(
      (
        await post(`${BASE}/1/batches/1/counts`, {
          version: 1,
          items: [{ batch_item_id: '1', actual_qty: 28 }],
        })
      ).status,
    ).toBe(200)
    expect(
      (
        await post(`${BASE}/1/batches/1/discrepancy`, {
          version: 2,
          reason: 'Thiếu 2 cuốn do rách bìa',
        })
      ).status,
    ).toBe(200)
    expect(
      (
        await post(`${BASE}/1/batches/1/discrepancy/review`, {
          version: 3,
          decision: 'APPROVED',
          note: 'Đồng ý nhập 28 cuốn',
        })
      ).status,
    ).toBe(200)
    expect(
      (
        await post(`${BASE}/1/batches/1/cancel`, {
          version: 1,
          reason: 'NCC dời lịch giao',
        })
      ).status,
    ).toBe(200)
  })

  it('hỗ trợ danh sách phiếu xuất chuyển kho đủ điều kiện và tạo phiếu nhập nội bộ', async () => {
    const eligible = await get(`${BASE}/eligible-transfer-issues`)
    expect(eligible.status).toBe(200)
    expect(eligible.body.data).toEqual([])

    const missingSource = await post(BASE, {
      receipt_type: 'INTERNAL_TRANSFER',
      warehouse_id: '3',
      items: [{ variant_id: '1', requested_qty: 20 }],
    })
    expect(missingSource.status).toBe(422)

    const withSupplier = await post(BASE, {
      receipt_type: 'INTERNAL_TRANSFER',
      warehouse_id: '3',
      supplier_id: '1',
      source_issue_id: '6',
      items: [{ variant_id: '1', requested_qty: 20 }],
    })
    expect(withSupplier.status).toBe(422)

    const valid = await post(BASE, {
      receipt_type: 'INTERNAL_TRANSFER',
      warehouse_id: '3',
      source_issue_id: '6',
      items: [{ variant_id: '1', requested_qty: 20 }],
    })
    expect(valid.status).toBe(201)

    const pullSameWarehouse = await post(BASE, {
      receipt_type: 'INTERNAL_TRANSFER',
      warehouse_id: '3',
      source_warehouse_id: '3',
      items: [{ variant_id: '1', requested_qty: 10 }],
    })
    expect(pullSameWarehouse.status).toBe(422)

    const pullValid = await post(BASE, {
      receipt_type: 'INTERNAL_TRANSFER',
      warehouse_id: '3',
      source_warehouse_id: '2',
      items: [{ variant_id: '1', requested_qty: 10 }],
    })
    expect(pullValid.status).toBe(201)
  })

  it('chặn từ chối, hủy và đóng phần còn lại khi đang có hàng vận chuyển (in_transit > 0)', () => {
    expect(() =>
      assertCanReview('PENDING_APPROVAL', '1', '1', '2', 'REJECTED', 'Không nhập nữa', 20),
    ).toThrow('INVALID_STATE')

    expect(() =>
      assertCanReview('PENDING_APPROVAL', '1', '1', '2', 'APPROVED', null, 20),
    ).not.toThrow()

    expect(() => assertCanCancel('APPROVED', 0, 15)).toThrow('INVALID_STATE')

    expect(() => assertCanCloseRemaining('PARTIAL', 0, 30, 10)).toThrow(
      'INVALID_STATE',
    )
  })
})
