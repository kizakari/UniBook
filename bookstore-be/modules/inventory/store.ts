// Đọc tồn kho (API-031, API-032). Chỉ biến thể vật lý (BR-WH-07, BR-WH-09).
// Tồn kho chỉ thay đổi qua nghiệp vụ nhập, xuất, điều chỉnh, nên module này không có thao tác ghi.
import { QueryTypes } from 'sequelize'
import type { Database } from '../../config/database.js'
import { DATABASE_SCHEMA } from '../../config/database.js'
import type { InventoryListQuery, InventoryView } from './types.js'

export interface InventoryStore {
  list(
    query: InventoryListQuery,
  ): Promise<{ rows: InventoryView[]; total: number }>
  /** null nếu kho không tồn tại hoặc SKU không phải biến thể vật lý. */
  get(warehouseId: string, variantId: string): Promise<InventoryView | null>
}

const S = DATABASE_SCHEMA
const ISO = `'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'`
const AVAILABLE = `(COALESCE(i.quantity_on_hand, 0) - COALESCE(i.quantity_reserved, 0))`
const COLUMNS = `
  i.id::text AS id,
  w.id::text AS warehouse_id,
  v.id::text AS variant_id,
  p.id::text AS product_id,
  COALESCE(i.quantity_on_hand, 0) AS quantity_on_hand,
  COALESCE(i.quantity_reserved, 0) AS quantity_reserved,
  COALESCE(i.reorder_point, 0) AS reorder_point,
  ${AVAILABLE} AS available_qty,
  ${AVAILABLE} < COALESCE(i.reorder_point, 0) AS low_stock,
  COALESCE(i.stock_version, 0)::text AS stock_version,
  to_char(i.created_at AT TIME ZONE 'UTC', ${ISO}) AS created_at,
  to_char(i.updated_at AT TIME ZONE 'UTC', ${ISO}) AS updated_at,
  v.sku, p.title, v.format,
  w.code AS warehouse_code, w.name AS warehouse_name`

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (c) => '\\' + c)

export function createInventoryStore(db: Database): InventoryStore {
  const select = <T extends object>(
    sql: string,
    replacements: Record<string, unknown>,
  ) => db.sequelize.query<T>(sql, { replacements, type: QueryTypes.SELECT })

  return {
    async list(query) {
      const where = [`v.variant_type = 'PHYSICAL'`]
      const params: Record<string, unknown> = {
        limit: query.limit,
        offset: (query.page - 1) * query.limit,
      }
      if (query.warehouse_id) {
        where.push(`i.warehouse_id = :warehouseId`)
        params.warehouseId = query.warehouse_id
      }
      if (
        query.allowed_warehouse_ids &&
        query.allowed_warehouse_ids.length > 0
      ) {
        where.push(`i.warehouse_id IN (:allowedWarehouseIds)`)
        params.allowedWarehouseIds = query.allowed_warehouse_ids
      }
      if (query.variant_id) {
        where.push(`i.variant_id = :variantId`)
        params.variantId = query.variant_id
      }
      if (query.keyword) {
        where.push(`(v.sku ILIKE :kw OR p.title ILIKE :kw)`)
        params.kw = `%${escapeLike(query.keyword)}%`
      }
      if (query.format) {
        where.push(`v.format = :format`)
        params.format = query.format
      }
      if (query.low_stock !== undefined) {
        where.push(`(${AVAILABLE} < i.reorder_point) = :lowStock`)
        params.lowStock = query.low_stock
      }
      const from = `FROM ${S}.inventory i
        JOIN ${S}.product_variants v ON v.id = i.variant_id
        JOIN ${S}.products p ON p.id = v.product_id
        JOIN ${S}.warehouses w ON w.id = i.warehouse_id
        WHERE ${where.join(' AND ')}`
      const rows = await select<InventoryView & { total: string }>(
        `SELECT ${COLUMNS}, count(*) OVER () AS total ${from}
         ORDER BY i.id DESC LIMIT :limit OFFSET :offset`,
        params,
      )
      let total = Number(rows[0]?.total ?? 0)
      if (rows.length === 0 && query.page > 1) {
        const [count] = await select<{ total: string }>(
          `SELECT count(*) AS total ${from}`,
          params,
        )
        total = Number(count?.total ?? 0)
      }
      return {
        rows: rows.map(({ total: _total, ...row }) => row as InventoryView),
        total,
      }
    },

    async get(warehouseId, variantId) {
      // Cặp chưa có dòng tồn vẫn trả về với số lượng 0 ("zero ảo") nếu kho và SKU hợp lệ.
      const [row] = await select<InventoryView>(
        `SELECT ${COLUMNS}
         FROM ${S}.warehouses w
         CROSS JOIN ${S}.product_variants v
         JOIN ${S}.products p ON p.id = v.product_id
         LEFT JOIN ${S}.inventory i ON i.warehouse_id = w.id AND i.variant_id = v.id
         WHERE w.id = :warehouseId AND v.id = :variantId AND v.variant_type = 'PHYSICAL'`,
        { warehouseId, variantId },
      )
      return row ?? null
    },
  }
}
