import { beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { createApp } from '../config/app.js'
import { createAuthService, hashPassword } from '../modules/auth/service.js'
import type { InventoryView } from '../modules/inventory/types.js'
import {
  fakeInventoryStore,
  fakeAdjustmentStore,
  fakeMovementStore,
  fakeStocktakeStore,
  memoryUserStore,
  memoryWarehouseStore,
} from './support/memory.js'

const ORIGIN = 'http://localhost:3000'
const PASSWORD = 'mat-khau-dung-1'

const row: InventoryView = {
  id: '7',
  warehouse_id: '1',
  variant_id: '3',
  product_id: '2',
  quantity_on_hand: 42,
  quantity_reserved: 0,
  reorder_point: 50,
  available_qty: 42,
  low_stock: true,
  stock_version: '4',
  created_at: '2026-01-01T00:00:00.000000Z',
  updated_at: '2026-05-11T10:15:00.123456Z',
  sku: 'UB-CSDL-PB',
  title: 'Hệ quản trị cơ sở dữ liệu',
  format: 'PAPERBACK',
  warehouse_code: 'WH-LTK01',
  warehouse_name: 'Kho Trung tâm Lý Thường Kiệt',
}

let app: Express
let inv: ReturnType<typeof fakeInventoryStore>
let cookie: string

beforeEach(async () => {
  const users = memoryUserStore()
  await users.store.createUser({
    username: 'nvkho',
    display_name: 'Nhân viên kho',
    password_hash: await hashPassword(PASSWORD, 4),
  })
  inv = fakeInventoryStore([row])
  app = createApp({
    books: { list: async () => [], get: async () => Promise.reject() },
    auth: createAuthService(users.store),
    warehouses: memoryWarehouseStore().store,
    inventory: inv.store,
    adjustments: fakeAdjustmentStore().store,
    movements: fakeMovementStore().store,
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
})

const get = (url: string) => request(app).get(url).set('Cookie', cookie)

describe('GET /api/v1/inventory (API-031)', () => {
  it('requires a session', async () => {
    expect((await request(app).get('/api/v1/inventory')).status).toBe(401)
  })

  it('returns a page with defaults', async () => {
    const res = await get('/api/v1/inventory')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      data: [row],
      meta: { page: 1, limit: 20, total: 1 },
    })
    expect(inv.queries[0]).toEqual({ page: 1, limit: 20 })
  })

  it('parses filters', async () => {
    await get(
      '/api/v1/inventory?warehouse_id=1&variant_id=3&keyword=%20csdl%20&format=PAPERBACK&low_stock=true&page=2&limit=50',
    )
    expect(inv.queries[0]).toEqual({
      warehouse_id: '1',
      variant_id: '3',
      keyword: 'csdl',
      format: 'PAPERBACK',
      low_stock: true,
      page: 2,
      limit: 50,
    })
    await get('/api/v1/inventory?low_stock=false&keyword=')
    expect(inv.queries[1]).toEqual({ low_stock: false, page: 1, limit: 20 })
  })

  it('rejects invalid filters', async () => {
    for (const q of [
      'low_stock=yes',
      'warehouse_id=abc',
      'limit=101',
      'sort=title',
    ]) {
      const res = await get(`/api/v1/inventory?${q}`)
      expect(res.status, q).toBe(422)
      expect(res.body.error.code).toBe('VALIDATION_ERROR')
    }
    expect(inv.queries).toHaveLength(0)
  })
})

describe('GET /api/v1/warehouses/:warehouseId/inventory/:variantId (API-032)', () => {
  it('returns the inventory view', async () => {
    const res = await get('/api/v1/warehouses/1/inventory/3')
    expect(res.status).toBe(200)
    expect(res.body.data).toEqual(row)
  })

  it('returns 404 for unknown or malformed ids', async () => {
    for (const path of ['1/inventory/99', 'abc/inventory/3', '1/inventory/0']) {
      const res = await get(`/api/v1/warehouses/${path}`)
      expect(res.status, path).toBe(404)
      expect(res.body.error.code).toBe('NOT_FOUND')
    }
  })

  it('requires a session', async () => {
    expect(
      (await request(app).get('/api/v1/warehouses/1/inventory/3')).status,
    ).toBe(401)
  })
})
