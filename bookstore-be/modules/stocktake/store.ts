// Phiếu kiểm kê (API-033…038, 046, 047) trên PostgreSQL.
// Server tự lấy snapshot tồn và stock_version khi thêm dòng; kiểm kê không đổi tồn kho.
// Mọi thao tác ghi chạy trong một transaction: khóa phiếu (FOR UPDATE), so version, ghi phiếu + audit_logs.
import { QueryTypes, type Transaction } from 'sequelize'
import type { Database } from '../../config/database.js'
import { DATABASE_SCHEMA } from '../../config/database.js'
import { HttpError } from '../../config/lib/errors.js'
import { codeYear } from '../stock-adjustment/rules.js'
import {
  assertAction,
  assertAllCounted,
  assertNotSelfReview,
  formatStocktakeCode,
  stocktakeErrors,
} from './rules.js'
import type {
  CountInput,
  LinkedAdjustment,
  Stocktake,
  StocktakeCreateInput,
  StocktakeDetail,
  StocktakeItem,
  StocktakeListQuery,
  StocktakeScope,
  StocktakeStatus,
  StocktakeUpdateInput,
} from './types.js'

export interface StocktakeStore {
  list(query: StocktakeListQuery): Promise<{ rows: Stocktake[]; total: number }>
  get(
    id: string,
    options?: { discrepanciesOnly?: boolean },
  ): Promise<StocktakeDetail | null>
  create(input: StocktakeCreateInput, actorId: string): Promise<StocktakeDetail>
  update(
    id: string,
    input: StocktakeUpdateInput,
    actorId: string,
  ): Promise<StocktakeDetail>
  counts(
    id: string,
    input: { version: number; items: CountInput[] },
    actorId: string,
  ): Promise<StocktakeDetail>
  submit(id: string, version: number, actorId: string): Promise<StocktakeDetail>
  review(
    id: string,
    input: {
      version: number
      decision: 'APPROVED' | 'REJECTED'
      review_note: string | null
    },
    actorId: string,
  ): Promise<StocktakeDetail>
  cancel(
    id: string,
    input: { version: number; reason: string },
    actorId: string,
  ): Promise<StocktakeDetail>
}

const S = DATABASE_SCHEMA
const ISO = `'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'`
const ts = (col: string) => `to_char(${col} AT TIME ZONE 'UTC', ${ISO})`

const STOCKTAKE_SELECT = `
  SELECT s.id::text AS id, s.stocktake_code, s.warehouse_id::text AS warehouse_id,
    s.scope, s.status, ${ts('s.snapshot_at')} AS snapshot_at, s.note,
    s.created_by::text AS created_by,
    s.submitted_by::text AS submitted_by, ${ts('s.submitted_at')} AS submitted_at,
    s.reviewed_by::text AS reviewed_by, ${ts('s.reviewed_at')} AS reviewed_at,
    s.review_note,
    s.cancelled_by::text AS cancelled_by, ${ts('s.cancelled_at')} AS cancelled_at,
    s.cancellation_reason, s.version,
    ${ts('s.created_at')} AS created_at, ${ts('s.updated_at')} AS updated_at,
    w.code AS warehouse_code, w.name AS warehouse_name,
    cu.display_name AS created_by_name, su.display_name AS submitted_by_name,
    ru.display_name AS reviewed_by_name, xu.display_name AS cancelled_by_name,
    c.item_count, c.counted_count, c.discrepancy_count, c.shortage_count, c.surplus_count
  FROM ${S}.stocktakes s
  JOIN ${S}.warehouses w ON w.id = s.warehouse_id
  JOIN ${S}.users cu ON cu.id = s.created_by
  LEFT JOIN ${S}.users su ON su.id = s.submitted_by
  LEFT JOIN ${S}.users ru ON ru.id = s.reviewed_by
  LEFT JOIN ${S}.users xu ON xu.id = s.cancelled_by
  CROSS JOIN LATERAL (
    SELECT count(*)::int AS item_count,
      (count(*) FILTER (WHERE counted_qty IS NOT NULL))::int AS counted_count,
      (count(*) FILTER (WHERE counted_qty <> snapshot_qty))::int AS discrepancy_count,
      (count(*) FILTER (WHERE counted_qty < snapshot_qty))::int AS shortage_count,
      (count(*) FILTER (WHERE counted_qty > snapshot_qty))::int AS surplus_count
    FROM ${S}.stocktake_items WHERE stocktake_id = s.id
  ) c`

