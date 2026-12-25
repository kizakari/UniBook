import { beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { createApp } from '../config/app.js'
import { createAuthService, hashPassword } from '../modules/auth/service.js'
import type { RoleAssignment } from '../modules/auth/rbac.js'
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

async function loginAs(app: Express, username: string): Promise<string[]> {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .set('Origin', ORIGIN)
    .send({ username, password: PASSWORD })
  expect(res.status).toBe(200)
  const raw = res.headers['set-cookie']
  return Array.isArray(raw) ? raw : raw ? [raw] : []
}

describe('Ma trận phân quyền (Bảng 8 — Unified Scoped RBAC)', () => {
  let app: Express
  let adminCookie: string[]
  let globalManagerCookie: string[]
  let managerWh1Cookie: string[]
  let staffWh1Cookie: string[]
  let productMgrCookie: string[]
  let wh1Id: string
  let wh2Id: string

  beforeEach(async () => {
    const users = memoryUserStore()
    const auth = createAuthService(users.store)
    const warehouses = memoryWarehouseStore()
    const suppliers = memorySupplierStore()
    const inventory = fakeInventoryStore()
    const movements = fakeMovementStore()
    const stocktakes = fakeStocktakeStore()
    const adjustments = fakeAdjustmentStore()

    const seedUser = async (
      username: string,
      displayName: string,
      list: RoleAssignment[],
    ) => {
      const u = await users.store.createUser({
        username,
        display_name: displayName,
        password_hash: await hashPassword(PASSWORD),
      })
      users.assignments.set(u.id, list)
      return u
    }

    const admin = await seedUser('admin_ro', 'Quản trị hệ thống', [
      {
        role: 'SYSTEM_ADMIN',
        scope_type: 'GLOBAL',
        scope_id: null,
        scope_code: null,
        scope_name: null,
        is_default: true,
      },
    ])

    const w1 = await warehouses.store.create(
      {
        code: 'WH-LTK01',
        name: 'Kho Lý Thường Kiệt',
        address: 'Q10',
        warehouse_type: 'CENTRAL',
        phone: null,
        email: null,
        description: null,
      },
      admin.id,
    )
    const w2 = await warehouses.store.create(
      {
        code: 'WH-DA02',
        name: 'Kho Dĩ An',
        address: 'Dĩ An',
        warehouse_type: 'BRANCH',
        phone: null,
        email: null,
        description: null,
      },
      admin.id,
    )
    wh1Id = w1.id
    wh2Id = w2.id

    await seedUser('qlkho_tong', 'Quản lý kho tổng', [
      {
        role: 'INVENTORY_MANAGER',
        scope_type: 'GLOBAL',
        scope_id: null,
        scope_code: null,
        scope_name: null,
        is_default: true,
      },
    ])
    await seedUser('qlkho_1', 'Quản lý kho 1', [
      {
        role: 'INVENTORY_MANAGER',
        scope_type: 'WAREHOUSE',
        scope_id: wh1Id,
        scope_code: w1.code,
        scope_name: w1.name,
        is_default: true,
      },
    ])
    await seedUser('nvkho_1', 'Nhân viên kho 1', [
      {
        role: 'WAREHOUSE_STAFF',
        scope_type: 'WAREHOUSE',
        scope_id: wh1Id,
        scope_code: w1.code,
        scope_name: w1.name,
        is_default: true,
      },
    ])
    await seedUser('ql_sp', 'Quản lý sản phẩm', [
      {
        role: 'PRODUCT_MANAGER',
        scope_type: 'GLOBAL',
        scope_id: null,
        scope_code: null,
        scope_name: null,
        is_default: true,
      },
    ])

    app = createApp({
      books: { list: async () => [], get: async () => ({}) as never },
      auth,
      warehouses: warehouses.store,
      suppliers: suppliers.store,
      inventory: inventory.store,
      adjustments: adjustments.store,
      movements: movements.store,
      stocktakes: stocktakes.store,
      ready: async () => {},
      appOrigins: [ORIGIN],
      cookieSecure: false,
    })

    adminCookie = await loginAs(app, 'admin_ro')
    globalManagerCookie = await loginAs(app, 'qlkho_tong')
    managerWh1Cookie = await loginAs(app, 'qlkho_1')
    staffWh1Cookie = await loginAs(app, 'nvkho_1')
    productMgrCookie = await loginAs(app, 'ql_sp')
  })

  it('Admin chỉ có quyền xem, bị chặn 403 khi thêm/sửa kho, nhà cung cấp, kiểm kê và điều chỉnh', async () => {
    expect(
      (await request(app).get('/api/v1/warehouses').set('Cookie', adminCookie))
        .status,
    ).toBe(200)
    expect(
      (await request(app).get('/api/v1/inventory').set('Cookie', adminCookie))
        .status,
    ).toBe(200)
    expect(
      (
        await request(app)
          .get('/api/v1/stock-movements')
          .set('Cookie', adminCookie)
      ).status,
    ).toBe(200)
    expect(
      (await request(app).get('/api/v1/suppliers').set('Cookie', adminCookie))
        .status,
    ).toBe(200)

    expect(
      (
        await request(app)
          .post('/api/v1/warehouses')
          .set('Origin', ORIGIN)
          .set('Cookie', adminCookie)
          .send({
            code: 'WH-NEW01',
            name: 'Kho mới',
            address: 'HCM',
            warehouse_type: 'GENERAL',
          })
      ).status,
    ).toBe(403)

    expect(
      (
        await request(app)
          .post('/api/v1/suppliers')
          .set('Origin', ORIGIN)
          .set('Cookie', adminCookie)
          .send({ code: 'NCC-99', name: 'NCC Test' })
      ).status,
    ).toBe(403)

    expect(
      (
        await request(app)
          .post('/api/v1/stocktakes')
          .set('Origin', ORIGIN)
          .set('Cookie', adminCookie)
          .send({ warehouse_id: wh1Id, scope: 'FULL' })
      ).status,
    ).toBe(403)

    expect(
      (
        await request(app)
          .post('/api/v1/stock-adjustments')
          .set('Origin', ORIGIN)
          .set('Cookie', adminCookie)
          .send({
            warehouse_id: wh1Id,
            reason_code: 'DAMAGED_GOODS',
            reason: 'Test',
            items: [{ variant_id: '1', delta: -1 }],
          })
      ).status,
    ).toBe(403)
  })

  it('Quản lý kho chỉ được sửa kho được phân công, bị chặn 403 trên kho khác và khi thêm kho mới', async () => {
    const w2Get = await request(app)
      .get(`/api/v1/warehouses/${wh2Id}`)
      .set('Cookie', managerWh1Cookie)
    expect(w2Get.status).toBe(200)

    const patchOther = await request(app)
      .patch(`/api/v1/warehouses/${wh2Id}`)
      .set('Origin', ORIGIN)
      .set('Cookie', managerWh1Cookie)
      .set('If-Match', w2Get.headers.etag!)
      .send({ name: 'Đổi tên trái kho' })
    expect(patchOther.status).toBe(403)

    const createWhByLocalMgr = await request(app)
      .post('/api/v1/warehouses')
      .set('Origin', ORIGIN)
      .set('Cookie', managerWh1Cookie)
      .send({
        code: 'WH-LOCAL01',
        name: 'Kho mới từ QL cơ sở',
        address: 'HCM',
        warehouse_type: 'GENERAL',
      })
    expect(createWhByLocalMgr.status).toBe(403)

    const createWhByGlobalMgr = await request(app)
      .post('/api/v1/warehouses')
      .set('Origin', ORIGIN)
      .set('Cookie', globalManagerCookie)
      .send({
        code: 'WH-TONG01',
        name: 'Kho mới từ QL kho tổng',
        address: 'HCM',
        warehouse_type: 'GENERAL',
      })
    expect(createWhByGlobalMgr.status).toBe(201)

    const createSupplier = await request(app)
      .post('/api/v1/suppliers')
      .set('Origin', ORIGIN)
      .set('Cookie', managerWh1Cookie)
      .send({ code: 'NCC-QL1', name: 'NXB Test' })
    expect(createSupplier.status).toBe(201)
  })

  it('Nhân viên kho bị chặn 403 khi tạo kho hoặc tạo nhà cung cấp', async () => {
    expect(
      (
        await request(app)
          .post('/api/v1/warehouses')
          .set('Origin', ORIGIN)
          .set('Cookie', staffWh1Cookie)
          .send({
            code: 'WH-NV01',
            name: 'Kho NV',
            address: 'HCM',
            warehouse_type: 'GENERAL',
          })
      ).status,
    ).toBe(403)

    expect(
      (
        await request(app)
          .post('/api/v1/suppliers')
          .set('Origin', ORIGIN)
          .set('Cookie', staffWh1Cookie)
          .send({ code: 'NCC-NV1', name: 'NCC NV' })
      ).status,
    ).toBe(403)
  })

  it('Quản lý sản phẩm được xem tồn kho (Bảng 8) nhưng bị chặn 403 ở danh sách kho, biến động, kiểm kê, nhà cung cấp', async () => {
    expect(
      (
        await request(app)
          .get('/api/v1/inventory')
          .set('Cookie', productMgrCookie)
      ).status,
    ).toBe(200)

    expect(
      (
        await request(app)
          .get('/api/v1/warehouses')
          .set('Cookie', productMgrCookie)
      ).status,
    ).toBe(403)

    expect(
      (
        await request(app)
          .get('/api/v1/stock-movements')
          .set('Cookie', productMgrCookie)
      ).status,
    ).toBe(403)

    expect(
      (
        await request(app)
          .get('/api/v1/stocktakes')
          .set('Cookie', productMgrCookie)
      ).status,
    ).toBe(403)

    expect(
      (
        await request(app)
          .get('/api/v1/suppliers')
          .set('Cookie', productMgrCookie)
      ).status,
    ).toBe(403)
  })
})
