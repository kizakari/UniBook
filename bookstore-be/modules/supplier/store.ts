import { QueryTypes, type Transaction } from 'sequelize'
import type { Database } from '../../config/database.js'
import { DATABASE_SCHEMA } from '../../config/database.js'
import { assertSupplierStatusChange, supplierErrors } from './rules.js'
import type {
  Supplier,
  SupplierCreateInput,
  SupplierDeactivationBlocker,
  SupplierListQuery,
  SupplierStatus,
  SupplierUpdateInput,
} from './types.js'

export interface SupplierStore {
  list(query: SupplierListQuery): Promise<{ rows: Supplier[]; total: number }>
  get(id: string): Promise<Supplier | null>
  create(input: SupplierCreateInput, actorId: string): Promise<Supplier>
  update(
    id: string,
    patch: SupplierUpdateInput,
    ifMatch: string,
    actorId: string,
  ): Promise<Supplier>
  changeStatus(
    id: string,
    change: { status: SupplierStatus; reason: string },
    ifMatch: string,
    actorId: string,
  ): Promise<Supplier>
}

const S = DATABASE_SCHEMA
const ISO = `'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'`
const COLUMNS = `id::text AS id, code, name, tax_code, contact_name, phone, email,
  address, description, status,
  to_char(created_at AT TIME ZONE 'UTC', ${ISO}) AS created_at,
  to_char(updated_at AT TIME ZONE 'UTC', ${ISO}) AS updated_at`

const OPEN_DOCUMENT = `('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PARTIAL')`

const UPDATABLE = [
  'name',
  'tax_code',
  'contact_name',
  'phone',
  'email',
  'address',
  'description',
] as const

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (c) => '\\' + c)

function isUniqueViolation(error: unknown) {
  const e = error as { name?: string; parent?: { code?: string } } | null
  return (
    e?.name === 'SequelizeUniqueConstraintError' || e?.parent?.code === '23505'
  )
}

