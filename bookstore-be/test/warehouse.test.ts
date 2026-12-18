import { beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { createApp } from '../config/app.js'
import { createAuthService, hashPassword } from '../modules/auth/service.js'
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
const BASE = '/api/v1/warehouses'

let app: Express
let wh: ReturnType<typeof memoryWarehouseStore>
let cookie: string

beforeEach(async () => {
  const users = memoryUserStore()
  await users.store.createUser({
    username: 'qlkho',
    display_name: 'Quản lý kho',
    password_hash: await hashPassword(PASSWORD, 4),
  })
  wh = memoryWarehouseStore()
  app = createApp({
    books: { list: async () => [], get: async () => Promise.reject() },
    auth: createAuthService(users.store),
    warehouses: wh.store,
    inventory: fakeInventoryStore().store,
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
    .send({ username: 'qlkho', password: PASSWORD })
  cookie = ([] as string[])
    .concat(res.headers['set-cookie'] ?? [])[0]!
    .split(';')[0]!
})

const get = (url: string) => request(app).get(url).set('Cookie', cookie)
const post = (url: string, body: object) =>
  request(app).post(url).set('Origin', ORIGIN).set('Cookie', cookie).send(body)
const patch = (url: string, body: object, ifMatch?: string) => {
  const req = request(app)
    .patch(url)
    .set('Origin', ORIGIN)
    .set('Cookie', cookie)
  return (ifMatch ? req.set('If-Match', ifMatch) : req).send(body)
}
const changeStatus = (id: string, body: object, ifMatch: string) =>
  request(app)
    .post(`${BASE}/${id}/status`)
    .set('Origin', ORIGIN)
    .set('Cookie', cookie)
    .set('If-Match', ifMatch)
    .send(body)

const sample = {
  code: 'wh-da02',
  name: 'Kho Cơ sở Dĩ An',
  address: 'Khu vực Dĩ An, TP.HCM',
}

async function createSample(overrides: object = {}) {
  const res = await post(BASE, { ...sample, ...overrides })
  expect(res.status).toBe(201)
  return res.body.data
}

describe('authentication', () => {
  it('requires a session for every warehouse endpoint', async () => {
    expect((await request(app).get(BASE)).status).toBe(401)
    expect((await request(app).get(`${BASE}/1`)).status).toBe(401)
    const res = await request(app).post(BASE).set('Origin', ORIGIN).send(sample)
    expect(res.status).toBe(401)
    expect(wh.rows.size).toBe(0)
  })
})

describe('POST /warehouses (API-028)', () => {
  it('creates an ACTIVE warehouse with defaults, Location and audit', async () => {
    const res = await post(BASE, { ...sample, phone: '  ', email: '' })
    expect(res.status).toBe(201)
    expect(res.headers.location).toBe(`${BASE}/1`)
    expect(res.body.data).toMatchObject({
      id: '1',
      code: 'WH-DA02',
      name: 'Kho Cơ sở Dĩ An',
      warehouse_type: 'GENERAL',
      phone: null,
      email: null,
      description: null,
      status: 'ACTIVE',
    })
    expect(res.body.data.updated_at).toMatch(/\.\d{6}Z$/)
    expect(res.headers.etag).toBe(`"${res.body.data.updated_at}"`)
    expect(wh.audits).toEqual([
      expect.objectContaining({ actorId: '1', id: '1', action: 'CREATE' }),
    ])
  })

  it('rejects a duplicate code regardless of case', async () => {
    await createSample()
    const res = await post(BASE, { ...sample, code: 'WH-DA02' })
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('DUPLICATE')
    expect(res.body.error.details).toEqual([
      { field: 'code', rule: 'unique', message: 'Mã kho đã tồn tại.' },
    ])
  })

  it('returns field errors for invalid input', async () => {
    const res = await post(BASE, {
      code: 'WH 01',
      name: ' ',
      address: 'TP.HCM',
      email: 'khong-phai-email',
      phone: 'abc',
      warehouse_type: 'KHO_LA',
    })
    expect(res.status).toBe(422)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
    const fields = res.body.error.details.map((d: { field: string }) => d.field)
    expect(fields.sort()).toEqual(
      ['code', 'email', 'name', 'phone', 'warehouse_type'].sort(),
    )
    expect(wh.rows.size).toBe(0)
  })

  it('rejects system fields sent by the client', async () => {
    const res = await post(BASE, { ...sample, status: 'INACTIVE', id: '9' })
    expect(res.status).toBe(422)
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'status', rule: 'unknown_field' }),
        expect.objectContaining({ field: 'id', rule: 'unknown_field' }),
      ]),
    )
  })
})