const ITEM_SELECT = `
  SELECT si.id::text AS id, si.stocktake_id::text AS stocktake_id,
    si.variant_id::text AS variant_id, si.snapshot_qty, si.counted_qty,
    si.snapshot_stock_version::text AS snapshot_stock_version,
    si.counted_by::text AS counted_by, ${ts('si.counted_at')} AS counted_at, si.note,
    ${ts('si.created_at')} AS created_at, ${ts('si.updated_at')} AS updated_at,
    (si.counted_qty - si.snapshot_qty) AS discrepancy_qty,
    v.sku, p.title, v.format, cb.display_name AS counted_by_name
  FROM ${S}.stocktake_items si
  JOIN ${S}.product_variants v ON v.id = si.variant_id
  JOIN ${S}.products p ON p.id = v.product_id
  LEFT JOIN ${S}.users cb ON cb.id = si.counted_by`

interface Locked {
  id: string
  status: StocktakeStatus
  scope: StocktakeScope
  version: number
  warehouse_id: string
  created_by: string
  submitted_by: string | null
}

interface SnapshotRow {
  variant_id: string
  sku: string
  qty: number
  ver: string
}

const validation = (field: string, rule: string, message: string) =>
  new HttpError(422, message, 'VALIDATION_ERROR', [{ field, rule, message }])

