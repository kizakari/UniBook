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
  formatIssueBatchCode,
  formatIssueCode,
} from '../modules/stock-issue/rules.js'
import type { StockIssueStore } from '../modules/stock-issue/store.js'
import type {
  StockIssueBatchDetail,
  StockIssueDetail,
} from '../modules/stock-issue/types.js'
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
const BASE = '/api/v1/stock-issues'

const sampleDetail: StockIssueDetail = {
  id: '1',
  issue_code: 'YCX-2026-001',
  issue_type: 'INTERNAL_ALLOCATION',
  warehouse_id: '1',
  warehouse_code: 'WH-LTK01',
  warehouse_name: 'Kho Trung tâm Lý Thường Kiệt',
  destination_warehouse_id: null,
  destination_warehouse_code: null,
  destination_warehouse_name: null,
  recipient: 'Khoa Khoa học Ứng dụng',
  purpose: 'Cấp phát giáo trình',
  disposal_reason: null,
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
  linked_receipt: null,
  version: 1,
  created_at: '2026-05-12T03:00:00.000000Z',
  updated_at: '2026-05-12T03:00:00.000000Z',
  summary: {
    total_requested: 40,
    total_approved: 0,
    total_issued: 0,
    total_in_progress: 0,
    total_closed: 0,
    total_remaining: 0,
  },
  items: [],
  batches: [],
  movements: [],
}

function fakeIssueStore() {
  const calls: { method: string; args: unknown[] }[] = []
  const store: StockIssueStore = {
    list: async (...args) => {
      calls.push({ method: 'list', args })
      return { rows: [], total: 0 }
    },
    get: async (...args) => {
      calls.push({ method: 'get', args })
      return args[0] === '1' ? sampleDetail : null
    },
    getTracking: async (...args) => {
      calls.push({ method: 'getTracking', args })
      return null
    },
    create: async (...args) => {
      calls.push({ method: 'create', args })
      return sampleDetail
    },
    update: async (...args) => {
      calls.push({ method: 'update', args })
      return { ...sampleDetail, version: 2 }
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
      return args[1] === '1' ? sampleBatch : null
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
  }
  return { store, calls }
}

const sampleBatch: StockIssueBatchDetail = {
  id: '1',
  batch_code: 'LX-2026-001-01',
  batch_no: 1,
  status: 'DRAFT',
  note: null,
  created_by: '1',
  created_by_name: 'Nhân viên kho',
  issued_by: null,
  issued_by_name: null,
  issued_at: null,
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
  issue: {
    id: '1',
    issue_code: 'YCX-2026-001',
    issue_type: 'INTERNAL_ALLOCATION',
    status: 'APPROVED',
    warehouse_id: '1',
    warehouse_code: 'WH-LTK01',
    warehouse_name: 'Kho Trung tâm Lý Thường Kiệt',
    destination_warehouse_id: null,
    destination_warehouse_code: null,
    destination_warehouse_name: null,
    recipient: 'Khoa Khoa học Ứng dụng',
    purpose: 'Cấp phát giáo trình',
    disposal_reason: null,
    created_by_name: 'Nhân viên kho',
  },
  summary: {
    total_planned: 20,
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
let issues: ReturnType<typeof fakeIssueStore>

beforeEach(async () => {
  const users = memoryUserStore()
  await users.store.createUser({
    username: 'nvkho',
    display_name: 'Nhân viên kho',
    password_hash: await hashPassword(PASSWORD, 4),
  })
  issues = fakeIssueStore()
  app = createApp({
    books: { list: async () => [], get: async () => Promise.reject() },
    auth: createAuthService(users.store),
    warehouses: memoryWarehouseStore().store,
    inventory: fakeInventoryStore().store,
    adjustments: fakeAdjustmentStore().store,
    movements: fakeMovementStore().store,
    stocktakes: fakeStocktakeStore().store,
    stockIssues: issues.store,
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

describe('stock issue rules', () => {
  it('formats issue and batch codes', () => {
    expect(formatIssueCode(2026, 4)).toBe('YCX-2026-004')
    expect(formatIssueBatchCode('YCX-2026-004', 2)).toBe('LX-2026-004-02')
  })

  it('enforces maker-checker and preconditions', () => {
    expect(() =>
      assertCanReview('PENDING_APPROVAL', '1', '1', '1', 'APPROVED', null),
    ).toThrow('FORBIDDEN')
    expect(() =>
      assertCanReview('PENDING_APPROVAL', '1', '1', '2', 'REJECTED', ''),
    ).toThrow('VALIDATION_ERROR')
    expect(() => assertCanSubmit('DRAFT', 0)).toThrow('VALIDATION_ERROR')
    expect(() => assertCanCancel('APPROVED', 1)).toThrow('INVALID_STATE')
    expect(() => assertCanCloseRemaining('PARTIAL', 1, 10)).toThrow(
      'INVALID_STATE',
    )
  })
})

describe('stock issue API', () => {
  it('requires auth and validates filters & type-specific payloads', async () => {
    expect((await request(app).get(BASE)).status).toBe(401)
    expect((await get(`${BASE}?status=COMPLETED`)).status).toBe(200)
    expect((await get(`${BASE}?from=2026-05-20&to=2026-05-10`)).status).toBe(
      422,
    )

    // Transfer to same warehouse -> 422
    const sameWh = await post(BASE, {
      issue_type: 'INTERNAL_TRANSFER',
      warehouse_id: '1',
      destination_warehouse_id: '1',
      items: [{ variant_id: '1', requested_qty: 10 }],
    })
    expect(sameWh.status).toBe(422)

    // Disposal without reason -> 422
    const noReason = await post(BASE, {
      issue_type: 'DAMAGED_GOODS_DISPOSAL',
      warehouse_id: '1',
      items: [{ variant_id: '1', requested_qty: 5 }],
    })
    expect(noReason.status).toBe(422)

    // Valid internal allocation -> 201
    const ok = await post(BASE, {
      issue_type: 'INTERNAL_ALLOCATION',
      warehouse_id: '1',
      recipient: 'Khoa KHUD',
      purpose: 'Cấp phát giáo trình',
      items: [{ variant_id: '1', requested_qty: 20 }],
    })
    expect(ok.status).toBe(201)
  })

  it('handles workflow and batch endpoints', async () => {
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
          items: [{ issue_item_id: '1', planned_qty: 20 }],
        })
      ).status,
    ).toBe(201)
    expect(
      (
        await post(`${BASE}/1/batches/1/complete`, {
          version: 1,
          items: [{ batch_item_id: '1', actual_qty: 20 }],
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
          items: [{ batch_item_id: '1', actual_qty: 18 }],
        })
      ).status,
    ).toBe(200)
    expect(
      (
        await post(`${BASE}/1/batches/1/discrepancy`, {
          version: 2,
          reason: 'Thiếu 2 cuốn khi soạn hàng',
        })
      ).status,
    ).toBe(200)
    expect(
      (
        await post(`${BASE}/1/batches/1/discrepancy/review`, {
          version: 3,
          decision: 'APPROVED',
          note: 'Đồng ý xuất 18 cuốn',
        })
      ).status,
    ).toBe(200)
    expect(
      (
        await post(`${BASE}/1/batches/1/cancel`, {
          version: 1,
          reason: 'Đổi lịch cấp phát',
        })
      ).status,
    ).toBe(200)
  })
})