describe('GET /warehouses (API-026)', () => {
  beforeEach(async () => {
    await createSample()
    await createSample({ code: 'WH-BK03', name: 'Kho Phát hành Bách Khoa' })
    await createSample({ code: 'WH-TB05', name: 'Kho Hàng trả về Tân Bình' })
  })

  it('lists newest first with page meta', async () => {
    const res = await get(BASE)
    expect(res.status).toBe(200)
    expect(res.body.data.map((w: { code: string }) => w.code)).toEqual([
      'WH-TB05',
      'WH-BK03',
      'WH-DA02',
    ])
    expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 3 })
  })

  it('filters by keyword and status, and paginates', async () => {
    const byKeyword = await get(`${BASE}?keyword=bách khoa`)
    expect(byKeyword.body.data.map((w: { code: string }) => w.code)).toEqual([
      'WH-BK03',
    ])
    expect((await get(`${BASE}?keyword=wh-da`)).body.meta.total).toBe(1)
    expect((await get(`${BASE}?status=INACTIVE`)).body.meta.total).toBe(0)
    const page2 = await get(`${BASE}?page=2&limit=2`)
    expect(page2.body.data).toHaveLength(1)
    expect(page2.body.meta).toEqual({ page: 2, limit: 2, total: 3 })
  })

  it('rejects bad paging and unknown query parameters', async () => {
    expect((await get(`${BASE}?limit=101`)).status).toBe(422)
    expect((await get(`${BASE}?page=0`)).status).toBe(422)
    expect((await get(`${BASE}?sort=name`)).status).toBe(422)
  })
})

describe('GET /warehouses/:id (API-027)', () => {
  it('returns the warehouse with an ETag', async () => {
    const created = await createSample()
    const res = await get(`${BASE}/${created.id}`)
    expect(res.status).toBe(200)
    expect(res.body.data).toEqual(created)
    expect(res.headers.etag).toBe(`"${created.updated_at}"`)
  })

  it('returns 404 for unknown or malformed ids', async () => {
    for (const id of ['999', 'abc', '0', '1;drop']) {
      const res = await get(`${BASE}/${id}`)
      expect(res.status).toBe(404)
      expect(res.body.error.code).toBe('NOT_FOUND')
    }
  })
})

