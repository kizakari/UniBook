// API kiểm kê API-033…038, 046, 047 (API_Specification §6).
// Phân quyền theo Ma trận phân quyền (Bảng 8):
// - Xem: Admin, QL kho, NV kho (lọc theo phạm vi kho được phân công).
// - Lập / sửa / đếm / gửi / hủy: QL kho, NV kho trong phạm vi kho (Admin KHÔNG có quyền).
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
import { ID_PATTERN } from '../stock-adjustment/schemas.js'
import { stocktakeErrors } from './rules.js'
import {
  cancelBody,
  countsBody,
  createStocktakeBody,
  detailQuery,
  listStocktakeQuery,
  reviewBody,
  submitBody,
  updateStocktakeBody,
} from './schemas.js'
import type { StocktakeStore } from './store.js'

function stocktakeId(req: Request) {
  const id = String(req.params.stocktakeId)
  if (!ID_PATTERN.test(id)) throw stocktakeErrors.notFound()
  return id
}

const actorId = (req: Request) => req.user!.id

export function stocktakeController(
  store: StocktakeStore,
  notifications?: NotificationService,
) {
  const router = Router()
  router.use(requireAuth)

  async function requireStocktakeScope(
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
        message ?? 'Bạn không có quyền thao tác trên phiếu kiểm kê này.',
        'FORBIDDEN',
      )
    }
    const detail = await store.get(id)
    if (!detail) throw stocktakeErrors.notFound()
    if (!allowed.includes(String(detail.warehouse_id))) {
      throw new HttpError(
        403,
        message ?? 'Bạn không có quyền thao tác trên phiếu kiểm kê của kho này.',
        'FORBIDDEN',
      )
    }
  }

  router.get('/', async (req, res) => {
    const query = listStocktakeQuery.parse(req.query)
    const allowed = allowedScopeIds(
      req.user!,
      'WAREHOUSE',
      WAREHOUSE_VIEW_ROLES,
    )
    if (allowed !== 'ALL') {
      if (allowed.length === 0) {
        throw new HttpError(
          403,
          'Bạn không có quyền xem danh sách kiểm kê.',
          'FORBIDDEN',
        )
      }
      if (query.warehouse_id && !allowed.includes(query.warehouse_id)) {
        throw new HttpError(
          403,
          'Bạn không có quyền xem phiếu kiểm kê của kho này.',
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

  router.get('/:stocktakeId', async (req, res) => {
    const id = stocktakeId(req)
    const { discrepancies_only } = detailQuery.parse(req.query)
    const detail = await store.get(id, {
      discrepanciesOnly: discrepancies_only,
    })
    if (!detail) throw stocktakeErrors.notFound()
    assertScopeAccess(
      req.user!,
      'WAREHOUSE',
      detail.warehouse_id,
      WAREHOUSE_VIEW_ROLES,
      'Bạn không có quyền xem phiếu kiểm kê của kho này.',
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
          'STOCKTAKE',
          detail.id,
        )
        notifications.hub.publishPendingChanged({
          entity_type: 'STOCKTAKE',
          warehouse_id: String(detail.warehouse_id),
          target_user_id: req.user!.id,
        })
      }
    }
    res.json({ data: detail })
  })

  router.post('/', async (req, res) => {
    const input = createStocktakeBody.parse(req.body ?? {})
    assertScopeAccess(
      req.user!,
      'WAREHOUSE',
      input.warehouse_id,
      WAREHOUSE_OPERATE_ROLES,
      'Chỉ Nhân viên kho hoặc Quản lý kho phụ trách kho này mới có quyền tạo phiếu kiểm kê.',
    )
    const detail = await store.create(input, actorId(req))
    res
      .status(201)
      .location(`${req.baseUrl}/${detail.id}`)
      .json({ data: detail })
  })

  router.patch('/:stocktakeId', async (req, res) => {
    const id = stocktakeId(req)
    await requireStocktakeScope(
      req,
      id,
      WAREHOUSE_OPERATE_ROLES,
      'Chỉ Nhân viên kho hoặc Quản lý kho phụ trách kho này mới có quyền chỉnh sửa phiếu kiểm kê.',
    )
    const input = updateStocktakeBody.parse(req.body ?? {})
    res.json({ data: await store.update(id, input, actorId(req)) })
  })

  router.patch('/:stocktakeId/counts', async (req, res) => {
    const id = stocktakeId(req)
    await requireStocktakeScope(
      req,
      id,
      WAREHOUSE_OPERATE_ROLES,
      'Chỉ Nhân viên kho hoặc Quản lý kho phụ trách kho này mới có quyền ghi nhận kiểm đếm.',
    )
    const input = countsBody.parse(req.body ?? {})
    res.json({ data: await store.counts(id, input, actorId(req)) })
  })

  router.post('/:stocktakeId/submit', async (req, res) => {
    const id = stocktakeId(req)
    await requireStocktakeScope(
      req,
      id,
      WAREHOUSE_OPERATE_ROLES,
      'Chỉ Nhân viên kho hoặc Quản lý kho phụ trách kho này mới có quyền gửi duyệt phiếu kiểm kê.',
    )
    const { version } = submitBody.parse(req.body ?? {})
    const updated = await store.submit(id, version, actorId(req))
    notifications?.hub.publishPendingChanged({
      entity_type: 'STOCKTAKE',
      warehouse_id: String(updated.warehouse_id),
    })
    res.json({ data: updated })
  })

  router.post('/:stocktakeId/review', async (req, res) => {
    const id = stocktakeId(req)
    await requireStocktakeScope(
      req,
      id,
      WAREHOUSE_APPROVE_ROLES,
      'Chỉ Quản lý kho phụ trách kho này mới có quyền xác nhận kết quả kiểm kê.',
    )
    const input = reviewBody.parse(req.body ?? {})
    const updated = await store.review(id, input, actorId(req))
    notifications?.hub.publishPendingChanged({
      entity_type: 'STOCKTAKE',
      warehouse_id: String(updated.warehouse_id),
    })
    res.json({ data: updated })
  })

  router.post('/:stocktakeId/cancel', async (req, res) => {
    const id = stocktakeId(req)
    await requireStocktakeScope(
      req,
      id,
      WAREHOUSE_OPERATE_ROLES,
      'Chỉ Nhân viên kho hoặc Quản lý kho phụ trách kho này mới có quyền hủy phiếu kiểm kê.',
    )
    const input = cancelBody.parse(req.body ?? {})
    const updated = await store.cancel(id, input, actorId(req))
    notifications?.hub.publishPendingChanged({
      entity_type: 'STOCKTAKE',
      warehouse_id: String(updated.warehouse_id),
    })
    res.json({ data: updated })
  })

  return router
}
