import { beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { createApp } from '../config/app.js'
import { createAuthService, hashPassword } from '../modules/auth/service.js'
import {
  fakeAdjustmentStore,
  fakeInventoryStore,
  fakeMovementStore,
  fakeStocktakeStore,
  memorySupplierStore,
  memoryUserStore,
  memoryWarehouseStore,
} from './support/memory.js'

const ORIGIN = 'http://localhost:3000'
const PASSWORD = 'mat-khau-dung-1'
const BASE = '/api/v1/suppliers'

let app: Express
let sup: ReturnType<typeof memorySupplierStore>
let cookie: string

beforeEach(async () => {
  const users = memoryUserStore()
  await users.store.createUser({
    username: 'qlkho',
    display_name: 'Quản lý kho',
    password_hash: await hashPassword(PASSWORD, 4),
  })
  sup = memorySupplierStore()
  app = createApp({
    books: { list: async () => [], get: async () => Promise.reject() },
    auth: createAuthService(users.store),
    warehouses: memoryWarehouseStore().store,
    suppliers: sup.store,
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
  code: 'ncc-001',
  name: 'Công ty Sách và Giáo dục Phương Nam',
  tax_code: '0301234001',
  contact_name: 'Nguyễn Hoàng Minh',
  phone: '0901 000 001',
  email: 'minh.nh@phuongnam.vn',
  address: 'Quận 1, TP.HCM',
}

async function createSample(overrides: object = {}) {
  const res = await post(BASE, { ...sample, ...overrides })
  expect(res.status).toBe(201)
  return res.body.data
}

describe('authentication', () => {
  it('requires a session for every supplier endpoint', async () => {
    expect((await request(app).get(BASE)).status).toBe(401)
    expect((await request(app).get(`${BASE}/1`)).status).toBe(401)
    const res = await request(app).post(BASE).set('Origin', ORIGIN).send(sample)
    expect(res.status).toBe(401)
    expect(sup.rows.size).toBe(0)
  })
})

describe('POST /suppliers', () => {
  it('creates an ACTIVE supplier with normalized code, ETag and audit', async () => {
    const res = await post(BASE, {
      code: 'ncc-001',
      name: '  Công ty Sách Phương Nam  ',
      phone: '  ',
      email: '',
    })
    expect(res.status).toBe(201)
    expect(res.headers.location).toBe(`${BASE}/1`)
    expect(res.body.data).toMatchObject({
      id: '1',
      code: 'NCC-001',
      name: 'Công ty Sách Phương Nam',
      tax_code: null,
      contact_name: null,
      phone: null,
      email: null,
      address: null,
      description: null,
      status: 'ACTIVE',
    })
    expect(res.body.data.updated_at).toMatch(/\.\d{6}Z$/)
    expect(res.headers.etag).toBe(`"${res.body.data.updated_at}"`)
    expect(sup.audits).toEqual([
      expect.objectContaining({ actorId: '1', id: '1', action: 'CREATE' }),
    ])
  })

  it('auto-generates sequential NCC-NNN codes when code is omitted', async () => {
    const first = await post(BASE, { name: 'NXB Trẻ' })
    expect(first.status).toBe(201)
    expect(first.body.data.code).toBe('NCC-001')

    const second = await post(BASE, { name: 'NXB Kim Đồng' })
    expect(second.status).toBe(201)
    expect(second.body.data.code).toBe('NCC-002')
  })

  it('rejects a duplicate code regardless of case', async () => {
    await createSample()
    const res = await post(BASE, { ...sample, code: 'NCC-001' })
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('DUPLICATE')
    expect(res.body.error.details).toEqual([
      {
        field: 'code',
        rule: 'unique',
        message: 'Mã nhà cung cấp đã tồn tại.',
      },
    ])
  })

  it('returns 422 for invalid fields', async () => {
    const res = await post(BASE, {
      code: 'NCC 01',
      name: ' ',
      email: 'khong-hop-le',
      phone: 'abc',
      tax_code: '030 123',
    })
    expect(res.status).toBe(422)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
    const fields = res.body.error.details.map((d: { field: string }) => d.field)
    expect(fields.sort()).toEqual(
      ['code', 'email', 'name', 'phone', 'tax_code'].sort(),
    )
  })
})

describe('GET /suppliers & GET /suppliers/:supplierId', () => {
  it('filters by keyword (name, phone, email, code) and status with pagination', async () => {
    const s1 = await createSample()
    const s2 = await createSample({
      code: 'NCC-002',
      name: 'Nhà xuất bản Đại học Quốc gia',
      phone: '0902 000 002',
      email: 'sales@vnuhcm.edu.vn',
    })
    await changeStatus(
      s2.id,
      { status: 'INACTIVE', reason: 'Tạm ngừng hợp tác' },
      `"${s2.updated_at}"`,
    )

    const all = await get(BASE)
    expect(all.status).toBe(200)
    expect(all.body.meta).toEqual({
      page: 1,
      limit: 20,
      total: 2,
    })

    const byPhone = await get(`${BASE}?keyword=0901`)
    expect(byPhone.body.data).toHaveLength(1)
    expect(byPhone.body.data[0].id).toBe(s1.id)

    const byEmail = await get(`${BASE}?keyword=vnuhcm`)
    expect(byEmail.body.data).toHaveLength(1)
    expect(byEmail.body.data[0].id).toBe(s2.id)

    const inactive = await get(`${BASE}?status=INACTIVE`)
    expect(inactive.body.data).toHaveLength(1)
    expect(inactive.body.data[0].id).toBe(s2.id)
  })

  it('returns 200 with ETag for existing supplier and 404 for unknown id', async () => {
    const s = await createSample()
    const ok = await get(`${BASE}/${s.id}`)
    expect(ok.status).toBe(200)
    expect(ok.headers.etag).toBe(`"${s.updated_at}"`)
    expect(ok.body.data.code).toBe('NCC-001')

    const missing = await get(`${BASE}/999`)
    expect(missing.status).toBe(404)
  })
})

describe('PATCH /suppliers/:supplierId', () => {
  it('requires If-Match and updates supplier with audit log', async () => {
    const s = await createSample()
    expect((await patch(`${BASE}/${s.id}`, { name: 'Tên mới' })).status).toBe(
      428,
    )
    expect(
      (await patch(`${BASE}/${s.id}`, { name: 'Tên mới' }, '"2020-01-01"'))
        .status,
    ).toBe(412)

    const ok = await patch(
      `${BASE}/${s.id}`,
      { name: 'Phương Nam Education', phone: '028 3822 1111' },
      `"${s.updated_at}"`,
    )
    expect(ok.status).toBe(200)
    expect(ok.body.data.name).toBe('Phương Nam Education')
    expect(ok.body.data.phone).toBe('028 3822 1111')
    expect(ok.body.data.updated_at).not.toBe(s.updated_at)
    expect(sup.audits.at(-1)).toMatchObject({
      action: 'UPDATE',
      oldValues: { name: sample.name, phone: sample.phone },
      newValues: { name: 'Phương Nam Education', phone: '028 3822 1111' },
    })
  })
})

describe('POST /suppliers/:supplierId/status', () => {
  it('blocks deactivation when open stock receipts exist and succeeds otherwise', async () => {
    const s = await createSample()
    sup.blockers.set(s.id, ['RECEIPT'])
    const blocked = await changeStatus(
      s.id,
      { status: 'INACTIVE', reason: 'Ngừng hợp tác' },
      `"${s.updated_at}"`,
    )
    expect(blocked.status).toBe(409)
    expect(blocked.body.error.code).toBe('INVALID_STATE')

    sup.blockers.delete(s.id)
    const ok = await changeStatus(
      s.id,
      { status: 'INACTIVE', reason: 'Ngừng hợp tác' },
      `"${s.updated_at}"`,
    )
    expect(ok.status).toBe(200)
    expect(ok.body.data.status).toBe('INACTIVE')

    const same = await changeStatus(
      s.id,
      { status: 'INACTIVE', reason: 'Lặp lại' },
      `"${ok.body.data.updated_at}"`,
    )
    expect(same.status).toBe(409)
  })
})