describe('PATCH /warehouses/:id (API-029)', () => {
  it('requires If-Match', async () => {
    const w = await createSample()
    const res = await patch(`${BASE}/${w.id}`, { name: 'Tên mới' })
    expect(res.status).toBe(428)
    expect(res.body.error.code).toBe('PRECONDITION_REQUIRED')
  })

  it('updates given fields, keeps others and bumps updated_at', async () => {
    const w = await createSample({ description: 'Mô tả cũ' })
    const res = await patch(
      `${BASE}/${w.id}`,
      { name: '  Kho Dĩ An  ', description: null },
      `"${w.updated_at}"`,
    )
    expect(res.status).toBe(200)
    expect(res.body.data).toMatchObject({
      code: 'WH-DA02',
      name: 'Kho Dĩ An',
      address: sample.address,
      description: null,
    })
    expect(res.body.data.updated_at).not.toBe(w.updated_at)
    expect(wh.audits.at(-1)).toMatchObject({
      action: 'UPDATE',
      oldValues: { name: 'Kho Cơ sở Dĩ An', description: 'Mô tả cũ' },
      newValues: { name: 'Kho Dĩ An', description: null },
    })
  })

  it('rejects a stale token without writing', async () => {
    const w = await createSample()
    await patch(`${BASE}/${w.id}`, { name: 'Lần 1' }, w.updated_at)
    const res = await patch(`${BASE}/${w.id}`, { name: 'Lần 2' }, w.updated_at)
    expect(res.status).toBe(412)
    expect(res.body.error.code).toBe('PRECONDITION_FAILED')
    expect(wh.rows.get(w.id)!.name).toBe('Lần 1')
  })

  it('treats a malformed token as stale', async () => {
    const w = await createSample()
    const res = await patch(`${BASE}/${w.id}`, { name: 'X' }, 'khong-hop-le')
    expect(res.status).toBe(412)
  })

  it('keeps the code immutable and rejects empty patches', async () => {
    const w = await createSample()
    const code = await patch(`${BASE}/${w.id}`, { code: 'WH-X' }, w.updated_at)
    expect(code.status).toBe(422)
    expect(code.body.error.details[0].field).toBe('code')
    const empty = await patch(`${BASE}/${w.id}`, {}, w.updated_at)
    expect(empty.status).toBe(422)
  })

  it('returns 404 for a missing warehouse', async () => {
    const res = await patch(
      `${BASE}/42`,
      { name: 'X' },
      '2026-01-01T00:00:00.000000Z',
    )
    expect(res.status).toBe(404)
  })
})

describe('POST /warehouses/:id/status (API-030)', () => {
  it('deactivates and reactivates with a reason in the audit log', async () => {
    const w = await createSample()
    const off = await changeStatus(
      w.id,
      { status: 'INACTIVE', reason: 'Tạm đóng để sửa chữa' },
      w.updated_at,
    )
    expect(off.status).toBe(200)
    expect(off.body.data.status).toBe('INACTIVE')
    expect(wh.audits.at(-1)).toMatchObject({
      action: 'STATUS_CHANGE',
      oldValues: { status: 'ACTIVE' },
      newValues: { status: 'INACTIVE', reason: 'Tạm đóng để sửa chữa' },
    })
    const on = await changeStatus(
      w.id,
      { status: 'ACTIVE', reason: 'Mở lại' },
      off.body.data.updated_at,
    )
    expect(on.body.data.status).toBe('ACTIVE')
  })

  it('requires a reason', async () => {
    const w = await createSample()
    const res = await changeStatus(
      w.id,
      { status: 'INACTIVE', reason: '   ' },
      w.updated_at,
    )
    expect(res.status).toBe(422)
    expect(res.body.error.details[0]).toMatchObject({
      field: 'reason',
      message: 'Vui lòng nhập lý do.',
    })
  })

  it('rejects a no-op change', async () => {
    const w = await createSample()
    const res = await changeStatus(
      w.id,
      { status: 'ACTIVE', reason: 'x' },
      w.updated_at,
    )
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('INVALID_STATE')
  })

  it('refuses to deactivate a warehouse with stock or open documents', async () => {
    const w = await createSample()
    wh.blockers.set(w.id, ['STOCK', 'RECEIPT'])
    const res = await changeStatus(
      w.id,
      { status: 'INACTIVE', reason: 'Đóng kho' },
      w.updated_at,
    )
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('INVALID_STATE')
    expect(res.body.error.message).toBe(
      'Không thể ngừng hoạt động: kho còn hàng tồn, có phiếu nhập kho chưa hoàn tất.',
    )
    expect(res.body.error.details.map((d: { rule: string }) => d.rule)).toEqual(
      ['STOCK', 'RECEIPT'],
    )
    expect(wh.rows.get(w.id)!.status).toBe('ACTIVE')
  })
})
