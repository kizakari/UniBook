// Đề xuất điều chỉnh tồn kho (API-039…043, 048, 049) trên PostgreSQL.
// Mọi thao tác ghi chạy trong một transaction: khóa phiếu (FOR UPDATE), so version, ghi phiếu + audit_logs.
// Duyệt (APPROVED) khóa thêm các dòng inventory, kiểm tra snapshot và tồn không âm, rồi cập nhật tồn
// và ghi stock_movements đúng một lần cho mỗi dòng; lỗi ở bất kỳ bước nào thì rollback toàn bộ.
import { QueryTypes, type Transaction } from 'sequelize'
import type { Database } from '../../config/database.js'
import { DATABASE_SCHEMA } from '../../config/database.js'
import { HttpError } from '../../config/lib/errors.js'
import { movementsOfAdjustment } from '../stock-movement/store.js'
import {
  adjustmentErrors,
  assertAction,
  assertNonNegative,
  assertNotSelfReview,
  codeYear,
  formatCode,
} from './rules.js'
import type {
  Adjustment,
  AdjustmentCreateInput,
  AdjustmentDetail,
  AdjustmentItem,
  AdjustmentItemInput,
  AdjustmentListQuery,
  AdjustmentStatus,
  AdjustmentUpdateInput,
  ReviewDecision,
} from './types.js'

export interface AdjustmentStore {
  list(
    query: AdjustmentListQuery,
  ): Promise<{ rows: Adjustment[]; total: number }>
  get(id: string): Promise<AdjustmentDetail | null>
  create(
    input: AdjustmentCreateInput,
    actorId: string,
  ): Promise<AdjustmentDetail>
  update(
    id: string,
    input: AdjustmentUpdateInput,
    actorId: string,
  ): Promise<AdjustmentDetail>
  submit(
    id: string,
    version: number,
    actorId: string,
  ): Promise<AdjustmentDetail>
  review(
    id: string,
    input: {
      version: number
      decision: ReviewDecision
      review_note: string | null
    },
    actorId: string,
  ): Promise<AdjustmentDetail>
  cancel(
    id: string,
    input: { version: number; reason: string },
    actorId: string,
  ): Promise<AdjustmentDetail>
}

const S = DATABASE_SCHEMA
const ISO = `'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'`
const ts = (col: string) => `to_char(${col} AT TIME ZONE 'UTC', ${ISO})`

const ADJUSTMENT_SELECT = `
  SELECT a.id::text AS id, a.adjustment_code, a.warehouse_id::text AS warehouse_id,
    a.stocktake_id::text AS stocktake_id, a.status, a.reason_code, a.reason,
    a.created_by::text AS created_by,
    a.submitted_by::text AS submitted_by, ${ts('a.submitted_at')} AS submitted_at,
    a.reviewed_by::text AS reviewed_by, ${ts('a.reviewed_at')} AS reviewed_at,
    a.review_note,
    a.cancelled_by::text AS cancelled_by, ${ts('a.cancelled_at')} AS cancelled_at,
    a.cancellation_reason, a.version,
    ${ts('a.created_at')} AS created_at, ${ts('a.updated_at')} AS updated_at,
    w.code AS warehouse_code, w.name AS warehouse_name,
    st.stocktake_code,
    cu.display_name AS created_by_name, su.display_name AS submitted_by_name,
    ru.display_name AS reviewed_by_name, xu.display_name AS cancelled_by_name,
    c.item_count, c.increase_count, c.decrease_count
  FROM ${S}.stock_adjustments a
  JOIN ${S}.warehouses w ON w.id = a.warehouse_id
  LEFT JOIN ${S}.stocktakes st ON st.id = a.stocktake_id
  JOIN ${S}.users cu ON cu.id = a.created_by
  LEFT JOIN ${S}.users su ON su.id = a.submitted_by
  LEFT JOIN ${S}.users ru ON ru.id = a.reviewed_by
  LEFT JOIN ${S}.users xu ON xu.id = a.cancelled_by
  CROSS JOIN LATERAL (
    SELECT count(*)::int AS item_count,
      (count(*) FILTER (WHERE delta > 0))::int AS increase_count,
      (count(*) FILTER (WHERE delta < 0))::int AS decrease_count
    FROM ${S}.stock_adjustment_items WHERE adjustment_id = a.id
  ) c`

