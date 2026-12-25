// Store trong bộ nhớ cho test API, cùng hành vi (lỗi, token If-Match, quy tắc) với store PostgreSQL.
import type {
  SessionRecord,
  UserRecord,
  UserStore,
} from '../../modules/auth/store.js'
import {
  assertStatusChange,
  warehouseErrors,
} from '../../modules/warehouse/rules.js'
import type { WarehouseStore } from '../../modules/warehouse/store.js'
import type { InventoryStore } from '../../modules/inventory/store.js'
import type { AdjustmentStore } from '../../modules/stock-adjustment/store.js'
import type { StocktakeStore } from '../../modules/stocktake/store.js'
import type { MovementStore } from '../../modules/stock-movement/store.js'
import type { MovementListQuery } from '../../modules/stock-movement/types.js'
import {
  assertSupplierStatusChange,
  supplierErrors,
} from '../../modules/supplier/rules.js'
import type { SupplierStore } from '../../modules/supplier/store.js'
import type {
  Supplier,
  SupplierDeactivationBlocker,
} from '../../modules/supplier/types.js'
import type {
  InventoryListQuery,
  InventoryView,
} from '../../modules/inventory/types.js'
import type {
  DeactivationBlocker,
  Warehouse,
} from '../../modules/warehouse/types.js'

/** Store users/sessions trong bộ nhớ, cùng hành vi với store PostgreSQL. */
export function memoryUserStore() {
  const users = new Map<string, UserRecord>()
  const sessions = new Map<string, SessionRecord>()
  const assignments = new Map<
    string,
    import('../../modules/auth/rbac.js').RoleAssignment[]
  >()
  let nextId = 1
  const store: UserStore = {
    async findUserByUsername(username) {
      return [...users.values()].find((u) => u.username === username) ?? null
    },
    async findUserById(id) {
      return users.get(id) ?? null
    },
    async listUserAssignments(userId) {
      return assignments.get(userId) ?? []
    },
    async createUser(input) {
      const user: UserRecord = {
        id: String(nextId++),
        status: 'ACTIVE',
        ...input,
      }
      users.set(user.id, user)
      return user
    },
    async setPassword(id, hash) {
      const user = users.get(id)
      if (user) user.password_hash = hash
    },
    async recordLogin() {},
    async createSession(s) {
      sessions.set(s.id, {
        id: s.id,
        user_id: s.user_id,
        expires_at: s.expires_at,
        last_seen_at: new Date(),
      })
    },
    async findSession(id) {
      return sessions.get(id) ?? null
    },
    async touchSession(id, at) {
      const s = sessions.get(id)
      if (s) s.last_seen_at = at
    },
    async deleteSession(id) {
      sessions.delete(id)
    },
    async deleteUserSessions(userId) {
      for (const [id, s] of sessions)
        if (s.user_id === userId) sessions.delete(id)
    },
    async deleteExpiredSessions(userId, now) {
      for (const [id, s] of sessions)
        if (s.user_id === userId && s.expires_at <= now) sessions.delete(id)
    },
  }
  return { store, users, sessions, assignments }
}

export interface AuditEntry {
  actorId: string
  id: string
  action: string
  oldValues: unknown
  newValues: unknown
}