export function createStocktakeStore(db: Database): StocktakeStore {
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
       VALUES (:actorId, 'STOCKTAKE', :id, :action, CAST(:oldValues AS jsonb), CAST(:newValues AS jsonb))`,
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
    discrepanciesOnly = false,
    t?: Transaction,
  ): Promise<StocktakeDetail | null> {
    const [row] = await select<Stocktake>(
      `${STOCKTAKE_SELECT} WHERE s.id = :id`,
      { id },
      t,
    )
    if (!row) return null
    const items = await select<StocktakeItem>(
      `${ITEM_SELECT} WHERE si.stocktake_id = :id
       ${discrepanciesOnly ? 'AND si.counted_qty <> si.snapshot_qty' : ''}
       ORDER BY v.sku, si.id`,
      { id },
      t,
    )
    const adjustments = await select<LinkedAdjustment>(
      `SELECT id::text AS id, adjustment_code, status
       FROM ${S}.stock_adjustments WHERE stocktake_id = :id ORDER BY id`,
      { id },
      t,
    )
    return { ...row, items, adjustments }
  }

  async function mustDetail(id: string, t: Transaction) {
    const d = await detail(id, false, t)
    if (!d) throw stocktakeErrors.notFound()
    return d
  }

  async function lock(t: Transaction, id: string, version: number) {
    const [row] = await select<Locked>(
      `SELECT id::text AS id, status, scope, version, warehouse_id::text AS warehouse_id,
         created_by::text AS created_by, submitted_by::text AS submitted_by
       FROM ${S}.stocktakes WHERE id = :id FOR UPDATE`,
      { id },
      t,
    )
    if (!row) throw stocktakeErrors.notFound()
    if (row.version !== version) throw stocktakeErrors.stale()
    return row
  }

  /**
   * Snapshot tồn hiện tại cho các SKU cần kiểm.
   * FULL: mọi SKU vật lý đang có dòng tồn tại kho. PARTIAL: đúng các SKU đã chọn (chưa có dòng tồn = 0).
   */
  async function snapshot(
    t: Transaction,
    warehouseId: string,
    scope: StocktakeScope,
    variantIds: string[] | null,
  ): Promise<SnapshotRow[]> {
    if (scope === 'FULL') {
      const rows = await select<SnapshotRow>(
        `SELECT v.id::text AS variant_id, v.sku, i.quantity_on_hand AS qty,
           i.stock_version::text AS ver
         FROM ${S}.inventory i
         JOIN ${S}.product_variants v ON v.id = i.variant_id AND v.variant_type = 'PHYSICAL'
         WHERE i.warehouse_id = :warehouseId
         ORDER BY v.id`,
        { warehouseId },
        t,
      )
      if (rows.length === 0)
        throw validation(
          'scope',
          'not_empty',
          'Kho chưa có SKU nào trong tồn kho để kiểm kê toàn kho.',
        )
      return rows
    }
    const ids = variantIds ?? []
    const rows = await select<SnapshotRow & { variant_type: string }>(
      `SELECT v.id::text AS variant_id, v.sku, v.variant_type,
         COALESCE(i.quantity_on_hand, 0) AS qty, COALESCE(i.stock_version, 0)::text AS ver
       FROM ${S}.product_variants v
       LEFT JOIN ${S}.inventory i ON i.variant_id = v.id AND i.warehouse_id = :warehouseId
       WHERE v.id IN (:ids)`,
      { warehouseId, ids },
      t,
    )
    const byId = new Map(rows.map((r) => [r.variant_id, r]))
    const invalid = ids
      .map((vid, index) => ({ vid, index }))
      .filter(({ vid }) => byId.get(vid)?.variant_type !== 'PHYSICAL')
      .map(({ index }) => ({
        field: `variant_ids.${index}`,
        rule: 'physical_variant',
        message: 'SKU không tồn tại hoặc không phải biến thể vật lý.',
      }))
    if (invalid.length)
      throw stocktakeErrors.invalid(invalid, 'Danh sách SKU không hợp lệ.')
    return ids.map((vid) => {
      const { variant_id, sku, qty, ver } = byId.get(vid)!
      return { variant_id, sku, qty, ver }
    })
  }

  async function insertItems(
    t: Transaction,
    stocktakeId: string,
    rows: SnapshotRow[],
  ) {
    if (rows.length === 0) return
    await exec(
      t,
      `INSERT INTO ${S}.stocktake_items (stocktake_id, variant_id, snapshot_qty, snapshot_stock_version)
       SELECT :stocktakeId, x.variant_id, x.qty, x.ver
       FROM unnest(ARRAY[:variantIds]::bigint[], ARRAY[:qtys]::int[], ARRAY[:vers]::bigint[])
         AS x(variant_id, qty, ver)`,
      {
        stocktakeId,
        variantIds: rows.map((r) => r.variant_id),
        qtys: rows.map((r) => r.qty),
        vers: rows.map((r) => r.ver),
      },
    )
  }

  /** SKU có tồn đã thay đổi so với snapshot của phiếu. */
  async function changedSkus(t: Transaction, id: string, warehouseId: string) {
    const rows = await select<{ sku: string }>(
      `SELECT v.sku
       FROM ${S}.stocktake_items si
       JOIN ${S}.product_variants v ON v.id = si.variant_id
       LEFT JOIN ${S}.inventory i ON i.variant_id = si.variant_id AND i.warehouse_id = :warehouseId
       WHERE si.stocktake_id = :id
         AND COALESCE(i.stock_version, 0) <> si.snapshot_stock_version
       ORDER BY v.sku`,
      { id, warehouseId },
      t,
    )
    return rows.map((r) => r.sku)
  }

  async function assertActiveWarehouse(t: Transaction, warehouseId: string) {
    const [warehouse] = await select<{ status: string }>(
      `SELECT status FROM ${S}.warehouses WHERE id = :id FOR SHARE`,
      { id: warehouseId },
      t,
    )
    if (!warehouse)
      throw validation('warehouse_id', 'exists', 'Kho kiểm kê không tồn tại.')
    if (warehouse.status !== 'ACTIVE')
      throw validation(
        'warehouse_id',
        'active',
        'Chỉ được kiểm kê kho đang hoạt động.',
      )
  }

  const bump = (t: Transaction, id: string) =>
    exec(t, `UPDATE ${S}.stocktakes SET version = version + 1 WHERE id = :id`, {
      id,
    })

  const summary = (d: StocktakeDetail) => ({
    status: d.status,
    scope: d.scope,
    note: d.note,
    item_count: d.item_count,
    counted_count: d.counted_count,
  })

  return {
    async list({ warehouse_id, allowed_warehouse_ids, status, page, limit }) {
      const where: string[] = []
      const params: Record<string, unknown> = {
        limit,
        offset: (page - 1) * limit,
      }
      if (warehouse_id) {
        where.push(`s.warehouse_id = :warehouseId`)
        params.warehouseId = warehouse_id
      }
      if (allowed_warehouse_ids?.length) {
        where.push(`s.warehouse_id IN (:allowedWarehouseIds)`)
        params.allowedWarehouseIds = allowed_warehouse_ids
      }
      if (status) {
        where.push(`s.status = :status`)
        params.status = status
      }
      const filter = where.length ? `WHERE ${where.join(' AND ')}` : ''
      const rows = await select<Stocktake & { total: string }>(
        `${STOCKTAKE_SELECT.replace('SELECT', 'SELECT count(*) OVER () AS total,')}
         ${filter} ORDER BY s.id DESC LIMIT :limit OFFSET :offset`,
        params,
      )
      let total = Number(rows[0]?.total ?? 0)
      if (rows.length === 0 && page > 1) {
        const [count] = await select<{ total: string }>(
          `SELECT count(*) AS total FROM ${S}.stocktakes s ${filter}`,
          params,
        )
        total = Number(count?.total ?? 0)
      }
      return {
        rows: rows.map(({ total: _total, ...row }) => row as Stocktake),
        total,
      }
    },

    get: (id, options) => detail(id, options?.discrepanciesOnly ?? false),

    create(input, actorId) {
      return db.sequelize.transaction(async (t) => {
        await assertActiveWarehouse(t, input.warehouse_id)
        const rows = await snapshot(
          t,
          input.warehouse_id,
          input.scope,
          input.variant_ids,
        )
        // Cấp mã KK-YYYY-NNN tuần tự theo năm; khóa để hai người tạo cùng lúc không trùng số.
        const year = codeYear()
        await exec(
          t,
          `SELECT pg_advisory_xact_lock(hashtext('stocktakes.code'))`,
          {},
        )
        const [seq] = await select<{ next: number }>(
          `SELECT (COALESCE(max(substring(stocktake_code FROM '^KK-[0-9]{4}-([0-9]+)$')::int), 0) + 1)::int AS next
           FROM ${S}.stocktakes WHERE stocktake_code LIKE :prefix`,
          { prefix: `KK-${year}-%` },
          t,
        )
        const [created] = await select<{ id: string }>(
          `INSERT INTO ${S}.stocktakes (stocktake_code, warehouse_id, scope, snapshot_at, note, created_by)
           VALUES (:code, :warehouseId, :scope, now(), :note, :actorId)
           RETURNING id::text AS id`,
          {
            code: formatStocktakeCode(year, seq?.next ?? 1),
            warehouseId: input.warehouse_id,
            scope: input.scope,
            note: input.note,
            actorId,
          },
          t,
        )
        if (!created) throw new Error('Stocktake insert returned no row.')
        await insertItems(t, created.id, rows)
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
        const scope = input.scope ?? current.scope
        const scopeChanged = scope !== current.scope

        if (scopeChanged) {
          // Đổi phạm vi: làm mới snapshot và bỏ toàn bộ số đã đếm (API-046).
          if (scope === 'PARTIAL' && !input.variant_ids)
            throw validation(
              'variant_ids',
              'required',
              'Kiểm kê theo SKU cần chọn ít nhất một SKU.',
            )
          const rows = await snapshot(
            t,
            current.warehouse_id,
            scope,
            input.variant_ids ?? null,
          )
          await exec(
            t,
            `DELETE FROM ${S}.stocktake_items WHERE stocktake_id = :id`,
            { id },
          )
          await insertItems(t, id, rows)
          await exec(
            t,
            `UPDATE ${S}.stocktakes SET scope = :scope, snapshot_at = now() WHERE id = :id`,
            { id, scope },
          )
        } else if (input.variant_ids) {
          if (scope === 'FULL')
            throw validation(
              'variant_ids',
              'full_scope',
              'Kiểm kê toàn kho không chọn SKU; hệ thống lấy toàn bộ SKU của kho.',
            )
          if (input.variant_ids.length === 0)
            throw validation(
              'variant_ids',
              'min',
              'Kiểm kê theo SKU cần chọn ít nhất một SKU.',
            )
          // Cùng phạm vi PARTIAL: giữ nguyên dòng cũ (không âm thầm thay snapshot đã đếm),
          // thêm dòng mới với snapshot hiện tại, bỏ dòng không còn chọn.
          const keep = new Set(before.items.map((i) => i.variant_id))
          const added = input.variant_ids.filter((v) => !keep.has(v))
          await exec(
            t,
            `DELETE FROM ${S}.stocktake_items
             WHERE stocktake_id = :id AND NOT (variant_id = ANY(ARRAY[:ids]::bigint[]))`,
            { id, ids: input.variant_ids },
          )
          if (added.length)
            await insertItems(
              t,
              id,
              await snapshot(t, current.warehouse_id, 'PARTIAL', added),
            )
        }
        if (input.note !== undefined)
          await exec(
            t,
            `UPDATE ${S}.stocktakes SET note = :note WHERE id = :id`,
            {
              id,
              note: input.note,
            },
          )
        await bump(t, id)
        const result = await mustDetail(id, t)
        await audit(t, actorId, id, 'UPDATE', summary(before), summary(result))
        return result
      })
    },

    counts(id, { version, items }, actorId) {
      return db.sequelize.transaction(async (t) => {
        const current = await lock(t, id, version)
        assertAction('count', current.status)
        const existing = await select<{ variant_id: string }>(
          `SELECT variant_id::text AS variant_id FROM ${S}.stocktake_items WHERE stocktake_id = :id`,
          { id },
          t,
        )
        const inStocktake = new Set(existing.map((r) => r.variant_id))
        const unknown = items
          .map((item, index) => ({ item, index }))
          .filter(({ item }) => !inStocktake.has(item.variant_id))
          .map(({ index }) => ({
            field: `items.${index}.variant_id`,
            rule: 'in_stocktake',
            message: 'SKU không thuộc phiếu kiểm kê này.',
          }))
        if (unknown.length)
          throw stocktakeErrors.invalid(
            unknown,
            'Có SKU không thuộc phiếu kiểm kê này.',
          )
        for (const item of items)
          // Chỉ ghi người/thời điểm đếm khi số đếm thực sự thay đổi.
          await exec(
            t,
            `UPDATE ${S}.stocktake_items SET
               counted_by = CASE
                 WHEN CAST(:qty AS int) IS NULL THEN NULL
                 WHEN counted_qty IS NOT DISTINCT FROM CAST(:qty AS int) THEN counted_by
                 ELSE CAST(:actorId AS bigint) END,
               counted_at = CASE
                 WHEN CAST(:qty AS int) IS NULL THEN NULL
                 WHEN counted_qty IS NOT DISTINCT FROM CAST(:qty AS int) THEN counted_at
                 ELSE now() END,
               counted_qty = CAST(:qty AS int),
               note = CASE WHEN :setNote THEN CAST(:note AS text) ELSE note END
             WHERE stocktake_id = :id AND variant_id = :variantId`,
            {
              id,
              variantId: item.variant_id,
              qty: item.counted_qty,
              actorId,
              setNote: item.note !== undefined,
              note: item.note ?? null,
            },
          )
        await bump(t, id)
        const result = await mustDetail(id, t)
        await audit(t, actorId, id, 'COUNT', null, {
          items: items.map((i) => ({
            variant_id: i.variant_id,
            counted_qty: i.counted_qty,
          })),
        })
        return result
      })
    },

    submit(id, version, actorId) {
      return db.sequelize.transaction(async (t) => {
        const current = await lock(t, id, version)
        assertAction('submit', current.status)
        const before = await mustDetail(id, t)
        assertAllCounted(before.items)
        const changed = await changedSkus(t, id, current.warehouse_id)
        if (changed.length)
          throw stocktakeErrors.snapshotChanged(
            changed,
            current.scope === 'PARTIAL'
              ? 'Hãy xóa SKU đó khỏi phiếu rồi thêm lại để lấy tồn mới và đếm lại.'
              : 'Hãy hủy phiếu và lập phiếu kiểm kê mới.',
          )
        await exec(
          t,
          `UPDATE ${S}.stocktakes SET status = 'PENDING_APPROVAL',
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
          const changed = await changedSkus(t, id, current.warehouse_id)
          if (changed.length)
            throw stocktakeErrors.snapshotChanged(
              changed,
              'Không thể duyệt; hãy từ chối để lập phiếu kiểm kê mới.',
            )
        }
        await exec(
          t,
          `UPDATE ${S}.stocktakes SET status = :decision,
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
          `UPDATE ${S}.stocktakes SET status = 'CANCELLED',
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