const ITEM_SELECT = `
  SELECT ai.id::text AS id, ai.adjustment_id::text AS adjustment_id,
    ai.variant_id::text AS variant_id, ai.stocktake_item_id::text AS stocktake_item_id,
    ai.delta, ai.snapshot_qty, ai.snapshot_stock_version::text AS snapshot_stock_version,
    ${ts('ai.snapshot_at')} AS snapshot_at, ai.note,
    ${ts('ai.created_at')} AS created_at, ${ts('ai.updated_at')} AS updated_at,
    v.sku, p.title, v.format
  FROM ${S}.stock_adjustment_items ai
  JOIN ${S}.product_variants v ON v.id = ai.variant_id
  JOIN ${S}.products p ON p.id = v.product_id`

interface Locked {
  id: string
  status: AdjustmentStatus
  version: number
  warehouse_id: string
  stocktake_id: string | null
  created_by: string
  submitted_by: string | null
}

export function createAdjustmentStore(db: Database): AdjustmentStore {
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

  const exec = (
    t: Transaction,
    sql: string,
    replacements: Record<string, unknown>,
  ) => db.sequelize.query(sql, { replacements, transaction: t })

  const audit = (
    t: Transaction,
    actorId: string,
    id: string,
    action: string,
    oldValues: object | null,
    newValues: object,
  ) =>
    exec(
      t,
      `INSERT INTO ${S}.audit_logs (actor_id, entity_type, entity_id, action, old_values, new_values)
       VALUES (:actorId, 'STOCK_ADJUSTMENT', :id, :action, CAST(:oldValues AS jsonb), CAST(:newValues AS jsonb))`,
      {
        actorId,
        id,
        action,
        oldValues: oldValues && JSON.stringify(oldValues),
        newValues: JSON.stringify(newValues),
      },
    )

  async function detail(
    id: string,
    t?: Transaction,
  ): Promise<AdjustmentDetail | null> {
    const [row] = await select<Adjustment>(
      `${ADJUSTMENT_SELECT} WHERE a.id = :id`,
      { id },
      t,
    )
    if (!row) return null
    const items = await select<AdjustmentItem>(
      `${ITEM_SELECT} WHERE ai.adjustment_id = :id ORDER BY ai.id`,
      { id },
      t,
    )
    const movements = await movementsOfAdjustment(db, id, t)
    return { ...row, items, movements }
  }

  async function mustDetail(id: string, t: Transaction) {
    const d = await detail(id, t)
    if (!d) throw adjustmentErrors.notFound()
    return d
  }

  /** Khóa phiếu và so version (BR-COM: không ghi đè thay đổi của người khác). */
  async function lock(t: Transaction, id: string, version: number) {
    const [row] = await select<Locked>(
      `SELECT id::text AS id, status, version, warehouse_id::text AS warehouse_id,
         stocktake_id::text AS stocktake_id, created_by::text AS created_by, submitted_by::text AS submitted_by
       FROM ${S}.stock_adjustments WHERE id = :id FOR UPDATE`,
      { id },
      t,
    )
    if (!row) throw adjustmentErrors.notFound()
    if (row.version !== version) throw adjustmentErrors.stale()
    return row
  }

  /** Snapshot tồn hiện tại cho từng dòng (do server lấy, không tin số từ client). */
  async function snapshot(
    t: Transaction,
    warehouseId: string,
    items: AdjustmentItemInput[],
  ) {
    const rows = await select<{
      variant_id: string
      sku: string
      variant_type: string
      qty: number
      ver: string
    }>(
      `SELECT v.id::text AS variant_id, v.sku, v.variant_type,
         COALESCE(i.quantity_on_hand, 0) AS qty, COALESCE(i.stock_version, 0)::text AS ver
       FROM ${S}.product_variants v
       LEFT JOIN ${S}.inventory i ON i.variant_id = v.id AND i.warehouse_id = :warehouseId
       WHERE v.id IN (:ids)`,
      { warehouseId, ids: items.map((i) => i.variant_id) },
      t,
    )
    const byId = new Map(rows.map((r) => [r.variant_id, r]))
    const missing = items
      .map((item, index) => ({ item, index }))
      .filter(
        ({ item }) => byId.get(item.variant_id)?.variant_type !== 'PHYSICAL',
      )
      .map(({ index }) => ({
        field: `items.${index}.variant_id`,
        rule: 'physical_variant',
        message: 'SKU không tồn tại hoặc không phải biến thể vật lý.',
      }))
    if (missing.length) throw adjustmentErrors.invalidItems(missing)
    const lines = items.map((item, index) => {
      const s = byId.get(item.variant_id)!
      return { ...item, index, sku: s.sku, quantity: s.qty, version: s.ver }
    })
    assertNonNegative(lines)
    return lines
  }

  async function writeItems(
    t: Transaction,
    adjustmentId: string,
    lines: Awaited<ReturnType<typeof snapshot>>,
    stocktakeItems: Map<string, string> | null = null,
  ) {
    for (const line of lines)
      await exec(
        t,
        `INSERT INTO ${S}.stock_adjustment_items
           (adjustment_id, variant_id, stocktake_item_id, delta, snapshot_qty,
            snapshot_stock_version, snapshot_at, note)
         VALUES (:adjustmentId, :variantId, :stocktakeItemId, :delta, :qty, :ver, now(), :note)`,
        {
          adjustmentId,
          variantId: line.variant_id,
          stocktakeItemId: stocktakeItems?.get(line.variant_id) ?? null,
          delta: line.delta,
          qty: line.quantity,
          ver: line.version,
          note: line.note,
        },
      )
  }

  /**
   * Đề xuất lập từ phiếu kiểm kê: phiếu phải APPROVED, cùng kho, chưa có đề xuất khác đang xử lý
   * hoặc đã duyệt. Mỗi dòng phải là SKU có chênh lệch trong phiếu, delta đúng bằng chênh lệch,
   * và tồn chưa thay đổi kể từ mốc snapshot kiểm kê. Trả về variant_id → stocktake_item_id.
   */
  async function stocktakeItemsFor(
    t: Transaction,
    stocktakeId: string,
    warehouseId: string,
    lines: Awaited<ReturnType<typeof snapshot>>,
    adjustmentId: string | null,
  ) {
    const fail = (field: string, rule: string, message: string) =>
      new HttpError(422, message, 'VALIDATION_ERROR', [
        { field, rule, message },
      ])
    const [stocktake] = await select<{ status: string; warehouse_id: string }>(
      `SELECT status, warehouse_id::text AS warehouse_id FROM ${S}.stocktakes
       WHERE id = :stocktakeId FOR SHARE`,
      { stocktakeId },
      t,
    )
    if (!stocktake)
      throw fail('stocktake_id', 'exists', 'Phiếu kiểm kê không tồn tại.')
    if (stocktake.warehouse_id !== warehouseId)
      throw fail(
        'stocktake_id',
        'same_warehouse',
        'Phiếu kiểm kê phải cùng kho với đề xuất điều chỉnh.',
      )
    if (stocktake.status !== 'APPROVED')
      throw fail(
        'stocktake_id',
        'approved',
        'Chỉ được lập đề xuất từ phiếu kiểm kê đã duyệt.',
      )
    const [other] = await select<{ adjustment_code: string }>(
      `SELECT adjustment_code FROM ${S}.stock_adjustments
       WHERE stocktake_id = :stocktakeId
         AND status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED')
         AND id IS DISTINCT FROM CAST(:adjustmentId AS bigint)
       LIMIT 1`,
      { stocktakeId, adjustmentId },
      t,
    )
    if (other)
      throw new HttpError(
        409,
        `Phiếu kiểm kê đã có đề xuất điều chỉnh ${other.adjustment_code}; hủy hoặc từ chối đề xuất đó trước khi lập đề xuất mới.`,
        'CONFLICT',
      )
    const rows = await select<{
      id: string
      variant_id: string
      discrepancy: number | null
      ver: string
    }>(
      `SELECT id::text AS id, variant_id::text AS variant_id,
         (counted_qty - snapshot_qty) AS discrepancy, snapshot_stock_version::text AS ver
       FROM ${S}.stocktake_items WHERE stocktake_id = :stocktakeId`,
      { stocktakeId },
      t,
    )
    const byVariant = new Map(rows.map((r) => [r.variant_id, r]))
    const details = lines.flatMap((line) => {
      const row = byVariant.get(line.variant_id)
      if (!row || !row.discrepancy)
        return [
          {
            field: `items.${line.index}.variant_id`,
            rule: 'stocktake_discrepancy',
            message: `SKU ${line.sku} không có chênh lệch trong phiếu kiểm kê.`,
          },
        ]
      if (row.discrepancy !== line.delta)
        return [
          {
            field: `items.${line.index}.delta`,
            rule: 'stocktake_discrepancy',
            message: `Số điều chỉnh của SKU ${line.sku} phải bằng chênh lệch kiểm kê (${row.discrepancy > 0 ? '+' : ''}${row.discrepancy}).`,
          },
        ]
      return []
    })
    if (details.length) throw adjustmentErrors.invalidItems(details)
    const changed = lines
      .filter((l) => byVariant.get(l.variant_id)!.ver !== l.version)
      .map((l) => l.sku)
    if (changed.length)
      throw adjustmentErrors.snapshotChanged(
        changed,
        'Tồn đã biến động sau kiểm kê nên chênh lệch không còn đúng; hãy lập phiếu kiểm kê mới.',
      )
    return new Map(
      lines.map((l) => [l.variant_id, byVariant.get(l.variant_id)!.id]),
    )
  }

  /** SKU có tồn đã thay đổi so với snapshot lúc lập. */
  async function changedSkus(t: Transaction, id: string, warehouseId: string) {
    const rows = await select<{ sku: string }>(
      `SELECT v.sku
       FROM ${S}.stock_adjustment_items ai
       JOIN ${S}.product_variants v ON v.id = ai.variant_id
       LEFT JOIN ${S}.inventory i ON i.variant_id = ai.variant_id AND i.warehouse_id = :warehouseId
       WHERE ai.adjustment_id = :id
         AND COALESCE(i.stock_version, 0) <> ai.snapshot_stock_version
       ORDER BY ai.id`,
      { id, warehouseId },
      t,
    )
    return rows.map((r) => r.sku)
  }

  const summary = (d: AdjustmentDetail) => ({
    status: d.status,
    reason_code: d.reason_code,
    reason: d.reason,
    items: d.items.map((i) => ({
      variant_id: i.variant_id,
      delta: i.delta,
      snapshot_qty: i.snapshot_qty,
      note: i.note,
    })),
  })

  return {
    async list({ warehouse_id, allowed_warehouse_ids, status, page, limit }) {
      const where: string[] = []
      const params: Record<string, unknown> = {
        limit,
        offset: (page - 1) * limit,
      }
      if (warehouse_id) {
        where.push(`a.warehouse_id = :warehouseId`)
        params.warehouseId = warehouse_id
      }
      if (allowed_warehouse_ids?.length) {
        where.push(`a.warehouse_id IN (:allowedWarehouseIds)`)
        params.allowedWarehouseIds = allowed_warehouse_ids
      }
      if (status) {
        where.push(`a.status = :status`)
        params.status = status
      }
      const filter = where.length ? `WHERE ${where.join(' AND ')}` : ''
      const rows = await select<Adjustment & { total: string }>(
        `${ADJUSTMENT_SELECT.replace('SELECT', 'SELECT count(*) OVER () AS total,')}
         ${filter} ORDER BY a.id DESC LIMIT :limit OFFSET :offset`,
        params,
      )
      let total = Number(rows[0]?.total ?? 0)
      if (rows.length === 0 && page > 1) {
        const [count] = await select<{ total: string }>(
          `SELECT count(*) AS total FROM ${S}.stock_adjustments a ${filter}`,
          params,
        )
        total = Number(count?.total ?? 0)
      }
      return {
        rows: rows.map(({ total: _total, ...row }) => row as Adjustment),
        total,
      }
    },

    get: (id) => detail(id),

    create(input, actorId) {
      return db.sequelize.transaction(async (t) => {
        const [warehouse] = await select<{ status: string }>(
          `SELECT status FROM ${S}.warehouses WHERE id = :id FOR SHARE`,
          { id: input.warehouse_id },
          t,
        )
        if (!warehouse || warehouse.status !== 'ACTIVE')
          throw new HttpError(
            422,
            warehouse
              ? 'Chỉ được chọn kho đang hoạt động.'
              : 'Kho điều chỉnh không tồn tại.',
            'VALIDATION_ERROR',
            [
              {
                field: 'warehouse_id',
                rule: warehouse ? 'active' : 'exists',
                message: warehouse
                  ? 'Chỉ được chọn kho đang hoạt động.'
                  : 'Kho điều chỉnh không tồn tại.',
              },
            ],
          )
        const lines = await snapshot(t, input.warehouse_id, input.items)
        const stocktakeItems = input.stocktake_id
          ? await stocktakeItemsFor(
              t,
              input.stocktake_id,
              input.warehouse_id,
              lines,
              null,
            )
          : null

        // Cấp mã DC-YYYY-NNN tuần tự theo năm; khóa để hai người tạo cùng lúc không trùng số.
        const year = codeYear()
        await exec(
          t,
          `SELECT pg_advisory_xact_lock(hashtext('stock_adjustments.code'))`,
          {},
        )
        const [seq] = await select<{ next: number }>(
          `SELECT (COALESCE(max(substring(adjustment_code FROM '^DC-[0-9]{4}-([0-9]+)$')::int), 0) + 1)::int AS next
           FROM ${S}.stock_adjustments WHERE adjustment_code LIKE :prefix`,
          { prefix: `DC-${year}-%` },
          t,
        )
        const [created] = await select<{ id: string }>(
          `INSERT INTO ${S}.stock_adjustments
             (adjustment_code, warehouse_id, stocktake_id, reason_code, reason, created_by)
           VALUES (:code, :warehouseId, :stocktakeId, :reasonCode, :reason, :actorId)
           RETURNING id::text AS id`,
          {
            code: formatCode(year, seq?.next ?? 1),
            warehouseId: input.warehouse_id,
            stocktakeId: input.stocktake_id,
            reasonCode: input.reason_code,
            reason: input.reason,
            actorId,
          },
          t,
        )
        if (!created) throw new Error('Adjustment insert returned no row.')
        await writeItems(t, created.id, lines, stocktakeItems)
        const result = await mustDetail(created.id, t)
        await audit(t, actorId, created.id, 'CREATE', null, summary(result))
        return result
      })
    },

    update(id, input, actorId) {
      return db.sequelize.transaction(async (t) => {
        const current = await lock(t, id, input.version)
        assertAction('edit', current.status)
        const before = await mustDetail(id, t)
        if (input.items) {
          const lines = await snapshot(t, current.warehouse_id, input.items)
          const stocktakeItems = current.stocktake_id
            ? await stocktakeItemsFor(
                t,
                current.stocktake_id,
                current.warehouse_id,
                lines,
                id,
              )
            : null
          await exec(
            t,
            `DELETE FROM ${S}.stock_adjustment_items WHERE adjustment_id = :id`,
            { id },
          )
          await writeItems(t, id, lines, stocktakeItems)
        }
        await exec(
          t,
          `UPDATE ${S}.stock_adjustments SET
             reason_code = COALESCE(:reasonCode, reason_code),
             reason = COALESCE(:reason, reason),
             version = version + 1
           WHERE id = :id`,
          {
            id,
            reasonCode: input.reason_code ?? null,
            reason: input.reason ?? null,
          },
        )
        const result = await mustDetail(id, t)
        await audit(t, actorId, id, 'UPDATE', summary(before), summary(result))
        return result
      })
    },

    submit(id, version, actorId) {
      return db.sequelize.transaction(async (t) => {
        const current = await lock(t, id, version)
        assertAction('submit', current.status)
        const before = await mustDetail(id, t)
        if (before.items.length === 0)
          throw adjustmentErrors.invalidItems([
            {
              field: 'items',
              rule: 'min',
              message: 'Đề xuất phải có ít nhất một dòng SKU điều chỉnh.',
            },
          ])
        const changed = await changedSkus(t, id, current.warehouse_id)
        if (changed.length)
          throw adjustmentErrors.snapshotChanged(
            changed,
            'Hãy lưu lại bản nháp để cập nhật số tồn lúc lập rồi gửi duyệt.',
          )
        await exec(
          t,
          `UPDATE ${S}.stock_adjustments SET status = 'PENDING_APPROVAL',
             submitted_by = :actorId, submitted_at = now(), version = version + 1
           WHERE id = :id`,
          { id, actorId },
        )
        const result = await mustDetail(id, t)
        await audit(
          t,
          actorId,
          id,
          'SUBMIT',
          { status: before.status },
          {
            status: result.status,
          },
        )
        return result
      })
    },

    review(id, { version, decision, review_note }, actorId) {
      return db.sequelize.transaction(async (t) => {
        const current = await lock(t, id, version)
        assertAction('review', current.status)
        assertNotSelfReview(current, actorId)

        if (decision === 'APPROVED') {
          const items = await select<{
            id: string
            variant_id: string
            sku: string
            delta: number
            snapshot_stock_version: string
            note: string | null
          }>(
            `SELECT ai.id::text AS id, ai.variant_id::text AS variant_id, v.sku, ai.delta,
               ai.snapshot_stock_version::text AS snapshot_stock_version, ai.note
             FROM ${S}.stock_adjustment_items ai
             JOIN ${S}.product_variants v ON v.id = ai.variant_id
             WHERE ai.adjustment_id = :id ORDER BY ai.variant_id`,
            { id },
            t,
          )
          const ids = items.map((i) => i.variant_id)
          const warehouseId = current.warehouse_id
          // Cặp kho–SKU chưa có dòng tồn: tạo dòng 0 để khóa và cập nhật như dòng thường.
          await exec(
            t,
            `INSERT INTO ${S}.inventory (warehouse_id, variant_id)
             SELECT :warehouseId, unnest(ARRAY[:ids]::bigint[])
             ON CONFLICT (warehouse_id, variant_id) DO NOTHING`,
            { warehouseId, ids },
          )
          // Khóa theo thứ tự variant_id để hai giao dịch không chờ nhau vòng tròn.
          const stock = await select<{
            id: string
            variant_id: string
            qty: number
            ver: string
          }>(
            `SELECT id::text AS id, variant_id::text AS variant_id,
               quantity_on_hand AS qty, stock_version::text AS ver
             FROM ${S}.inventory
             WHERE warehouse_id = :warehouseId AND variant_id IN (:ids)
             ORDER BY variant_id FOR UPDATE`,
            { warehouseId, ids },
            t,
          )
          const byVariant = new Map(stock.map((s) => [s.variant_id, s]))
          const changed = items
            .filter(
              (i) =>
                byVariant.get(i.variant_id)?.ver !== i.snapshot_stock_version,
            )
            .map((i) => i.sku)
          if (changed.length)
            throw adjustmentErrors.snapshotChanged(
              changed,
              'Không thể duyệt; hãy từ chối để người lập tạo đề xuất mới theo số tồn hiện tại.',
            )
          assertNonNegative(
            items.map((i, index) => ({
              index,
              sku: i.sku,
              delta: i.delta,
              quantity: byVariant.get(i.variant_id)!.qty,
            })),
          )
          for (const item of items) {
            const row = byVariant.get(item.variant_id)!
            const [updated] = await select<{ after: number; ver: string }>(
              `UPDATE ${S}.inventory
               SET quantity_on_hand = quantity_on_hand + :delta, stock_version = stock_version + 1
               WHERE id = :id
               RETURNING quantity_on_hand AS after, stock_version::text AS ver`,
              { id: row.id, delta: item.delta },
              t,
            )
            await exec(
              t,
              `INSERT INTO ${S}.stock_movements
                 (warehouse_id, variant_id, movement_type, quantity_change, quantity_before,
                  quantity_after, adjustment_item_id, stock_version, note, created_by)
               VALUES (:warehouseId, :variantId, 'ADJUSTMENT', :delta, :before, :after,
                  :itemId, :ver, :note, :actorId)`,
              {
                warehouseId,
                variantId: item.variant_id,
                delta: item.delta,
                before: row.qty,
                after: updated!.after,
                itemId: item.id,
                ver: updated!.ver,
                note: item.note,
                actorId,
              },
            )
          }
        }

        await exec(
          t,
          `UPDATE ${S}.stock_adjustments SET status = :decision,
             reviewed_by = :actorId, reviewed_at = now(), review_note = :note,
             version = version + 1
           WHERE id = :id`,
          { id, decision, actorId, note: review_note },
        )
        const result = await mustDetail(id, t)
        await audit(
          t,
          actorId,
          id,
          decision === 'APPROVED' ? 'APPROVE' : 'REJECT',
          { status: current.status },
          { status: result.status, review_note },
        )
        return result
      })
    },

    cancel(id, { version, reason }, actorId) {
      return db.sequelize.transaction(async (t) => {
        const current = await lock(t, id, version)
        assertAction('cancel', current.status)
        await exec(
          t,
          `UPDATE ${S}.stock_adjustments SET status = 'CANCELLED',
             cancelled_by = :actorId, cancelled_at = now(), cancellation_reason = :reason,
             version = version + 1
           WHERE id = :id`,
          { id, actorId, reason },
        )
        const result = await mustDetail(id, t)
        await audit(
          t,
          actorId,
          id,
          'CANCEL',
          { status: current.status },
          {
            status: result.status,
            cancellation_reason: reason,
          },
        )
        return result
      })
    },
  }
}