/** Kho trong bộ nhớ. `blockers` giả lập tồn kho/chứng từ mở theo id kho. */
export function memoryWarehouseStore() {
  const rows = new Map<string, Warehouse>()
  const blockers = new Map<string, DeactivationBlocker[]>()
  const audits: AuditEntry[] = []
  let nextId = 1
  // Mỗi lần ghi có updated_at mới, đủ 6 chữ số micro giây như PostgreSQL.
  let tick = Date.parse('2026-01-01T00:00:00Z') * 1000
  const timestamp = () => {
    tick += 1001
    const ms = Math.floor(tick / 1000)
    const micro = String(tick % 1000).padStart(3, '0')
    return new Date(ms).toISOString().replace('Z', micro + 'Z')
  }
  const copy = (w: Warehouse) => ({ ...w })

  function lock(id: string, ifMatch: string) {
    const current = rows.get(id)
    if (!current) throw warehouseErrors.notFound()
    if (current.updated_at !== ifMatch) throw warehouseErrors.stale()
    return current
  }

  const store: WarehouseStore = {
    async list({ keyword, status, warehouse_type, page, limit }) {
      const q = keyword?.toLowerCase()
      const all = [...rows.values()]
        .filter(
          (w) =>
            !q ||
            w.code.toLowerCase().includes(q) ||
            w.name.toLowerCase().includes(q),
        )
        .filter((w) => !status || w.status === status)
        .filter((w) => !warehouse_type || w.warehouse_type === warehouse_type)
        .sort((a, b) => Number(b.id) - Number(a.id))
      const start = (page - 1) * limit
      return {
        rows: all.slice(start, start + limit).map(copy),
        total: all.length,
      }
    },
    async get(id) {
      const w = rows.get(id)
      return w ? copy(w) : null
    },
    async create(input, actorId) {
      if ([...rows.values()].some((w) => w.code === input.code))
        throw warehouseErrors.duplicateCode()
      const at = timestamp()
      const w: Warehouse = {
        id: String(nextId++),
        ...input,
        status: 'ACTIVE',
        created_at: at,
        updated_at: at,
      }
      rows.set(w.id, w)
      audits.push({
        actorId,
        id: w.id,
        action: 'CREATE',
        oldValues: null,
        newValues: input,
      })
      return copy(w)
    },
    async update(id, patch, ifMatch, actorId) {
      const current = lock(id, ifMatch)
      const fields = Object.keys(patch).filter(
        (k) => patch[k as keyof typeof patch] !== undefined,
      ) as (keyof typeof patch)[]
      audits.push({
        actorId,
        id,
        action: 'UPDATE',
        oldValues: Object.fromEntries(fields.map((f) => [f, current[f]])),
        newValues: Object.fromEntries(fields.map((f) => [f, patch[f]])),
      })
      for (const f of fields) Object.assign(current, { [f]: patch[f] })
      current.updated_at = timestamp()
      return copy(current)
    },
    async changeStatus(id, { status, reason }, ifMatch, actorId) {
      const current = lock(id, ifMatch)
      assertStatusChange(
        current,
        status,
        status === 'INACTIVE' ? (blockers.get(id) ?? []) : [],
      )
      audits.push({
        actorId,
        id,
        action: 'STATUS_CHANGE',
        oldValues: { status: current.status },
        newValues: { status, reason },
      })
      current.status = status
      current.updated_at = timestamp()
      return copy(current)
    },
  }
  return { store, rows, blockers, audits }
}

/** Store tồn kho giả: ghi lại truy vấn nhận được để kiểm tra controller. */
export function fakeInventoryStore(rows: InventoryView[] = []) {
  const queries: InventoryListQuery[] = []
  const store: InventoryStore = {
    async list(query) {
      queries.push(query)
      return { rows, total: rows.length }
    },
    async get(warehouseId, variantId) {
      return (
        rows.find(
          (r) => r.warehouse_id === warehouseId && r.variant_id === variantId,
        ) ?? null
      )
    },
  }
  return { store, queries }
}

/** Store điều chỉnh giả: ghi lại lời gọi; test logic nghiệp vụ nằm ở rules và kiểm thử trên DB thật. */
export function fakeAdjustmentStore(overrides: Partial<AdjustmentStore> = {}) {
  const calls: { method: string; args: unknown[] }[] = []
  const unexpected =
    (method: string) =>
    async (...args: unknown[]) => {
      calls.push({ method, args })
      throw new Error(`${method} not stubbed`)
    }
  const store: AdjustmentStore = {
    list: async (...args) => {
      calls.push({ method: 'list', args })
      return { rows: [], total: 0 }
    },
    get: async (...args) => {
      calls.push({ method: 'get', args })
      return null
    },
    create: unexpected('create') as AdjustmentStore['create'],
    update: unexpected('update') as AdjustmentStore['update'],
    submit: unexpected('submit') as AdjustmentStore['submit'],
    review: unexpected('review') as AdjustmentStore['review'],
    cancel: unexpected('cancel') as AdjustmentStore['cancel'],
  }
  for (const [key, fn] of Object.entries(overrides))
    (store as unknown as Record<string, unknown>)[key] = async (
      ...args: unknown[]
    ) => {
      calls.push({ method: key, args })
      return (fn as (...a: unknown[]) => unknown)(...args)
    }
  return { store, calls }
}

export function fakeStocktakeStore(overrides: Partial<StocktakeStore> = {}) {
  const calls: { method: string; args: unknown[] }[] = []
  const unexpected =
    (method: string) =>
    async (...args: unknown[]) => {
      calls.push({ method, args })
      throw new Error(`${method} not stubbed`)
    }
  const store: StocktakeStore = {
    list: async (...args) => {
      calls.push({ method: 'list', args })
      return { rows: [], total: 0 }
    },
    get: async (...args) => {
      calls.push({ method: 'get', args })
      return null
    },
    create: unexpected('create') as StocktakeStore['create'],
    update: unexpected('update') as StocktakeStore['update'],
    counts: unexpected('counts') as StocktakeStore['counts'],
    submit: unexpected('submit') as StocktakeStore['submit'],
    review: unexpected('review') as StocktakeStore['review'],
    cancel: unexpected('cancel') as StocktakeStore['cancel'],
  }
  for (const [key, fn] of Object.entries(overrides))
    (store as unknown as Record<string, unknown>)[key] = async (
      ...args: unknown[]
    ) => {
      calls.push({ method: key, args })
      return (fn as (...a: unknown[]) => unknown)(...args)
    }
  return { store, calls }
}

