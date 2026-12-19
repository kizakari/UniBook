import { beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { createApp } from '../config/app.js'
import { createAuthService, hashPassword } from '../modules/auth/service.js'
import {
  assertAction,
  assertAllCounted,
  assertNotSelfReview,
  canDo,
  formatStocktakeCode,
} from '../modules/stocktake/rules.js'
import type { StocktakeStore } from '../modules/stocktake/store.js'
import type { StocktakeDetail } from '../modules/stocktake/types.js'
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
  id: '7',
  stocktake_code: 'KK-2026-007',
  status: 'DRAFT',
  version: 1,
  items: [],
  adjustments: [],
} as unknown as StocktakeDetail

let app: Express
let st: ReturnType<typeof fakeStocktakeStore>
let cookie: string

async function setup(overrides: Partial<StocktakeStore> = {}) {
  const users = memoryUserStore()
  await users.store.createUser({
    username: 'nvkho',
    display_name: 'Nhân viên kho',
    password_hash: await hashPassword(PASSWORD, 4),
  })
  st = fakeStocktakeStore(overrides)
  app = createApp({
    books: { list: async () => [], get: async () => Promise.reject() },
    auth: createAuthService(users.store),
    warehouses: memoryWarehouseStore().store,
    inventory: fakeInventoryStore().store,
    adjustments: fakeAdjustmentStore().store,
    movements: fakeMovementStore().store,
    stocktakes: st.store,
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

describe('quy tắc kiểm kê', () => {
  it('cho phép thao tác theo trạng thái', () => {
    expect(canDo('count', 'DRAFT')).toBe(true)
    expect(canDo('count', 'PENDING_APPROVAL')).toBe(false)
    expect(canDo('review', 'PENDING_APPROVAL')).toBe(true)
    expect(canDo('cancel', 'REJECTED')).toBe(true)
    expect(canDo('cancel', 'APPROVED')).toBe(false)
    expect(() => assertAction('count', 'APPROVED')).toThrow(
      'Không thể ghi nhận kiểm đếm: phiếu kiểm kê đang ở trạng thái Đã duyệt.',
    )
  })

  it('không cho người lập hoặc người gửi tự duyệt', () => {
    const doc = { created_by: '1', submitted_by: '2' }
    expect(() => assertNotSelfReview(doc, '1')).toThrow(/không được trùng/)
    expect(() => assertNotSelfReview(doc, '2')).toThrow(/không được trùng/)
    expect(() => assertNotSelfReview(doc, '3')).not.toThrow()
  })

  it('chỉ gửi duyệt khi mọi SKU đã đếm (0 vẫn là đã đếm)', () => {
    expect(() =>
      assertAllCounted([
        { sku: 'A', counted_qty: 0 },
        { sku: 'B', counted_qty: 4 },
      ]),
    ).not.toThrow()
    expect(() => assertAllCounted([])).toThrow(/ít nhất một SKU/)
    expect(() =>
      assertAllCounted([
        { sku: 'A', counted_qty: 1 },
        { sku: 'B', counted_qty: null },
      ]),
    ).toThrow('Còn 1 SKU chưa kiểm đếm: B.')
  })

  it('cấp mã KK-YYYY-NNN', () => {
    expect(formatStocktakeCode('2026', 7)).toBe('KK-2026-007')
  })
})

describe('API kiểm kê', () => {
  it('bắt buộc đăng nhập', async () => {
    expect((await request(app).get('/api/v1/stocktakes')).status).toBe(401)
  })

  it('lọc danh sách theo kho và trạng thái', async () => {
    const res = await get(
      '/api/v1/stocktakes?warehouse_id=2&status=PENDING_APPROVAL&limit=50',
    )
    expect(res.status).toBe(200)
    expect(res.body.meta).toEqual({ page: 1, limit: 50, total: 0 })
    expect(st.calls[0]?.args[0]).toEqual({
      warehouse_id: '2',
      status: 'PENDING_APPROVAL',
      page: 1,
      limit: 50,
    })
    expect((await get('/api/v1/stocktakes?status=OPEN')).status).toBe(422)
  })

  it('chi tiết: 404 và lọc chỉ dòng chênh lệch', async () => {
    expect((await get('/api/v1/stocktakes/abc')).status).toBe(404)
    expect((await get('/api/v1/stocktakes/9')).status).toBe(404)
    await setup({ get: async () => detail })
    const res = await get('/api/v1/stocktakes/7?discrepancies_only=true')
    expect(res.status).toBe(200)
    expect(st.calls[0]?.args).toEqual(['7', { discrepanciesOnly: true }])
    expect(
      (await get('/api/v1/stocktakes/7?discrepancies_only=yes')).status,
    ).toBe(422)
  })

  it('tạo phiếu theo SKU và toàn kho', async () => {
    await setup({ create: async () => detail })
    const res = await post('/api/v1/stocktakes', {
      warehouse_id: '2',
      scope: 'PARTIAL',
      variant_ids: ['1', '4'],
      note: 'Kiểm kê định kỳ',
    })
    expect(res.status).toBe(201)
    expect(res.headers.location).toBe('/api/v1/stocktakes/7')
    expect(st.calls[0]?.args).toEqual([
      {
        warehouse_id: '2',
        scope: 'PARTIAL',
        variant_ids: ['1', '4'],
        note: 'Kiểm kê định kỳ',
      },
      '1',
    ])
    expect(
      (await post('/api/v1/stocktakes', { warehouse_id: '2', scope: 'FULL' }))
        .status,
    ).toBe(201)
    expect(st.calls[1]?.args[0]).toEqual({
      warehouse_id: '2',
      scope: 'FULL',
      variant_ids: null,
      note: null,
    })
  })

  it.each([
    [{ warehouse_id: '2', scope: 'PARTIAL' }, 'variant_ids'],
    [{ warehouse_id: '2', scope: 'PARTIAL', variant_ids: [] }, 'variant_ids'],
    [{ warehouse_id: '2', scope: 'FULL', variant_ids: ['1'] }, 'variant_ids'],
    [
      { warehouse_id: '2', scope: 'PARTIAL', variant_ids: ['1', '1'] },
      'variant_ids.1',
    ],
    [{ warehouse_id: '2', scope: 'ALL' }, 'scope'],
    [{ warehouse_id: '2', scope: 'FULL', extra: 1 }, ''],
  ])('tạo phiếu không hợp lệ → 422 (%j)', async (body, field) => {
    const res = await post('/api/v1/stocktakes', body)
    expect(res.status).toBe(422)
    if (field)
      expect(
        res.body.error.details.map((d: { field: string }) => d.field),
      ).toContain(field)
  })

  it('ghi nhận kiểm đếm: số nguyên ≥ 0, null là xóa số đếm', async () => {
    await setup({ counts: async () => detail })
    const ok = await patch('/api/v1/stocktakes/7/counts', {
      version: 3,
      items: [
        { variant_id: '1', counted_qty: 0 },
        { variant_id: '4', counted_qty: null, note: '' },
      ],
    })
    expect(ok.status).toBe(200)
    expect(st.calls[0]?.args).toEqual([
      '7',
      {
        version: 3,
        items: [
          { variant_id: '1', counted_qty: 0 },
          { variant_id: '4', counted_qty: null, note: null },
        ],
      },
      '1',
    ])
    for (const items of [
      [{ variant_id: '1', counted_qty: -1 }],
      [{ variant_id: '1', counted_qty: 1.5 }],
      [{ variant_id: '1' }],
      [],
    ])
      expect(
        (await patch('/api/v1/stocktakes/7/counts', { version: 3, items }))
          .status,
      ).toBe(422)
    expect(
      (
        await patch('/api/v1/stocktakes/7/counts', {
          items: [{ variant_id: '1', counted_qty: 1 }],
        })
      ).status,
    ).toBe(422)
  })

  it('sửa phiếu: không gửi ghi chú thì giữ nguyên', async () => {
    await setup({ update: async () => detail })
    await patch('/api/v1/stocktakes/7', { version: 2, variant_ids: ['3'] })
    expect(st.calls[0]?.args[1]).toEqual({ version: 2, variant_ids: ['3'] })
  })

  it('từ chối cần lý do, hủy cần lý do', async () => {
    await setup({ review: async () => detail, cancel: async () => detail })
    const reject = await post('/api/v1/stocktakes/7/review', {
      version: 2,
      decision: 'REJECTED',
    })
    expect(reject.status).toBe(422)
    expect(reject.body.error.details[0].message).toBe(
      'Vui lòng nhập lý do từ chối.',
    )
    expect(
      (
        await post('/api/v1/stocktakes/7/review', {
          version: 2,
          decision: 'APPROVED',
        })
      ).status,
    ).toBe(200)
    expect(st.calls[0]?.args).toEqual([
      '7',
      { version: 2, decision: 'APPROVED', review_note: null },
      '1',
    ])
    expect(
      (await post('/api/v1/stocktakes/7/cancel', { version: 2, reason: ' ' }))
        .status,
    ).toBe(422)
  })
})
