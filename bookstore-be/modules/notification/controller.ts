// API thông báo chờ duyệt (REST summary + SSE thời gian thực).
import { Router } from 'express'
import { requireAuth } from '../auth/middleware.js'
import { allowedScopeIds, WAREHOUSE_APPROVE_ROLES } from '../auth/rbac.js'
import type { NotificationHub } from './hub.js'
import type { NotificationStore } from './store.js'

export interface NotificationService {
  store: NotificationStore
  hub: NotificationHub
}

export function notificationController(notifications: NotificationService) {
  const router = Router()
  router.use(requireAuth)

  router.get('/pending-summary', async (req, res) => {
    const allowed = allowedScopeIds(
      req.user!,
      'WAREHOUSE',
      WAREHOUSE_APPROVE_ROLES,
    )
    if (allowed !== 'ALL' && allowed.length === 0) {
      res.json({
        data: {
          stock_receipts: 0,
          stock_issues: 0,
          stocktakes: 0,
          stock_adjustments: 0,
        },
      })
      return
    }
    const summary = await notifications.store.getPendingUnreadSummary(
      req.user!.id,
      allowed,
    )
    res.json({ data: summary })
  })

  router.get('/stream', (req, res) => {
    const allowed = allowedScopeIds(
      req.user!,
      'WAREHOUSE',
      WAREHOUSE_APPROVE_ROLES,
    )
    if (allowed !== 'ALL' && allowed.length === 0) {
      res.status(204).end()
      return
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
    res.setHeader('Cache-Control', 'no-cache, no-transform')
    res.setHeader('Connection', 'keep-alive')
    res.setHeader('X-Accel-Buffering', 'no')
    res.flushHeaders()

    const unsubscribe = notifications.hub.subscribe(
      req.user!.id,
      allowed,
      res,
    )

    req.on('close', () => {
      unsubscribe()
    })
  })

  return router
}
