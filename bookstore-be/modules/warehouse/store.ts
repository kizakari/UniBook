// Truy cập bảng warehouses. Mọi thao tác ghi chạy trong transaction: khóa dòng kho (FOR UPDATE),
// kiểm tra token If-Match, ghi dữ liệu và ghi audit_logs cùng lúc, lỗi ở bước nào thì rollback hết.
import { QueryTypes, type Transaction } from 'sequelize'
import type { Database } from '../../config/database.js'
import { DATABASE_SCHEMA } from '../../config/database.js'
import { assertStatusChange, warehouseErrors } from './rules.js'
import type {
  DeactivationBlocker,
  Warehouse,
  WarehouseCreateInput,
  WarehouseListQuery,
  WarehouseStatus,
  WarehouseUpdateInput,
} from './types.js'

export interface WarehouseStore {
  list(query: WarehouseListQuery): Promise<{ rows: Warehouse[]; total: number }>
  get(id: string): Promise<Warehouse | null>
  create(input: WarehouseCreateInput, actorId: string): Promise<Warehouse>
  update(
    id: string,
    patch: WarehouseUpdateInput,
    ifMatch: string,
    actorId: string,
  ): Promise<Warehouse>
  changeStatus(
    id: string,
    change: { status: WarehouseStatus; reason: string },
    ifMatch: string,
    actorId: string,
  ): Promise<Warehouse>
}

const S = DATABASE_SCHEMA
const ISO = `'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'`
const COLUMNS = `id::text AS id, code, name, address, warehouse_type, phone, email,
  description, status,
  to_char(created_at AT TIME ZONE 'UTC', ${ISO}) AS created_at,
  to_char(updated_at AT TIME ZONE 'UTC', ${ISO}) AS updated_at`

/** Trạng thái chứng từ còn mở (chưa hoàn tất, đóng, hủy hoặc bị từ chối). */
const OPEN_DOCUMENT = `('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PARTIAL')`
const OPEN_REVIEW = `('DRAFT', 'PENDING_APPROVAL')`

const UPDATABLE = [
  'name',
  'address',
  'warehouse_type',
  'phone',
  'email',
  'description',
] as const

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (c) => '\\' + c)

function isUniqueViolation(error: unknown) {
  const e = error as { name?: string; parent?: { code?: string } } | null
  return (
    e?.name === 'SequelizeUniqueConstraintError' || e?.parent?.code === '23505'
  )
}

