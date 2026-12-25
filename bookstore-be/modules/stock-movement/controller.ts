// API lịch sử biến động kho API-044 (GET /stock-movements) và API-045 (GET /stock-movements/:id). Chỉ đọc.
// Chưa chia vai trò: mọi người đã đăng nhập đều xem được; khi có vai trò, lọc theo kho được phân công.
import { Router } from 'express'
import { z } from 'zod'
import { HttpError } from '../../config/lib/errors.js'
import { requireAuth } from '../auth/middleware.js'
import {
  allowedScopeIds,
  assertScopeAccess,
  WAREHOUSE_VIEW_ROLES,
} from '../auth/rbac.js'
import type { MovementStore } from './store.js'
import { MOVEMENT_TYPES } from './types.js'

const ID_PATTERN = /^[1-9][0-9]{0,17}$/
const id = z.string().regex(ID_PATTERN, 'Mã định danh không hợp lệ.')

const date = (label: string) =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${label} phải có dạng YYYY-MM-DD.`)
    .refine(
      (v) =>
        !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
        new Date(`${v}T00:00:00Z`).toISOString().startsWith(v),
      `${label} không hợp lệ.`,
    )

const listQuery = z
  .object({
    warehouse_id: id.optional(),
    variant_id: id.optional(),
    sku: z
      .string()
      .trim()
      .max(50)
      .optional()
      .transform((v) => v || undefined),
    movement_type: z
      .enum(MOVEMENT_TYPES, { error: 'Loại biến động không hợp lệ.' })
      .optional(),
    from: date('Từ ngày').optional(),
    to: date('Đến ngày').optional(),
    page: z.coerce.number().int().min(1).max(100000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict()
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    path: ['to'],
    message: 'Đến ngày phải sau hoặc bằng Từ ngày.',
  })

const notFound = () =>
  new HttpError(404, 'Không tìm thấy biến động kho.', 'NOT_FOUND')

export function movementController(store: MovementStore) {
  const router = Router()
  router.use(requireAuth)

  router.get('/', async (req, res) => {
    const query = listQuery.parse(req.query)
    const allowed = allowedScopeIds(
      req.user!,
      'WAREHOUSE',
      WAREHOUSE_VIEW_ROLES,
    )
    if (allowed !== 'ALL') {
      if (allowed.length === 0) {
        throw new HttpError(
          403,
          'Bạn không có quyền xem lịch sử biến động kho.',
          'FORBIDDEN',
        )
      }
      if (query.warehouse_id && !allowed.includes(query.warehouse_id)) {
        throw new HttpError(
          403,
          'Bạn không có quyền xem biến động của kho này.',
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

  router.get('/:movementId', async (req, res) => {
    const movementId = String(req.params.movementId)
    if (!ID_PATTERN.test(movementId)) throw notFound()
    const row = await store.get(movementId)
    if (!row) throw notFound()
    assertScopeAccess(
      req.user!,
      'WAREHOUSE',
      row.warehouse_id,
      WAREHOUSE_VIEW_ROLES,
      'Bạn không có quyền xem biến động của kho này.',
    )
    res.json({ data: row })
  })

  return router
}
