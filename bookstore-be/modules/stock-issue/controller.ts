// API Yêu cầu xuất kho & Lô xuất (/api/v1/stock-issues).
import { Router, type Request } from 'express'
import { requireAuth } from '../auth/middleware.js'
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

export function stockIssueController(store: StockIssueStore) {
  const router = Router()
  router.use(requireAuth)

  router.get('/', async (req, res) => {
    const query = listIssueQuery.parse(req.query)
    const { rows, total } = await store.list(query)
    res.json({
      data: rows,
      meta: { page: query.page, limit: query.limit, total },
    })
  })

  router.get('/:issueId', async (req, res) => {
    const detail = await store.get(issueId(req))
    if (!detail) throw issueErrors.notFound()
    res.json({ data: detail })
  })

  router.post('/', async (req, res) => {
    const input = createIssueBody.parse(req.body ?? {})
    const detail = await store.create(input, actorId(req))
    res
      .status(201)
      .location(`${req.baseUrl}/${detail.id}`)
      .json({ data: detail })
  })

  router.patch('/:issueId', async (req, res) => {
    const input = updateIssueBody.parse(req.body ?? {})
    res.json({ data: await store.update(issueId(req), input, actorId(req)) })
  })

  router.post('/:issueId/submit', async (req, res) => {
    const { version } = submitIssueBody.parse(req.body ?? {})
    res.json({ data: await store.submit(issueId(req), version, actorId(req)) })
  })

  router.post('/:issueId/review', async (req, res) => {
    const input = reviewIssueBody.parse(req.body ?? {})
    res.json({ data: await store.review(issueId(req), input, actorId(req)) })
  })

  router.post('/:issueId/cancel', async (req, res) => {
    const input = cancelIssueBody.parse(req.body ?? {})
    res.json({ data: await store.cancel(issueId(req), input, actorId(req)) })
  })

  router.post('/:issueId/close', async (req, res) => {
    const input = closeIssueBody.parse(req.body ?? {})
    res.json({
      data: await store.closeRemaining(issueId(req), input, actorId(req)),
    })
  })

  router.post('/:issueId/batches', async (req, res) => {
    const input = createIssueBatchBody.parse(req.body ?? {})
    res.status(201).json({
      data: await store.createBatch(issueId(req), input, actorId(req)),
    })
  })

  router.get('/:issueId/batches/:batchId', async (req, res) => {
    const detail = await store.getBatch(issueId(req), batchId(req))
    if (!detail) throw issueErrors.batchNotFound()
    res.json({ data: detail })
  })

  router.post('/:issueId/batches/:batchId/counts', async (req, res) => {
    const input = saveIssueBatchCountsBody.parse(req.body ?? {})
    res.json({
      data: await store.saveBatchCounts(
        issueId(req),
        batchId(req),
        input,
        actorId(req),
      ),
    })
  })

  router.post('/:issueId/batches/:batchId/discrepancy', async (req, res) => {
    const input = submitIssueDiscrepancyBody.parse(req.body ?? {})
    res.json({
      data: await store.submitDiscrepancy(
        issueId(req),
        batchId(req),
        input,
        actorId(req),
      ),
    })
  })

  router.post(
    '/:issueId/batches/:batchId/discrepancy/review',
    async (req, res) => {
      const input = reviewIssueDiscrepancyBody.parse(req.body ?? {})
      res.json({
        data: await store.reviewDiscrepancy(
          issueId(req),
          batchId(req),
          input,
          actorId(req),
        ),
      })
    },
  )

  router.post('/:issueId/batches/:batchId/cancel', async (req, res) => {
    const input = cancelIssueBatchBody.parse(req.body ?? {})
    res.json({
      data: await store.cancelBatch(
        issueId(req),
        batchId(req),
        input,
        actorId(req),
      ),
    })
  })

  router.post('/:issueId/batches/:batchId/complete', async (req, res) => {
    const input = completeIssueBatchBody.parse(req.body ?? {})
    res.json({
      data: await store.completeBatch(
        issueId(req),
        batchId(req),
        input,
        actorId(req),
      ),
    })
  })

  return router
}
