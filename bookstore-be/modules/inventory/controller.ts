// API tồn kho API-031 (GET /inventory) và API-032 (GET /warehouses/:warehouseId/inventory/:variantId).
// Chưa chia vai trò: mọi người đã đăng nhập đều xem được; khi có vai trò, lọc theo kho được phân công.
import { Router } from 'express'
import { z } from 'zod'
import { HttpError } from '../../config/lib/errors.js'
import { requireAuth } from '../auth/middleware.js'
import {
  allowedScopeIds,
  assertScopeAccess,
  INVENTORY_VIEW_ROLES,
} from '../auth/rbac.js'
import type { InventoryStore } from './store.js'

const ID_PATTERN = /^[1-9][0-9]{0,17}$/
const id = z.string().regex(ID_PATTERN, 'Mã định danh không hợp lệ.')

const listQuery = z
  .object({
    warehouse_id: id.optional(),
    variant_id: id.optional(),
    keyword: z
      .string()
      .trim()
      .max(100)
      .optional()
      .transform((v) => v || undefined),
    format: z
      .string()
      .trim()
      .max(30)
      .optional()
      .transform((v) => v || undefined),
    low_stock: z
      .enum(['true', 'false'], { error: 'low_stock phải là true hoặc false.' })
      .optional()
      .transform((v) => (v === undefined ? undefined : v === 'true')),
    page: z.coerce.number().int().min(1).max(100000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict()

const notFound = () =>
  new HttpError(404, 'Không tìm thấy tồn kho của SKU tại kho này.', 'NOT_FOUND')

export function inventoryController(store: InventoryStore) {
  const router = Router()

  router.get('/inventory', requireAuth, async (req, res) => {
    const query = listQuery.parse(req.query)
    const allowed = allowedScopeIds(
      req.user!,
      'WAREHOUSE',
      INVENTORY_VIEW_ROLES,
    )
    if (allowed !== 'ALL') {
      if (allowed.length === 0) {
        throw new HttpError(
          403,
          'Bạn không có quyền truy cập phân hệ tồn kho.',
          'FORBIDDEN',
        )
      }
      if (query.warehouse_id && !allowed.includes(query.warehouse_id)) {
        throw new HttpError(
          403,
          'Bạn không có quyền xem tồn kho của kho này.',
          'FORBIDDEN',
        )
      }
    }
    const { rows, total } = await store.list(
      allowed === 'ALL' ? query : { ...query, allowed_warehouse_ids: allowed },
    )
    res.json({
      data: rows,
      meta: { page: query.page, limit: query.limit, total },
    })
  })

  router.get(
    '/warehouses/:warehouseId/inventory/:variantId',
    requireAuth,
    async (req, res) => {
      const warehouseId = String(req.params.warehouseId)
      const variantId = String(req.params.variantId)
      if (!ID_PATTERN.test(warehouseId) || !ID_PATTERN.test(variantId))
        throw notFound()
      assertScopeAccess(
        req.user!,
        'WAREHOUSE',
        warehouseId,
        INVENTORY_VIEW_ROLES,
      )
      const row = await store.get(warehouseId, variantId)
      if (!row) throw notFound()
      res.json({ data: row })
    },
  )

  return router
}