export function fakeMovementStore() {
  const queries: MovementListQuery[] = []
  const store: MovementStore = {
    async list(query) {
      queries.push(query)
      return { rows: [], total: 0 }
    },
    async get() {
      return null
    },
  }
  return { store, queries }
}

/** Nhà cung cấp trong bộ nhớ. `blockers` giả lập phiếu nhập đang mở theo id nhà cung cấp. */
export function memorySupplierStore() {
  const rows = new Map<string, Supplier>()
  const blockers = new Map<string, SupplierDeactivationBlocker[]>()
  const audits: AuditEntry[] = []
  let nextId = 1
  let tick = Date.parse('2026-01-01T00:00:00Z') * 1000
  const timestamp = () => {
    tick += 1001
    const ms = Math.floor(tick / 1000)
    const micro = String(tick % 1000).padStart(3, '0')
    return new Date(ms).toISOString().replace('Z', micro + 'Z')
  }
  const copy = (s: Supplier) => ({ ...s })

  function lock(id: string, ifMatch: string) {
    const current = rows.get(id)
    if (!current) throw supplierErrors.notFound()
    if (current.updated_at !== ifMatch) throw supplierErrors.stale()
    return current
  }

  const store: SupplierStore = {
    async list({ keyword, status, page, limit }) {
      const q = keyword?.toLowerCase()
      const all = [...rows.values()]
        .filter(
          (s) =>
            !q ||
            s.code.toLowerCase().includes(q) ||
            s.name.toLowerCase().includes(q) ||
            (s.phone ?? '').toLowerCase().includes(q) ||
            (s.email ?? '').toLowerCase().includes(q) ||
            (s.contact_name ?? '').toLowerCase().includes(q),
        )
        .filter((s) => !status || s.status === status)
        .sort((a, b) => Number(b.id) - Number(a.id))
      const start = (page - 1) * limit
      return {
        rows: all.slice(start, start + limit).map(copy),
        total: all.length,
      }
    },
    async get(id) {
      const s = rows.get(id)
      return s ? copy(s) : null
    },
    async create(input, actorId) {
      let code = input.code
      if (!code) {
        let maxSeq = 0
        for (const existing of rows.values()) {
          const match = /^NCC-([0-9]+)$/.exec(existing.code)
          if (match) maxSeq = Math.max(maxSeq, Number(match[1]))
        }
        code = `NCC-${String(maxSeq + 1).padStart(3, '0')}`
      }
      if ([...rows.values()].some((s) => s.code === code))
        throw supplierErrors.duplicateCode()
      const at = timestamp()
      const s: Supplier = {
        id: String(nextId++),
        ...input,
        code,
        status: 'ACTIVE',
        created_at: at,
        updated_at: at,
      }
      rows.set(s.id, s)
      audits.push({
        actorId,
        id: s.id,
        action: 'CREATE',
        oldValues: null,
        newValues: { ...input, code },
      })
      return copy(s)
    },
    async update(id, patch, ifMatch, actorId) {
      const current = lock(id, ifMatch)
      const fields = Object.keys(patch).filter(
        (k) => patch[k as keyof typeof patch] !== undefined,
      ) as (keyof typeof patch)[]
      audits.push({
        actorId,
        id,
        action: 'UPDATE',
        oldValues: Object.fromEntries(fields.map((f) => [f, current[f]])),
        newValues: Object.fromEntries(fields.map((f) => [f, patch[f]])),
      })
      for (const f of fields) Object.assign(current, { [f]: patch[f] })
      current.updated_at = timestamp()
      return copy(current)
    },
    async changeStatus(id, { status, reason }, ifMatch, actorId) {
      const current = lock(id, ifMatch)
      assertSupplierStatusChange(
        current,
        status,
        status === 'INACTIVE' ? (blockers.get(id) ?? []) : [],
      )
      audits.push({
        actorId,
        id,
        action: 'STATUS_CHANGE',
        oldValues: { status: current.status },
        newValues: { status, reason },
      })
      current.status = status
      current.updated_at = timestamp()
      return copy(current)
    },
  }
  return { store, rows, blockers, audits }
}
