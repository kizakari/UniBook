import { beforeEach, describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { createApp } from '../config/app.js'
import { createAuthService, hashPassword } from '../modules/auth/service.js'
import type { RoleAssignment } from '../modules/auth/rbac.js'
import type { AuditLogStore } from '../modules/audit-log/store.js'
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

describe('Audit Logs API (/api/v1/audit-logs)', () => {
  let app: Express
  let adminCookie: string[]
  let managerCookie: string[]
  let store: AuditLogStore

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

    await seed('admin_audit', [
      {
        role: 'SYSTEM_ADMIN',
        scope_type: 'GLOBAL',
        scope_id: null,
        scope_code: null,
        scope_name: null,
        is_default: true,
      },
    ])
    await seed('qlkho_audit', [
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
      list: vi.fn<AuditLogStore['list']>().mockResolvedValue({
        rows: [
          {
            id: '10',
            actor_id: '2',
            actor_username: 'qlkho_audit',
            actor_name: 'Quản lý kho',
            entity_type: 'STOCK_RECEIPT',
            entity_id: '5',
            action: 'STOP_TRANSFER',
            old_values: { status: 'APPROVED' },
            new_values: { status: 'APPROVED', closed_unissued: 5 },
            created_at: '2026-12-28T13:00:00.000000Z',
          },
        ],
        total: 1,
      }),
    }

    app = createApp({
      books: { list: async () => [], get: async () => ({}) as never },
      auth,
      warehouses: memoryWarehouseStore().store,
      inventory: fakeInventoryStore().store,
      adjustments: fakeAdjustmentStore().store,
      movements: fakeMovementStore().store,
      stocktakes: fakeStocktakeStore().store,
      auditLogs: store,
      ready: async () => {},
      appOrigins: [ORIGIN],
      cookieSecure: false,
    })

    adminCookie = await loginAs(app, 'admin_audit')
    managerCookie = await loginAs(app, 'qlkho_audit')
  })

  it('chỉ cho phép SYSTEM_ADMIN xem audit_logs và chặn các vai trò khác (403)', async () => {
    const ok = await request(app)
      .get('/api/v1/audit-logs?entity_type=STOCK_RECEIPT&page=1&limit=20')
      .set('Cookie', adminCookie)
      .expect(200)

    expect(ok.body.meta).toEqual({ page: 1, limit: 20, total: 1 })
    expect(ok.body.data).toHaveLength(1)
    expect(ok.body.data[0].action).toBe('STOP_TRANSFER')

    await request(app)
      .get('/api/v1/audit-logs')
      .set('Cookie', managerCookie)
      .expect(403)
  })
})
