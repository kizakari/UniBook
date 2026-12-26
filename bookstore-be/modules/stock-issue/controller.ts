// API Yêu cầu xuất kho & Lô xuất (/api/v1/stock-issues).
import { Router, type Request } from 'express'
import { HttpError } from '../../config/lib/errors.js'
import { requireAuth } from '../auth/middleware.js'
import {
  allowedScopeIds,
  assertAnyScopeAccess,
  assertScopeAccess,
  WAREHOUSE_APPROVE_ROLES,
  WAREHOUSE_OPERATE_ROLES,
  WAREHOUSE_VIEW_ROLES,
  type RoleCode,
} from '../auth/rbac.js'
import type { NotificationService } from '../notification/controller.js'
import { issueErrors } from './rules.js'
import {
  cancelIssueBatchBody,
  cancelIssueBody,
  closeIssueBody,
  completeIssueBatchBody,
  createIssueBatchBody,
  createIssueBody,
  ID_PATTERN,
  listIssueQuery,
  reviewIssueBody,
  reviewIssueDiscrepancyBody,
  saveIssueBatchCountsBody,
  submitIssueBody,
  submitIssueDiscrepancyBody,
  updateIssueBody,
} from './schemas.js'
import type { StockIssueStore } from './store.js'

function issueId(req: Request) {
  const id = String(req.params.issueId)
  if (!ID_PATTERN.test(id)) throw issueErrors.notFound()
  return id
}

function batchId(req: Request) {
  const id = String(req.params.batchId)
  if (!ID_PATTERN.test(id)) throw issueErrors.batchNotFound()
  return id
}

const actorId = (req: Request) => req.user!.id

