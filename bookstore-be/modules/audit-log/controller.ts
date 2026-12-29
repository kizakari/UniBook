// API tra cứu Nhật ký kiểm toán (audit_logs) — chỉ dành cho SYSTEM_ADMIN.
import { Router } from 'express'
import { z } from 'zod'
import { requireAuth } from '../auth/middleware.js'
import { assertRole } from '../auth/rbac.js'
import type { AuditLogStore } from './store.js'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

const listAuditLogQuery = z
  .object({
    keyword: z.string().trim().max(100).optional(),
    entity_type: z.string().trim().max(50).optional(),
    action: z.string().trim().max(30).optional(),
    from: z.string().regex(DATE_RE, 'Ngày bắt đầu không hợp lệ.').optional(),
    to: z.string().regex(DATE_RE, 'Ngày kết thúc không hợp lệ.').optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict()

export function auditLogController(store: AuditLogStore) {
  const router = Router()
  router.use(requireAuth)

  router.get('/', async (req, res) => {
    assertRole(
      req.user!,
      ['SYSTEM_ADMIN'],
      'Chỉ Quản trị viên hệ thống mới có quyền xem nhật ký kiểm toán.',
    )
    const query = listAuditLogQuery.parse(req.query)
    const { rows, total } = await store.list(query)
    res.json({
      data: rows,
      meta: { page: query.page, limit: query.limit, total },
    })
  })

  return router
}