export function createWarehouseStore(db: Database): WarehouseStore {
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
       VALUES (:actorId, 'WAREHOUSE', :id, :action, CAST(:oldValues AS jsonb), CAST(:newValues AS jsonb))`,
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

  /** Khóa dòng kho và kiểm tra token; trả bản ghi hiện tại. */
  async function lockForWrite(t: Transaction, id: string, ifMatch: string) {
    const [current] = await select<Warehouse & { matches: boolean }>(
      `SELECT ${COLUMNS}, updated_at = CAST(:ifMatch AS timestamptz) AS matches
       FROM ${S}.warehouses WHERE id = :id FOR UPDATE`,
      { id, ifMatch },
      t,
    )
    if (!current) throw warehouseErrors.notFound()
    const { matches, ...warehouse } = current
    if (!matches) throw warehouseErrors.stale()
    return warehouse as Warehouse
  }

  async function findBlockers(t: Transaction, id: string) {
    const [row] = await select<Record<DeactivationBlocker, boolean>>(
      `SELECT
         EXISTS (SELECT 1 FROM ${S}.inventory WHERE warehouse_id = :id
                 AND (quantity_on_hand <> 0 OR quantity_reserved <> 0)) AS "STOCK",
         EXISTS (SELECT 1 FROM ${S}.stock_receipts WHERE warehouse_id = :id
                 AND status IN ${OPEN_DOCUMENT}) AS "RECEIPT",
         EXISTS (SELECT 1 FROM ${S}.stock_issues WHERE warehouse_id = :id
                 AND status IN ${OPEN_DOCUMENT}) AS "ISSUE",
         EXISTS (SELECT 1 FROM ${S}.stock_issues WHERE destination_warehouse_id = :id
                 AND status IN ${OPEN_DOCUMENT}) AS "INCOMING_TRANSFER",
         EXISTS (SELECT 1 FROM ${S}.stocktakes WHERE warehouse_id = :id
                 AND status IN ${OPEN_REVIEW}) AS "STOCKTAKE",
         EXISTS (SELECT 1 FROM ${S}.stock_adjustments WHERE warehouse_id = :id
                 AND status IN ${OPEN_REVIEW}) AS "ADJUSTMENT"`,
      { id },
      t,
    )
    return (Object.keys(row ?? {}) as DeactivationBlocker[]).filter(
      (k) => row?.[k],
    )
  }

  return {
    async list({ keyword, status, warehouse_type, page, limit }) {
      const where: string[] = []
      const params: Record<string, unknown> = {
        limit,
        offset: (page - 1) * limit,
      }
      if (keyword) {
        where.push(`(code ILIKE :kw OR name ILIKE :kw)`)
        params.kw = `%${escapeLike(keyword)}%`
      }
      if (status) {
        where.push(`status = :status`)
        params.status = status
      }
      if (warehouse_type) {
        where.push(`warehouse_type = :type`)
        params.type = warehouse_type
      }
      const filter = where.length ? `WHERE ${where.join(' AND ')}` : ''
      const rows = await select<Warehouse & { total: string }>(
        `SELECT ${COLUMNS}, count(*) OVER () AS total
         FROM ${S}.warehouses ${filter}
         ORDER BY id DESC LIMIT :limit OFFSET :offset`,
        params,
      )
      let total = Number(rows[0]?.total ?? 0)
      // Trang vượt quá số bản ghi: vẫn cần tổng để FE hiển thị đúng phân trang.
      if (rows.length === 0 && page > 1) {
        const [count] = await select<{ total: string }>(
          `SELECT count(*) AS total FROM ${S}.warehouses ${filter}`,
          params,
        )
        total = Number(count?.total ?? 0)
      }
      return {
        rows: rows.map(({ total: _total, ...w }) => w as Warehouse),
        total,
      }
    },

    async get(id) {
      const [row] = await select<Warehouse>(
        `SELECT ${COLUMNS} FROM ${S}.warehouses WHERE id = :id`,
        { id },
      )
      return row ?? null
    },

    async create(input, actorId) {
      try {
        return await db.sequelize.transaction(async (t) => {
          const [created] = await select<Warehouse>(
            `INSERT INTO ${S}.warehouses
               (code, name, address, warehouse_type, phone, email, description)
             VALUES (:code, :name, :address, :warehouse_type, :phone, :email, :description)
             RETURNING ${COLUMNS}`,
            { ...input },
            t,
          )
          if (!created) throw new Error('Warehouse insert returned no row.')
          await audit(t, {
            actorId,
            id: created.id,
            action: 'CREATE',
            oldValues: null,
            newValues: input,
          })
          return created
        })
      } catch (error) {
        if (isUniqueViolation(error)) throw warehouseErrors.duplicateCode()
        throw error
      }
    },

    async update(id, patch, ifMatch, actorId) {
      return db.sequelize.transaction(async (t) => {
        const current = await lockForWrite(t, id, ifMatch)
        const fields = UPDATABLE.filter((f) => patch[f] !== undefined)
        const sets = fields.map((f) => `${f} = :${f}`).join(', ')
        const [updated] = await select<Warehouse>(
          `UPDATE ${S}.warehouses SET ${sets} WHERE id = :id RETURNING ${COLUMNS}`,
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
        return updated as Warehouse
      })
    },

    async changeStatus(id, { status, reason }, ifMatch, actorId) {
      return db.sequelize.transaction(async (t) => {
        const current = await lockForWrite(t, id, ifMatch)
        const blockers = status === 'INACTIVE' ? await findBlockers(t, id) : []
        assertStatusChange(current, status, blockers)
        const [updated] = await select<Warehouse>(
          `UPDATE ${S}.warehouses SET status = :status WHERE id = :id RETURNING ${COLUMNS}`,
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
        return updated as Warehouse
      })
    },
  }
}