export function stockIssueController(
  store: StockIssueStore,
  notifications?: NotificationService,
) {
  const router = Router()
  router.use(requireAuth)

  async function requireIssueScope(
    req: Request,
    id: string,
    roles: RoleCode[],
    message?: string,
  ) {
    const detail = await store.get(id)
    if (!detail) throw issueErrors.notFound()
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
    const query = listIssueQuery.parse(req.query)
    const allowed = allowedScopeIds(
      req.user!,
      'WAREHOUSE',
      WAREHOUSE_VIEW_ROLES,
    )
    if (allowed !== 'ALL') {
      if (allowed.length === 0) {
        throw new HttpError(
          403,
          'Bạn không có quyền truy cập phân hệ xuất kho.',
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

  router.get('/:issueId/tracking', async (req, res) => {
    const tracking = await store.getTracking(issueId(req))
    if (!tracking) throw issueErrors.notFound()
    assertAnyScopeAccess(
      req.user!,
      'WAREHOUSE',
      [tracking.issue.warehouse_id, tracking.issue.destination_warehouse_id],
      WAREHOUSE_VIEW_ROLES,
    )
    res.json({ data: tracking })
  })

  router.get('/:issueId', async (req, res) => {
    const detail = await store.get(issueId(req))
    if (!detail) throw issueErrors.notFound()
    assertAnyScopeAccess(
      req.user!,
      'WAREHOUSE',
      [detail.warehouse_id, detail.destination_warehouse_id],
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
          'STOCK_ISSUE',
          detail.id,
        )
        notifications.hub.publishPendingChanged({
          entity_type: 'STOCK_ISSUE',
          warehouse_id: detail.warehouse_id,
          target_user_id: req.user!.id,
        })
      }
    }
    res.json({ data: detail })
  })

  router.post('/', async (req, res) => {
    const input = createIssueBody.parse(req.body ?? {})
    assertScopeAccess(
      req.user!,
      'WAREHOUSE',
      input.warehouse_id,
      WAREHOUSE_OPERATE_ROLES,
      'Bạn chỉ có thể tạo yêu cầu xuất kho cho kho được phân công.',
    )
    const detail = await store.create(input, actorId(req))
    res
      .status(201)
      .location(`${req.baseUrl}/${detail.id}`)
      .json({ data: detail })
  })

  router.patch('/:issueId', async (req, res) => {
    const id = issueId(req)
    await requireIssueScope(req, id, WAREHOUSE_OPERATE_ROLES)
    const input = updateIssueBody.parse(req.body ?? {})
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

  router.post('/:issueId/submit', async (req, res) => {
    const id = issueId(req)
    await requireIssueScope(req, id, WAREHOUSE_OPERATE_ROLES)
    const { version } = submitIssueBody.parse(req.body ?? {})
    const updated = await store.submit(id, version, actorId(req))
    notifications?.hub.publishPendingChanged({
      entity_type: 'STOCK_ISSUE',
      warehouse_id: updated.warehouse_id,
    })
    res.json({ data: updated })
  })

  router.post('/:issueId/review', async (req, res) => {
    const id = issueId(req)
    await requireIssueScope(
      req,
      id,
      WAREHOUSE_APPROVE_ROLES,
      'Chỉ Quản lý kho phụ trách kho này mới có quyền phê duyệt hoặc từ chối.',
    )
    const input = reviewIssueBody.parse(req.body ?? {})
    const updated = await store.review(id, input, actorId(req))
    notifications?.hub.publishPendingChanged({
      entity_type: 'STOCK_ISSUE',
      warehouse_id: updated.warehouse_id,
    })
    if (
      updated.issue_type === 'INTERNAL_TRANSFER' &&
      updated.destination_warehouse_id
    ) {
      notifications?.hub.publishPendingChanged({
        entity_type: 'STOCK_RECEIPT',
        warehouse_id: updated.destination_warehouse_id,
      })
    }
    res.json({ data: updated })
  })

  router.post('/:issueId/cancel', async (req, res) => {
    const id = issueId(req)
    await requireIssueScope(req, id, WAREHOUSE_OPERATE_ROLES)
    const input = cancelIssueBody.parse(req.body ?? {})
    const updated = await store.cancel(id, input, actorId(req))
    notifications?.hub.publishPendingChanged({
      entity_type: 'STOCK_ISSUE',
      warehouse_id: updated.warehouse_id,
    })
    if (
      updated.issue_type === 'INTERNAL_TRANSFER' &&
      updated.destination_warehouse_id
    ) {
      notifications?.hub.publishPendingChanged({
        entity_type: 'STOCK_RECEIPT',
        warehouse_id: updated.destination_warehouse_id,
      })
    }
    res.json({ data: updated })
  })

  router.post('/:issueId/close', async (req, res) => {
    const id = issueId(req)
    await requireIssueScope(req, id, WAREHOUSE_OPERATE_ROLES)
    const input = closeIssueBody.parse(req.body ?? {})
    res.json({
      data: await store.closeRemaining(id, input, actorId(req)),
    })
  })

  router.post('/:issueId/batches', async (req, res) => {
    const id = issueId(req)
    await requireIssueScope(req, id, WAREHOUSE_OPERATE_ROLES)
    const input = createIssueBatchBody.parse(req.body ?? {})
    res.status(201).json({
      data: await store.createBatch(id, input, actorId(req)),
    })
  })

  router.get('/:issueId/batches/:batchId', async (req, res) => {
    const detail = await store.getBatch(issueId(req), batchId(req))
    if (!detail) throw issueErrors.batchNotFound()
    assertAnyScopeAccess(
      req.user!,
      'WAREHOUSE',
      [detail.issue.warehouse_id, detail.issue.destination_warehouse_id],
      WAREHOUSE_VIEW_ROLES,
    )
    res.json({ data: detail })
  })

  router.post('/:issueId/batches/:batchId/counts', async (req, res) => {
    const id = issueId(req)
    await requireIssueScope(req, id, WAREHOUSE_OPERATE_ROLES)
    const input = saveIssueBatchCountsBody.parse(req.body ?? {})
    res.json({
      data: await store.saveBatchCounts(id, batchId(req), input, actorId(req)),
    })
  })

  router.post('/:issueId/batches/:batchId/discrepancy', async (req, res) => {
    const id = issueId(req)
    await requireIssueScope(req, id, WAREHOUSE_OPERATE_ROLES)
    const input = submitIssueDiscrepancyBody.parse(req.body ?? {})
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
    '/:issueId/batches/:batchId/discrepancy/review',
    async (req, res) => {
      const id = issueId(req)
      await requireIssueScope(
        req,
        id,
        WAREHOUSE_APPROVE_ROLES,
        'Chỉ Quản lý kho phụ trách kho này mới có quyền duyệt chênh lệch.',
      )
      const input = reviewIssueDiscrepancyBody.parse(req.body ?? {})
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

  router.post('/:issueId/batches/:batchId/cancel', async (req, res) => {
    const id = issueId(req)
    await requireIssueScope(req, id, WAREHOUSE_OPERATE_ROLES)
    const input = cancelIssueBatchBody.parse(req.body ?? {})
    res.json({
      data: await store.cancelBatch(id, batchId(req), input, actorId(req)),
    })
  })

  router.post('/:issueId/batches/:batchId/complete', async (req, res) => {
    const id = issueId(req)
    await requireIssueScope(req, id, WAREHOUSE_OPERATE_ROLES)
    const input = completeIssueBatchBody.parse(req.body ?? {})
    res.json({
      data: await store.completeBatch(id, batchId(req), input, actorId(req)),
    })
  })

  return router
}
