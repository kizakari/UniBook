// API điều chỉnh tồn kho API-039…043, 048, 049 (API_Specification §6).
// Phân quyền theo Ma trận phân quyền (Bảng 8):
// - Xem: Admin, QL kho, NV kho (lọc theo phạm vi kho được phân công).
// - Lập / sửa / gửi / hủy: QL kho, NV kho trong phạm vi kho (Admin KHÔNG có quyền).
// - Phê duyệt / từ chối: chỉ QL kho phụ trách kho đó (không tự duyệt theo SoD).
import { Router, type Request } from 'express'
import { HttpError } from '../../config/lib/errors.js'
import { requireAuth } from '../auth/middleware.js'
import {
  allowedScopeIds,
  assertScopeAccess,
  WAREHOUSE_APPROVE_ROLES,
  WAREHOUSE_OPERATE_ROLES,
  WAREHOUSE_VIEW_ROLES,
  type RoleCode,
} from '../auth/rbac.js'
import type { NotificationService } from '../notification/controller.js'
import { adjustmentErrors } from './rules.js'
import {
  cancelBody,
  createAdjustmentBody,
  ID_PATTERN,
  listAdjustmentQuery,
  reviewBody,
  submitBody,
  updateAdjustmentBody,
} from './schemas.js'
import type { AdjustmentStore } from './store.js'

function adjustmentId(req: Request) {
  const id = String(req.params.adjustmentId)
  if (!ID_PATTERN.test(id)) throw adjustmentErrors.notFound()
  return id
}

const actorId = (req: Request) => req.user!.id

export function adjustmentController(
  store: AdjustmentStore,
  notifications?: NotificationService,
) {
  const router = Router()
  router.use(requireAuth)

  async function requireAdjustmentScope(
    req: Request,
    id: string,
    roles: RoleCode[],
    message?: string,
  ) {
    const allowed = allowedScopeIds(req.user!, 'WAREHOUSE', roles)
    if (allowed === 'ALL') return
    if (allowed.length === 0) {
      throw new HttpError(
        403,
        message ?? 'Bạn không có quyền thao tác trên đề xuất điều chỉnh này.',
        'FORBIDDEN',
      )
    }
    const detail = await store.get(id)
    if (!detail) throw adjustmentErrors.notFound()
    if (!allowed.includes(String(detail.warehouse_id))) {
      throw new HttpError(
        403,
        message ??
          'Bạn không có quyền thao tác trên đề xuất điều chỉnh của kho này.',
        'FORBIDDEN',
      )
    }
  }

  router.get('/', async (req, res) => {
    const query = listAdjustmentQuery.parse(req.query)
    const allowed = allowedScopeIds(
      req.user!,
      'WAREHOUSE',
      WAREHOUSE_VIEW_ROLES,
    )
    if (allowed !== 'ALL') {
      if (allowed.length === 0) {
        throw new HttpError(
          403,
          'Bạn không có quyền xem danh sách điều chỉnh tồn kho.',
          'FORBIDDEN',
        )
      }
      if (query.warehouse_id && !allowed.includes(query.warehouse_id)) {
        throw new HttpError(
          403,
          'Bạn không có quyền xem đề xuất điều chỉnh của kho này.',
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

  router.get('/:adjustmentId', async (req, res) => {
    const detail = await store.get(adjustmentId(req))
    if (!detail) throw adjustmentErrors.notFound()
    assertScopeAccess(
      req.user!,
      'WAREHOUSE',
      detail.warehouse_id,
      WAREHOUSE_VIEW_ROLES,
      'Bạn không có quyền xem đề xuất điều chỉnh của kho này.',
    )
    if (
      notifications &&
      detail.status === 'PENDING_APPROVAL' &&
      detail.created_by !== req.user!.id &&
      detail.submitted_by !== req.user!.id
    ) {
      const approverScope = allowedScopeIds(
        req.user!,
        'WAREHOUSE',
        WAREHOUSE_APPROVE_ROLES,
      )
      if (
        approverScope === 'ALL' ||
        approverScope.includes(String(detail.warehouse_id))
      ) {
        await notifications.store.markViewed(
          req.user!.id,
          'STOCK_ADJUSTMENT',
          detail.id,
        )
        notifications.hub.publishPendingChanged({
          entity_type: 'STOCK_ADJUSTMENT',
          warehouse_id: String(detail.warehouse_id),
          target_user_id: req.user!.id,
        })
      }
    }
    res.json({ data: detail })
  })

  router.post('/', async (req, res) => {
    const input = createAdjustmentBody.parse(req.body ?? {})
    assertScopeAccess(
      req.user!,
      'WAREHOUSE',
      input.warehouse_id,
      WAREHOUSE_OPERATE_ROLES,
      'Chỉ Nhân viên kho hoặc Quản lý kho phụ trách kho này mới có quyền tạo đề xuất điều chỉnh tồn kho.',
    )
    const detail = await store.create(input, actorId(req))
    res
      .status(201)
      .location(`${req.baseUrl}/${detail.id}`)
      .json({ data: detail })
  })

  router.patch('/:adjustmentId', async (req, res) => {
    const id = adjustmentId(req)
    await requireAdjustmentScope(
      req,
      id,
      WAREHOUSE_OPERATE_ROLES,
      'Chỉ Nhân viên kho hoặc Quản lý kho phụ trách kho này mới có quyền chỉnh sửa đề xuất điều chỉnh.',
    )
    const input = updateAdjustmentBody.parse(req.body ?? {})
    res.json({ data: await store.update(id, input, actorId(req)) })
  })

  router.post('/:adjustmentId/submit', async (req, res) => {
    const id = adjustmentId(req)
    await requireAdjustmentScope(
      req,
      id,
      WAREHOUSE_OPERATE_ROLES,
      'Chỉ Nhân viên kho hoặc Quản lý kho phụ trách kho này mới có quyền gửi duyệt đề xuất điều chỉnh.',
    )
    const { version } = submitBody.parse(req.body ?? {})
    const updated = await store.submit(id, version, actorId(req))
    notifications?.hub.publishPendingChanged({
      entity_type: 'STOCK_ADJUSTMENT',
      warehouse_id: String(updated.warehouse_id),
    })
    res.json({ data: updated })
  })

  router.post('/:adjustmentId/review', async (req, res) => {
    const id = adjustmentId(req)
    await requireAdjustmentScope(
      req,
      id,
      WAREHOUSE_APPROVE_ROLES,
      'Chỉ Quản lý kho phụ trách kho này mới có quyền phê duyệt điều chỉnh tồn kho.',
    )
    const input = reviewBody.parse(req.body ?? {})
    const updated = await store.review(id, input, actorId(req))
    notifications?.hub.publishPendingChanged({
      entity_type: 'STOCK_ADJUSTMENT',
      warehouse_id: String(updated.warehouse_id),
    })
    res.json({ data: updated })
  })

  router.post('/:adjustmentId/cancel', async (req, res) => {
    const id = adjustmentId(req)
    await requireAdjustmentScope(
      req,
      id,
      WAREHOUSE_OPERATE_ROLES,
      'Chỉ Nhân viên kho hoặc Quản lý kho phụ trách kho này mới có quyền hủy đề xuất điều chỉnh.',
    )
    const input = cancelBody.parse(req.body ?? {})
    const updated = await store.cancel(id, input, actorId(req))
    notifications?.hub.publishPendingChanged({
      entity_type: 'STOCK_ADJUSTMENT',
      warehouse_id: String(updated.warehouse_id),
    })
    res.json({ data: updated })
  })

  return router
}
