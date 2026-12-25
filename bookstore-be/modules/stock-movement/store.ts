// Đọc lịch sử biến động kho (API-044, API-045). stock_movements chỉ thêm, không sửa/xóa (trigger trong DB).
// Mỗi dòng có đúng một nguồn: phiếu nhập, phiếu xuất hoặc dòng điều chỉnh (ck_stock_movements_06).
import { QueryTypes, type Transaction } from 'sequelize'
import type { Database } from '../../config/database.js'
import { DATABASE_SCHEMA } from '../../config/database.js'
import type { MovementListQuery, MovementView } from './types.js'

export interface MovementStore {
  list(
    query: MovementListQuery,
  ): Promise<{ rows: MovementView[]; total: number }>
  get(id: string): Promise<MovementView | null>
}

const S = DATABASE_SCHEMA
const ISO = `'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'`
const TZ = `'Asia/Ho_Chi_Minh'`

export const MOVEMENT_SELECT = `
  SELECT m.id::text AS id, m.warehouse_id::text AS warehouse_id,
    m.variant_id::text AS variant_id, m.movement_type,
    m.quantity_change, m.quantity_before, m.quantity_after,
    m.receipt_batch_item_id::text AS receipt_batch_item_id,
    m.issue_batch_item_id::text AS issue_batch_item_id,
    m.adjustment_item_id::text AS adjustment_item_id,
    m.stock_version::text AS stock_version, m.note,
    m.created_by::text AS created_by,
    to_char(m.created_at AT TIME ZONE 'UTC', ${ISO}) AS created_at,
    u.display_name AS created_by_name,
    v.sku, p.title, v.format,
    w.code AS warehouse_code, w.name AS warehouse_name,
    COALESCE(a.id, r.id, si.id)::text AS source_id,
    COALESCE(a.adjustment_code, r.receipt_code, si.issue_code) AS source_code
  FROM ${S}.stock_movements m
  JOIN ${S}.users u ON u.id = m.created_by
  JOIN ${S}.product_variants v ON v.id = m.variant_id
  JOIN ${S}.products p ON p.id = v.product_id
  JOIN ${S}.warehouses w ON w.id = m.warehouse_id
  LEFT JOIN ${S}.stock_adjustment_items ai ON ai.id = m.adjustment_item_id
  LEFT JOIN ${S}.stock_adjustments a ON a.id = ai.adjustment_id
  LEFT JOIN ${S}.receipt_batch_items rbi ON rbi.id = m.receipt_batch_item_id
  LEFT JOIN ${S}.stock_receipts r ON r.id = rbi.receipt_id
  LEFT JOIN ${S}.issue_batch_items ibi ON ibi.id = m.issue_batch_item_id
  LEFT JOIN ${S}.stock_issues si ON si.id = ibi.issue_id`

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (c) => '\\' + c)

/** Biến động của một đề xuất điều chỉnh (đưa vào AdjustmentDetail). */
export function movementsOfAdjustment(
  db: Database,
  adjustmentId: string,
  transaction?: Transaction,
) {
  return db.sequelize.query<MovementView>(
    `${MOVEMENT_SELECT} WHERE a.id = :adjustmentId ORDER BY m.id`,
    {
      replacements: { adjustmentId },
      type: QueryTypes.SELECT,
      transaction,
    },
  )
}

export function createMovementStore(db: Database): MovementStore {
  const select = <T extends object>(
    sql: string,
    replacements: Record<string, unknown>,
  ) => db.sequelize.query<T>(sql, { replacements, type: QueryTypes.SELECT })

  return {
    async list(query) {
      const where: string[] = []
      const params: Record<string, unknown> = {
        limit: query.limit,
        offset: (query.page - 1) * query.limit,
      }
      if (query.warehouse_id) {
        where.push(`m.warehouse_id = :warehouseId`)
        params.warehouseId = query.warehouse_id
      }
      if (query.allowed_warehouse_ids?.length) {
        where.push(`m.warehouse_id IN (:allowedWarehouseIds)`)
        params.allowedWarehouseIds = query.allowed_warehouse_ids
      }
      if (query.variant_id) {
        where.push(`m.variant_id = :variantId`)
        params.variantId = query.variant_id
      }
      if (query.sku) {
        where.push(`v.sku ILIKE :sku`)
        params.sku = `%${escapeLike(query.sku)}%`
      }
      if (query.movement_type) {
        where.push(`m.movement_type = :type`)
        params.type = query.movement_type
      }
      // Lọc theo ngày Việt Nam, gồm cả ngày "đến".
      if (query.from) {
        where.push(
          `m.created_at >= (CAST(:from AS date)::timestamp AT TIME ZONE ${TZ})`,
        )
        params.from = query.from
      }
      if (query.to) {
        where.push(
          `m.created_at < ((CAST(:to AS date) + 1)::timestamp AT TIME ZONE ${TZ})`,
        )
        params.to = query.to
      }
      const filter = where.length ? `WHERE ${where.join(' AND ')}` : ''
      const rows = await select<MovementView & { total: string }>(
        `SELECT *, count(*) OVER () AS total FROM (${MOVEMENT_SELECT} ${filter}) x
         ORDER BY x.created_at DESC, x.id::bigint DESC LIMIT :limit OFFSET :offset`,
        params,
      )
      let total = Number(rows[0]?.total ?? 0)
      if (rows.length === 0 && query.page > 1) {
        const [count] = await select<{ total: string }>(
          `SELECT count(*) AS total FROM (${MOVEMENT_SELECT} ${filter}) x`,
          params,
        )
        total = Number(count?.total ?? 0)
      }
      return {
        rows: rows.map(({ total: _total, ...row }) => row as MovementView),
        total,
      }
    },

    async get(id) {
      const [row] = await select<MovementView>(
        `${MOVEMENT_SELECT} WHERE m.id = :id`,
        { id },
      )
      return row ?? null
    },
  }
}
