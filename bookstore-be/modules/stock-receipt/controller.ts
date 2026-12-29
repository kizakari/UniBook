// API Yêu cầu nhập kho & Lô nhập (/api/v1/stock-receipts).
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
import { receiptErrors } from './rules.js'
import {
  cancelBatchBody,
  cancelReceiptBody,
  closeReceiptBody,
  completeBatchBody,
  createBatchBody,
  createReceiptBody,
  ID_PATTERN,
  listReceiptQuery,
  listVariantsQuery,
  reviewDiscrepancyBody,
  reviewReceiptBody,
  saveBatchCountsBody,
  submitDiscrepancyBody,
  submitReceiptBody,
  updateReceiptBody,
} from './schemas.js'
import type { StockReceiptStore } from './store.js'

function receiptId(req: Request) {
  const id = String(req.params.receiptId)
  if (!ID_PATTERN.test(id)) throw receiptErrors.notFound()
  return id
}

function batchId(req: Request) {
  const id = String(req.params.batchId)
  if (!ID_PATTERN.test(id)) throw receiptErrors.batchNotFound()
  return id
}

const actorId = (req: Request) => req.user!.id

export function stockReceiptController(
  store: StockReceiptStore,
  notifications?: NotificationService,
) {
  const router = Router()
  router.use(requireAuth)

  async function requireReceiptScope(
    req: Request,
    id: string,
    roles: RoleCode[],
    message?: string,
  ) {
    const detail = await store.get(id)
    if (!detail) throw receiptErrors.notFound()
    assertScopeAccess(
      req.user!,
      'WAREHOUSE',
      detail.warehouse_id,
      roles,
      message,
    )
    return detail
  }

  router.get('/', async (req, res) => {
    const query = listReceiptQuery.parse(req.query)
    const allowed = allowedScopeIds(
      req.user!,
      'WAREHOUSE',
      WAREHOUSE_VIEW_ROLES,
    )
    if (allowed !== 'ALL') {
      if (allowed.length === 0) {
        throw new HttpError(
          403,
          'Bạn không có quyền truy cập phân hệ nhập kho.',
          'FORBIDDEN',
        )
      }
      if (query.warehouse_id && !allowed.includes(query.warehouse_id)) {
        throw new HttpError(
          403,
          'Bạn không có quyền xem dữ liệu của kho này.',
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

  router.get('/variants', async (req, res) => {
    const { keyword } = listVariantsQuery.parse(req.query)
    const rows = await store.listPhysicalVariants(keyword)
    res.json({ data: rows })
  })

  router.get('/eligible-transfer-issues', async (_req, res) => {
    res.json({ data: await store.listEligibleTransferIssues() })
  })

  router.get('/:receiptId', async (req, res) => {
    const detail = await requireReceiptScope(
      req,
      receiptId(req),
      WAREHOUSE_VIEW_ROLES,
    )
    if (
      notifications &&
      detail.status === 'PENDING_APPROVAL' &&
      detail.created_by !== req.user!.id
    ) {
      const approverScope = allowedScopeIds(
        req.user!,
        'WAREHOUSE',
        WAREHOUSE_APPROVE_ROLES,
      )
      if (
        approverScope === 'ALL' ||
        approverScope.includes(detail.warehouse_id)
      ) {
        await notifications.store.markViewed(
          req.user!.id,
          'STOCK_RECEIPT',
          detail.id,
        )
        notifications.hub.publishPendingChanged({
          entity_type: 'STOCK_RECEIPT',
          warehouse_id: detail.warehouse_id,
          target_user_id: req.user!.id,
        })
      }
    }
    res.json({ data: detail })
  })

  router.post('/', async (req, res) => {
    const input = createReceiptBody.parse(req.body ?? {})
    assertScopeAccess(
      req.user!,
      'WAREHOUSE',
      input.warehouse_id,
      WAREHOUSE_OPERATE_ROLES,
      'Bạn chỉ có thể tạo yêu cầu nhập kho cho kho được phân công.',
    )
    const detail = await store.create(input, actorId(req))
    res
      .status(201)
      .location(`${req.baseUrl}/${detail.id}`)
      .json({ data: detail })
  })

  router.patch('/:receiptId', async (req, res) => {
    const id = receiptId(req)
    await requireReceiptScope(req, id, WAREHOUSE_OPERATE_ROLES)
    const input = updateReceiptBody.parse(req.body ?? {})
    if (input.warehouse_id) {
      assertScopeAccess(
        req.user!,
        'WAREHOUSE',
        input.warehouse_id,
        WAREHOUSE_OPERATE_ROLES,
      )
    }
    res.json({ data: await store.update(id, input, actorId(req)) })
  })

  router.post('/:receiptId/submit', async (req, res) => {
    const id = receiptId(req)
    await requireReceiptScope(req, id, WAREHOUSE_OPERATE_ROLES)
    const { version } = submitReceiptBody.parse(req.body ?? {})
    const updated = await store.submit(id, version, actorId(req))
    notifications?.hub.publishPendingChanged({
      entity_type: 'STOCK_RECEIPT',
      warehouse_id: updated.warehouse_id,
    })
    res.json({ data: updated })
  })

  router.post('/:receiptId/review', async (req, res) => {
    const id = receiptId(req)
    await requireReceiptScope(
      req,
      id,
      WAREHOUSE_APPROVE_ROLES,
      'Chỉ Quản lý kho phụ trách kho này mới có quyền phê duyệt hoặc từ chối.',
    )
    const input = reviewReceiptBody.parse(req.body ?? {})
    const updated = await store.review(id, input, actorId(req))
    notifications?.hub.publishPendingChanged({
      entity_type: 'STOCK_RECEIPT',
      warehouse_id: updated.warehouse_id,
    })
    if (updated.receipt_type === 'INTERNAL_TRANSFER') {
      notifications?.hub.publishPendingChanged({
        entity_type: 'STOCK_ISSUE',
        warehouse_id: '*',
      })
    }
    res.json({ data: updated })
  })

  router.post('/:receiptId/cancel', async (req, res) => {
    const id = receiptId(req)
    await requireReceiptScope(req, id, WAREHOUSE_OPERATE_ROLES)
    const input = cancelReceiptBody.parse(req.body ?? {})
    const updated = await store.cancel(id, input, actorId(req))
    notifications?.hub.publishPendingChanged({
      entity_type: 'STOCK_RECEIPT',
      warehouse_id: updated.warehouse_id,
    })
    if (updated.receipt_type === 'INTERNAL_TRANSFER') {
      notifications?.hub.publishPendingChanged({
        entity_type: 'STOCK_ISSUE',
        warehouse_id: '*',
      })
    }
    res.json({ data: updated })
  })

  router.post('/:receiptId/close', async (req, res) => {
    const id = receiptId(req)
    await requireReceiptScope(req, id, WAREHOUSE_OPERATE_ROLES)
    const input = closeReceiptBody.parse(req.body ?? {})
    const updated = await store.closeRemaining(id, input, actorId(req))
    if (updated.receipt_type === 'INTERNAL_TRANSFER') {
      notifications?.hub.publishPendingChanged({
        entity_type: 'STOCK_ISSUE',
        warehouse_id: '*',
      })
    }
    res.json({ data: updated })
  })

  router.post('/:receiptId/stop-transfer', async (req, res) => {
    const id = receiptId(req)
    await requireReceiptScope(req, id, WAREHOUSE_OPERATE_ROLES)
    const input = closeReceiptBody.parse(req.body ?? {})
    const updated = await store.stopTransfer(id, input, actorId(req))
    notifications?.hub.publishPendingChanged({
      entity_type: 'STOCK_RECEIPT',
      warehouse_id: updated.warehouse_id,
    })
    notifications?.hub.publishPendingChanged({
      entity_type: 'STOCK_ISSUE',
      warehouse_id: '*',
    })
    res.json({ data: updated })
  })

  router.post('/:receiptId/batches', async (req, res) => {
    const id = receiptId(req)
    await requireReceiptScope(req, id, WAREHOUSE_OPERATE_ROLES)
    const input = createBatchBody.parse(req.body ?? {})
    res
      .status(201)
      .json({ data: await store.createBatch(id, input, actorId(req)) })
  })

  router.get('/:receiptId/batches/:batchId', async (req, res) => {
    const id = receiptId(req)
    const detail = await store.getBatch(id, batchId(req))
    if (!detail) throw receiptErrors.batchNotFound()
    assertScopeAccess(
      req.user!,
      'WAREHOUSE',
      detail.receipt.warehouse_id,
      WAREHOUSE_VIEW_ROLES,
    )
    res.json({ data: detail })
  })

  router.post('/:receiptId/batches/:batchId/counts', async (req, res) => {
    const id = receiptId(req)
    await requireReceiptScope(req, id, WAREHOUSE_OPERATE_ROLES)
    const input = saveBatchCountsBody.parse(req.body ?? {})
    res.json({
      data: await store.saveBatchCounts(id, batchId(req), input, actorId(req)),
    })
  })

  router.post('/:receiptId/batches/:batchId/discrepancy', async (req, res) => {
    const id = receiptId(req)
    await requireReceiptScope(req, id, WAREHOUSE_OPERATE_ROLES)
    const input = submitDiscrepancyBody.parse(req.body ?? {})
    res.json({
      data: await store.submitDiscrepancy(
        id,
        batchId(req),
        input,
        actorId(req),
      ),
    })
  })

  router.post(
    '/:receiptId/batches/:batchId/discrepancy/review',
    async (req, res) => {
      const id = receiptId(req)
      await requireReceiptScope(
        req,
        id,
        WAREHOUSE_APPROVE_ROLES,
        'Chỉ Quản lý kho phụ trách kho này mới có quyền duyệt chênh lệch.',
      )
      const input = reviewDiscrepancyBody.parse(req.body ?? {})
      res.json({
        data: await store.reviewDiscrepancy(
          id,
          batchId(req),
          input,
          actorId(req),
        ),
      })
    },
  )

  router.post('/:receiptId/batches/:batchId/cancel', async (req, res) => {
    const id = receiptId(req)
    await requireReceiptScope(req, id, WAREHOUSE_OPERATE_ROLES)
    const input = cancelBatchBody.parse(req.body ?? {})
    res.json({
      data: await store.cancelBatch(id, batchId(req), input, actorId(req)),
    })
  })

  router.post('/:receiptId/batches/:batchId/complete', async (req, res) => {
    const id = receiptId(req)
    await requireReceiptScope(req, id, WAREHOUSE_OPERATE_ROLES)
    const bId = batchId(req)
    const input = completeBatchBody.parse(req.body ?? {})
    res.json({ data: await store.completeBatch(id, bId, input, actorId(req)) })
  })

  return router
}
