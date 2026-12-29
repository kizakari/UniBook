import { beforeEach, describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { createApp } from '../config/app.js'
import { createAuthService, hashPassword } from '../modules/auth/service.js'
import type { RoleAssignment } from '../modules/auth/rbac.js'
import type { ManagedUser, UserAdminStore } from '../modules/users/store.js'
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

async function loginAs(app: Express, username: string): Promise<string[]> {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .set('Origin', ORIGIN)
    .send({ username, password: PASSWORD })
  expect(res.status).toBe(200)
  const raw = res.headers['set-cookie']
  return Array.isArray(raw) ? raw : raw ? [raw] : []
}

const sampleUser: ManagedUser = {
  id: '2',
  username: 'qlkho_ltk',
  display_name: 'Nguyễn Quốc Bảo',
  status: 'ACTIVE',
  role: 'INVENTORY_MANAGER',
  scope_type: 'WAREHOUSE',
  warehouse_id: '1',
  warehouse_code: 'WH-LTK01',
  warehouse_name: 'Kho LTK',
  last_login_at: null,
  created_at: '2026-12-28T13:00:00.000000Z',
  updated_at: '2026-12-28T13:00:00.000000Z',
}

describe('User Admin & Warehouse Transfer API (/api/v1/users)', () => {
  let app: Express
  let adminCookie: string[]
  let managerCookie: string[]
  let store: UserAdminStore

  beforeEach(async () => {
    const users = memoryUserStore()
    const auth = createAuthService(users.store)

    const seed = async (username: string, assignments: RoleAssignment[]) => {
      const u = await users.store.createUser({
        username,
        display_name: username,
        password_hash: await hashPassword(PASSWORD, 4),
      })
      users.assignments.set(u.id, assignments)
    }

    await seed('admin_u', [
      {
        role: 'SYSTEM_ADMIN',
        scope_type: 'GLOBAL',
        scope_id: null,
        scope_code: null,
        scope_name: null,
        is_default: true,
      },
    ])
    await seed('qlkho_u', [
      {
        role: 'INVENTORY_MANAGER',
        scope_type: 'WAREHOUSE',
        scope_id: '1',
        scope_code: 'WH-LTK01',
        scope_name: 'Kho LTK',
        is_default: true,
      },
    ])

    store = {
      list: vi
        .fn<UserAdminStore['list']>()
        .mockResolvedValue({ rows: [sampleUser], total: 1 }),
      create: vi.fn<UserAdminStore['create']>().mockResolvedValue(sampleUser),
      update: vi.fn<UserAdminStore['update']>().mockResolvedValue(sampleUser),
      transferWarehouse: vi
        .fn<UserAdminStore['transferWarehouse']>()
        .mockResolvedValue({
          ...sampleUser,
          warehouse_id: '2',
          warehouse_code: 'WH-DA02',
          warehouse_name: 'Kho Dĩ An',
        }),
      setStatus: vi
        .fn<UserAdminStore['setStatus']>()
        .mockResolvedValue({ ...sampleUser, status: 'INACTIVE' }),
      resetPassword: vi
        .fn<UserAdminStore['resetPassword']>()
        .mockResolvedValue(undefined),
    }

    app = createApp({
      books: { list: async () => [], get: async () => ({}) as never },
      auth,
      warehouses: memoryWarehouseStore().store,
      inventory: fakeInventoryStore().store,
      adjustments: fakeAdjustmentStore().store,
      movements: fakeMovementStore().store,
      stocktakes: fakeStocktakeStore().store,
      usersAdmin: store,
      ready: async () => {},
      appOrigins: [ORIGIN],
      cookieSecure: false,
    })

    adminCookie = await loginAs(app, 'admin_u')
    managerCookie = await loginAs(app, 'qlkho_u')
  })

  it('chỉ cho phép SYSTEM_ADMIN quản trị tài khoản & luân chuyển kho', async () => {
    await request(app)
      .get('/api/v1/users')
      .set('Cookie', managerCookie)
      .expect(403)

    const list = await request(app)
      .get('/api/v1/users')
      .set('Cookie', adminCookie)
      .expect(200)
    expect(list.body.data).toHaveLength(1)

    const transfer = await request(app)
      .post('/api/v1/users/2/transfer-warehouse')
      .set('Origin', ORIGIN)
      .set('Cookie', adminCookie)
      .send({ warehouse_id: '2', reason: 'Điều động công tác học kỳ mới' })
      .expect(200)
    expect(transfer.body.data.warehouse_code).toBe('WH-DA02')

    await request(app)
      .post('/api/v1/users/2/status')
      .set('Origin', ORIGIN)
      .set('Cookie', adminCookie)
      .send({ status: 'INACTIVE' })
      .expect(200)

    await request(app)
      .post('/api/v1/users/2/reset-password')
      .set('Origin', ORIGIN)
      .set('Cookie', adminCookie)
      .send({ password: 'NewPassword@123' })
      .expect(200)
  })
})
