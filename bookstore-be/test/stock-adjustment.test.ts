import { beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { createApp } from '../config/app.js'
import { createAuthService, hashPassword } from '../modules/auth/service.js'
import {
  assertAction,
  assertNonNegative,
  assertNotSelfReview,
  canDo,
  codeYear,
  formatCode,
} from '../modules/stock-adjustment/rules.js'
import type { AdjustmentStore } from '../modules/stock-adjustment/store.js'
import type { AdjustmentDetail } from '../modules/stock-adjustment/types.js'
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

const detail = {
  id: '5',
  adjustment_code: 'DC-2026-005',
  status: 'DRAFT',
  version: 1,
  items: [],
  movements: [],
} as unknown as AdjustmentDetail

let app: Express
let adj: ReturnType<typeof fakeAdjustmentStore>
let mov: ReturnType<typeof fakeMovementStore>
let cookie: string

async function setup(overrides: Partial<AdjustmentStore> = {}) {
  const users = memoryUserStore()
  await users.store.createUser({
    username: 'nvkho',
    display_name: 'Nhân viên kho',
    password_hash: await hashPassword(PASSWORD, 4),
  })
  adj = fakeAdjustmentStore(overrides)
  mov = fakeMovementStore()
  app = createApp({
    books: { list: async () => [], get: async () => Promise.reject() },
    auth: createAuthService(users.store),
    warehouses: memoryWarehouseStore().store,
    inventory: fakeInventoryStore().store,
    adjustments: adj.store,
    movements: mov.store,
    stocktakes: fakeStocktakeStore().store,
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
}

beforeEach(() => setup())

const get = (url: string) => request(app).get(url).set('Cookie', cookie)
const post = (url: string, body: object) =>
  request(app).post(url).set('Cookie', cookie).set('Origin', ORIGIN).send(body)
const patch = (url: string, body: object) =>
  request(app).patch(url).set('Cookie', cookie).set('Origin', ORIGIN).send(body)

const validCreate = {
  warehouse_id: '2',
  reason_code: 'COUNTING_CORRECTION',
  reason: 'Điều chỉnh sai lệch số liệu',
  items: [
    { variant_id: '1', delta: 5, note: 'Kiểm đếm lại kệ A1' },
    { variant_id: '4', delta: -2 },
  ],
}

describe('quy tắc điều chỉnh tồn kho', () => {
  it('cho phép thao tác theo trạng thái', () => {
    expect(canDo('edit', 'DRAFT')).toBe(true)
    expect(canDo('edit', 'PENDING_APPROVAL')).toBe(false)
    expect(canDo('submit', 'DRAFT')).toBe(true)
    expect(canDo('review', 'PENDING_APPROVAL')).toBe(true)
    expect(canDo('review', 'DRAFT')).toBe(false)
    expect(canDo('cancel', 'DRAFT')).toBe(true)
    expect(canDo('cancel', 'REJECTED')).toBe(true)
    expect(canDo('cancel', 'APPROVED')).toBe(false)
    expect(canDo('cancel', 'PENDING_APPROVAL')).toBe(false)
    expect(() => assertAction('submit', 'APPROVED')).toThrow(
      'Không thể gửi duyệt: đề xuất đang ở trạng thái Đã duyệt.',
    )
  })

  it('không cho người lập hoặc người gửi tự duyệt', () => {
    const doc = { created_by: '1', submitted_by: '2' }
    expect(() => assertNotSelfReview(doc, '1')).toThrow(/không được trùng/)
    expect(() => assertNotSelfReview(doc, '2')).toThrow(/không được trùng/)
    expect(() => assertNotSelfReview(doc, '3')).not.toThrow()
  })

  it('không cho tồn sau điều chỉnh âm', () => {
    expect(() =>
      assertNonNegative([
        { index: 0, sku: 'A', delta: -5, quantity: 5 },
        { index: 1, sku: 'B', delta: 3, quantity: 0 },
      ]),
    ).not.toThrow()
    try {
      assertNonNegative([
        { index: 0, sku: 'A', delta: 1, quantity: 0 },
        { index: 1, sku: 'B', delta: -3, quantity: 2 },
      ])
      expect.unreachable()
    } catch (error) {
      expect(error).toMatchObject({
        status: 422,
        details: [{ field: 'items.1.delta', rule: 'non_negative' }],
      })
    }
  })

  it('cấp mã DC-YYYY-NNN theo năm Việt Nam', () => {
    expect(formatCode('2026', 5)).toBe('DC-2026-005')
    expect(formatCode('2026', 1234)).toBe('DC-2026-1234')
    // 31/12 17:30 UTC đã là 01/01 năm sau ở Việt Nam.
    expect(codeYear(new Date('2026-12-31T17:30:00Z'))).toBe('2027')
  })
})

describe('API điều chỉnh tồn kho', () => {
  it('yêu cầu đăng nhập', async () => {
    expect((await request(app).get('/api/v1/stock-adjustments')).status).toBe(
      401,
    )
  })

  it('lọc danh sách theo kho và trạng thái (API-039)', async () => {
    const res = await get(
      '/api/v1/stock-adjustments?warehouse_id=2&status=PENDING_APPROVAL&limit=50',
    )
    expect(res.status).toBe(200)
    expect(res.body.meta).toEqual({ page: 1, limit: 50, total: 0 })
    expect(adj.calls[0]?.args[0]).toEqual({
      warehouse_id: '2',
      status: 'PENDING_APPROVAL',
      page: 1,
      limit: 50,
    })
    expect((await get('/api/v1/stock-adjustments?status=OPEN')).status).toBe(
      422,
    )
  })

  it('trả 404 khi id sai hoặc không tồn tại (API-041)', async () => {
    expect((await get('/api/v1/stock-adjustments/abc')).status).toBe(404)
    const res = await get('/api/v1/stock-adjustments/99')
    expect(res.status).toBe(404)
    expect(res.body.error.message).toBe('Không tìm thấy đề xuất điều chỉnh.')
  })

  it('tạo đề xuất với người lập là người đang đăng nhập (API-040)', async () => {
    await setup({ create: async () => detail })
    const res = await post('/api/v1/stock-adjustments', validCreate)
    expect(res.status).toBe(201)
    expect(res.headers.location).toBe('/api/v1/stock-adjustments/5')
    const [input, actor] = adj.calls[0]!.args
    expect(input).toEqual({
      ...validCreate,
      stocktake_id: null,
      items: [
        { variant_id: '1', delta: 5, note: 'Kiểm đếm lại kệ A1' },
        { variant_id: '4', delta: -2, note: null },
      ],
    })
    expect(actor).toBe('1')
  })

  it.each([
    [{ ...validCreate, reason: '  ' }, 'reason'],
    [{ ...validCreate, reason_code: 'OTHER' }, 'reason_code'],
    [{ ...validCreate, items: [] }, 'items'],
    [
      { ...validCreate, items: [{ variant_id: '1', delta: 0 }] },
      'items.0.delta',
    ],
    [
      { ...validCreate, items: [{ variant_id: '1', delta: 1.5 }] },
      'items.0.delta',
    ],
    [
      {
        ...validCreate,
        items: [
          { variant_id: '1', delta: 1 },
          { variant_id: '1', delta: 2 },
        ],
      },
      'items.1.variant_id',
    ],
    [{ ...validCreate, snapshot_qty: 10 }, 'snapshot_qty'],
  ])('từ chối dữ liệu sai (%#)', async (body, field) => {
    const res = await post('/api/v1/stock-adjustments', body)
    expect(res.status).toBe(422)
    expect(
      res.body.error.details.map((d: { field: string }) => d.field),
    ).toContain(field)
    expect(adj.calls).toHaveLength(0)
  })

  it('bắt buộc version khi sửa, gửi duyệt, duyệt và hủy', async () => {
    for (const [send, url] of [
      [patch, '/api/v1/stock-adjustments/5'],
      [post, '/api/v1/stock-adjustments/5/submit'],
      [post, '/api/v1/stock-adjustments/5/review'],
      [post, '/api/v1/stock-adjustments/5/cancel'],
    ] as const) {
      const res = await send(url, {})
      expect(res.status, url).toBe(422)
      expect(
        res.body.error.details.map((d: { field: string }) => d.field),
      ).toContain('version')
    }
  })

  it('bắt buộc lý do khi từ chối và khi hủy (API-043, API-049)', async () => {
    const reject = await post('/api/v1/stock-adjustments/5/review', {
      version: 2,
      decision: 'REJECTED',
    })
    expect(reject.status).toBe(422)
    expect(reject.body.error.message).toBe('Vui lòng nhập lý do từ chối.')
    const cancel = await post('/api/v1/stock-adjustments/5/cancel', {
      version: 1,
      reason: '',
    })
    expect(cancel.status).toBe(422)
    expect(cancel.body.error.message).toBe('Vui lòng nhập lý do hủy đề xuất.')
  })

  it('chuyển quyết định duyệt cho store kèm người duyệt', async () => {
    await setup({ review: async () => detail })
    const res = await post('/api/v1/stock-adjustments/5/review', {
      version: 2,
      decision: 'APPROVED',
    })
    expect(res.status).toBe(200)
    expect(adj.calls[0]?.args).toEqual([
      '5',
      { version: 2, decision: 'APPROVED', review_note: null },
      '1',
    ])
  })
})

describe('API lịch sử biến động kho (API-044, API-045)', () => {
  it('nhận đủ bộ lọc', async () => {
    const res = await get(
      '/api/v1/stock-movements?warehouse_id=1&sku=CTDL&movement_type=ADJUSTMENT&from=2026-05-01&to=2026-05-31',
    )
    expect(res.status).toBe(200)
    expect(mov.queries[0]).toEqual({
      warehouse_id: '1',
      sku: 'CTDL',
      movement_type: 'ADJUSTMENT',
      from: '2026-05-01',
      to: '2026-05-31',
      page: 1,
      limit: 20,
    })
  })

  it.each([
    'movement_type=TRANSFER',
    'from=2026-13-01',
    'from=2026-02-30',
    'from=01/05/2026',
    'from=2026-05-10&to=2026-05-01',
    'keyword=x',
  ])('từ chối bộ lọc sai: %s', async (qs) => {
    expect((await get(`/api/v1/stock-movements?${qs}`)).status).toBe(422)
  })

  it('trả 404 khi không có biến động', async () => {
    expect((await get('/api/v1/stock-movements/7')).status).toBe(404)
    expect((await get('/api/v1/stock-movements/x')).status).toBe(404)
  })
})
