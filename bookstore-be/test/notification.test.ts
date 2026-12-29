import { beforeEach, describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import type { Express, Response } from 'express'
import { createApp } from '../config/app.js'
import { createAuthService, hashPassword } from '../modules/auth/service.js'
import type { RoleAssignment } from '../modules/auth/rbac.js'
import { createNotificationHub } from '../modules/notification/hub.js'
import type { NotificationStore } from '../modules/notification/store.js'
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

describe('Notification pending-summary & SSE hub', () => {
  let app: Express
  let managerCookie: string[]
  let staffCookie: string[]
  let adminCookie: string[]
  let store: NotificationStore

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
      return u
    }

    await seed('qlkho_1', [
      {
        role: 'INVENTORY_MANAGER',
        scope_type: 'WAREHOUSE',
        scope_id: '1',
        scope_code: 'WH-LTK01',
        scope_name: 'Kho LTK',
        is_default: true,
      },
    ])
    await seed('nvkho_1', [
      {
        role: 'WAREHOUSE_STAFF',
        scope_type: 'WAREHOUSE',
        scope_id: '1',
        scope_code: 'WH-LTK01',
        scope_name: 'Kho LTK',
        is_default: true,
      },
    ])
    await seed('admin_ro', [
      {
        role: 'SYSTEM_ADMIN',
        scope_type: 'GLOBAL',
        scope_id: null,
        scope_code: null,
        scope_name: null,
        is_default: true,
      },
    ])

    store = {
      getPendingUnreadSummary: vi
        .fn<NotificationStore['getPendingUnreadSummary']>()
        .mockResolvedValue({
          stock_receipts: 2,
          stock_issues: 3,
          stocktakes: 1,
          stock_adjustments: 4,
        }),
      markViewed: vi
        .fn<NotificationStore['markViewed']>()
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
      notifications: { store, hub: createNotificationHub() },
      ready: async () => {},
      appOrigins: [ORIGIN],
      cookieSecure: false,
    })

    managerCookie = await loginAs(app, 'qlkho_1')
    staffCookie = await loginAs(app, 'nvkho_1')
    adminCookie = await loginAs(app, 'admin_ro')
  })

  it('trả về số yêu cầu chờ duyệt chưa xem cho Quản lý kho và 0 cho NV kho / Admin', async () => {
    const mgr = await request(app)
      .get('/api/v1/notifications/pending-summary')
      .set('Cookie', managerCookie)
      .expect(200)
    expect(mgr.body.data).toEqual({
      stock_receipts: 2,
      stock_issues: 3,
      stocktakes: 1,
      stock_adjustments: 4,
    })
    expect(store.getPendingUnreadSummary).toHaveBeenCalledWith('1', ['1'])

    const staff = await request(app)
      .get('/api/v1/notifications/pending-summary')
      .set('Cookie', staffCookie)
      .expect(200)
    expect(staff.body.data).toEqual({
      stock_receipts: 0,
      stock_issues: 0,
      stocktakes: 0,
      stock_adjustments: 0,
    })

    const admin = await request(app)
      .get('/api/v1/notifications/pending-summary')
      .set('Cookie', adminCookie)
      .expect(200)
    expect(admin.body.data).toEqual({
      stock_receipts: 0,
      stock_issues: 0,
      stocktakes: 0,
      stock_adjustments: 0,
    })

    await request(app)
      .get('/api/v1/notifications/stream')
      .set('Cookie', staffCookie)
      .expect(204)
  })

  it('SSE hub chỉ đẩy sự kiện pending_changed tới Quản lý kho đúng phạm vi', () => {
    const hub = createNotificationHub()
    const writesWh1: string[] = []
    const writesWh2: string[] = []
    const writesGlobal: string[] = []

    const fakeRes = (buf: string[]) =>
      ({
        write: (chunk: string) => {
          buf.push(chunk)
          return true
        },
      }) as unknown as Response

    const unsub1 = hub.subscribe('10', ['1'], fakeRes(writesWh1))
    const unsub2 = hub.subscribe('20', ['2'], fakeRes(writesWh2))
    const unsubGlobal = hub.subscribe('30', 'ALL', fakeRes(writesGlobal))

    expect(hub.clientCount()).toBe(3)
    hub.publishPendingChanged({
      entity_type: 'STOCK_RECEIPT',
      warehouse_id: '1',
    })

    expect(writesWh1.some((c) => c.includes('event: pending_changed'))).toBe(
      true,
    )
    expect(writesWh2.some((c) => c.includes('event: pending_changed'))).toBe(
      false,
    )
    expect(writesGlobal.some((c) => c.includes('event: pending_changed'))).toBe(
      true,
    )

    hub.publishPendingChanged({
      entity_type: 'STOCKTAKE',
      warehouse_id: '2',
    })
    hub.publishPendingChanged({
      entity_type: 'STOCK_ADJUSTMENT',
      warehouse_id: '2',
    })
    expect(writesWh2.some((c) => c.includes('"STOCKTAKE"'))).toBe(true)
    expect(writesWh2.some((c) => c.includes('"STOCK_ADJUSTMENT"'))).toBe(true)
    expect(writesWh1.some((c) => c.includes('"STOCKTAKE"'))).toBe(false)

    unsub1()
    unsub2()
    unsubGlobal()
    expect(hub.clientCount()).toBe(0)
  })
})