export function createSupplierStore(db: Database): SupplierStore {
  const select = <T extends object>(
    sql: string,
    replacements: Record<string, unknown>,
    transaction?: Transaction,
  ) =>
    db.sequelize.query<T>(sql, {
      replacements,
      type: QueryTypes.SELECT,
      transaction,
    })

  const audit = (
    t: Transaction,
    entry: {
      actorId: string
      id: string
      action: 'CREATE' | 'UPDATE' | 'STATUS_CHANGE'
      oldValues: object | null
      newValues: object
    },
  ) =>
    db.sequelize.query(
      `INSERT INTO ${S}.audit_logs (actor_id, entity_type, entity_id, action, old_values, new_values)
       VALUES (:actorId, 'SUPPLIER', :id, :action, CAST(:oldValues AS jsonb), CAST(:newValues AS jsonb))`,
      {
        transaction: t,
        replacements: {
          actorId: entry.actorId,
          id: entry.id,
          action: entry.action,
          oldValues: entry.oldValues && JSON.stringify(entry.oldValues),
          newValues: JSON.stringify(entry.newValues),
        },
      },
    )

  async function lockForWrite(t: Transaction, id: string, ifMatch: string) {
    const [current] = await select<Supplier & { matches: boolean }>(
      `SELECT ${COLUMNS}, updated_at = CAST(:ifMatch AS timestamptz) AS matches
       FROM ${S}.suppliers WHERE id = :id FOR UPDATE`,
      { id, ifMatch },
      t,
    )
    if (!current) throw supplierErrors.notFound()
    const { matches, ...supplier } = current
    if (!matches) throw supplierErrors.stale()
    return supplier as Supplier
  }

  async function findBlockers(t: Transaction, id: string) {
    const [row] = await select<Record<SupplierDeactivationBlocker, boolean>>(
      `SELECT
         EXISTS (SELECT 1 FROM ${S}.stock_receipts WHERE supplier_id = :id
                 AND status IN ${OPEN_DOCUMENT}) AS "RECEIPT"`,
      { id },
      t,
    )
    return (Object.keys(row ?? {}) as SupplierDeactivationBlocker[]).filter(
      (k) => row?.[k],
    )
  }

  async function nextSupplierCode(t: Transaction): Promise<string> {
    await db.sequelize.query(
      `SELECT pg_advisory_xact_lock(hashtext('unibook_supplier_code'))`,
      { transaction: t },
    )
    const [row] = await select<{ max_seq: number }>(
      `SELECT COALESCE(MAX(
         CASE
           WHEN code ~ '^NCC-[0-9]+$'
           THEN substring(code FROM '[0-9]+$')::int
           ELSE 0
         END
       ), 0) AS max_seq
       FROM ${S}.suppliers
       WHERE code LIKE 'NCC-%'`,
      {},
      t,
    )
    const next = Number(row?.max_seq ?? 0) + 1
    return `NCC-${String(next).padStart(3, '0')}`
  }

  return {
    async list({ keyword, status, page, limit }) {
      const where: string[] = []
      const params: Record<string, unknown> = {
        limit,
        offset: (page - 1) * limit,
      }
      if (keyword) {
        const kw = `%${escapeLike(keyword)}%`
        const compact = `%${escapeLike(keyword.replace(/\s+/g, ''))}%`
        where.push(
          `(code ILIKE :kw OR name ILIKE :kw OR COALESCE(phone, '') ILIKE :kw OR replace(COALESCE(phone, ''), ' ', '') ILIKE :compact OR COALESCE(email, '') ILIKE :kw OR COALESCE(tax_code, '') ILIKE :kw)`,
        )
        params.kw = kw
        params.compact = compact
      }
      if (status) {
        where.push(`status = :status`)
        params.status = status
      }
      const filter = where.length ? `WHERE ${where.join(' AND ')}` : ''
      const rows = await select<Supplier & { total: string }>(
        `SELECT ${COLUMNS}, count(*) OVER () AS total
         FROM ${S}.suppliers ${filter}
         ORDER BY id ASC LIMIT :limit OFFSET :offset`,
        params,
      )
      let total = Number(rows[0]?.total ?? 0)
      if (rows.length === 0 && page > 1) {
        const [count] = await select<{ total: string }>(
          `SELECT count(*) AS total FROM ${S}.suppliers ${filter}`,
          params,
        )
        total = Number(count?.total ?? 0)
      }
      return {
        rows: rows.map(({ total: _total, ...s }) => s as Supplier),
        total,
      }
    },

    async get(id) {
      const [row] = await select<Supplier>(
        `SELECT ${COLUMNS} FROM ${S}.suppliers WHERE id = :id`,
        { id },
      )
      return row ?? null
    },

    async create(input, actorId) {
      try {
        return await db.sequelize.transaction(async (t) => {
          const code = input.code ?? (await nextSupplierCode(t))
          const [created] = await select<Supplier>(
            `INSERT INTO ${S}.suppliers
               (code, name, tax_code, contact_name, phone, email, address, description)
             VALUES (:code, :name, :tax_code, :contact_name, :phone, :email, :address, :description)
             RETURNING ${COLUMNS}`,
            { ...input, code },
            t,
          )
          if (!created) throw new Error('Supplier insert returned no row.')
          await audit(t, {
            actorId,
            id: created.id,
            action: 'CREATE',
            oldValues: null,
            newValues: { ...input, code },
          })
          return created
        })
      } catch (error) {
        if (isUniqueViolation(error)) throw supplierErrors.duplicateCode()
        throw error
      }
    },

    async update(id, patch, ifMatch, actorId) {
      return db.sequelize.transaction(async (t) => {
        const current = await lockForWrite(t, id, ifMatch)
        const fields = UPDATABLE.filter((f) => patch[f] !== undefined)
        const sets = fields.map((f) => `${f} = :${f}`).join(', ')
        const [updated] = await select<Supplier>(
          `UPDATE ${S}.suppliers SET ${sets} WHERE id = :id RETURNING ${COLUMNS}`,
          { id, ...patch },
          t,
        )
        await audit(t, {
          actorId,
          id,
          action: 'UPDATE',
          oldValues: Object.fromEntries(fields.map((f) => [f, current[f]])),
          newValues: Object.fromEntries(fields.map((f) => [f, patch[f]])),
        })
        return updated as Supplier
      })
    },

    async changeStatus(id, { status, reason }, ifMatch, actorId) {
      return db.sequelize.transaction(async (t) => {
        const current = await lockForWrite(t, id, ifMatch)
        const blockers = status === 'INACTIVE' ? await findBlockers(t, id) : []
        assertSupplierStatusChange(current, status, blockers)
        const [updated] = await select<Supplier>(
          `UPDATE ${S}.suppliers SET status = :status WHERE id = :id RETURNING ${COLUMNS}`,
          { id, status },
          t,
        )
        await audit(t, {
          actorId,
          id,
          action: 'STATUS_CHANGE',
          oldValues: { status: current.status },
          newValues: { status, reason },
        })
        return updated as Supplier
      })
    },
  }
}
