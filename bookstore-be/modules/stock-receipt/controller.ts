// API Yêu cầu nhập kho & Lô nhập (/api/v1/stock-receipts).
import { Router, type Request } from 'express'
import { requireAuth } from '../auth/middleware.js'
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

export function stockReceiptController(store: StockReceiptStore) {
  const router = Router()
  router.use(requireAuth)

  router.get('/', async (req, res) => {
    const query = listReceiptQuery.parse(req.query)
    const { rows, total } = await store.list(query)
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
    const detail = await store.get(receiptId(req))
    if (!detail) throw receiptErrors.notFound()
    res.json({ data: detail })
  })

  router.post('/', async (req, res) => {
    const input = createReceiptBody.parse(req.body ?? {})
    const detail = await store.create(input, actorId(req))
    res
      .status(201)
      .location(`${req.baseUrl}/${detail.id}`)
      .json({ data: detail })
  })

  router.patch('/:receiptId', async (req, res) => {
    const id = receiptId(req)
    const input = updateReceiptBody.parse(req.body ?? {})
    res.json({ data: await store.update(id, input, actorId(req)) })
  })

  router.post('/:receiptId/submit', async (req, res) => {
    const id = receiptId(req)
    const { version } = submitReceiptBody.parse(req.body ?? {})
    res.json({ data: await store.submit(id, version, actorId(req)) })
  })

  router.post('/:receiptId/review', async (req, res) => {
    const id = receiptId(req)
    const input = reviewReceiptBody.parse(req.body ?? {})
    res.json({ data: await store.review(id, input, actorId(req)) })
  })

  router.post('/:receiptId/cancel', async (req, res) => {
    const id = receiptId(req)
    const input = cancelReceiptBody.parse(req.body ?? {})
    res.json({ data: await store.cancel(id, input, actorId(req)) })
  })

  router.post('/:receiptId/close', async (req, res) => {
    const id = receiptId(req)
    const input = closeReceiptBody.parse(req.body ?? {})
    res.json({ data: await store.closeRemaining(id, input, actorId(req)) })
  })

  router.post('/:receiptId/batches', async (req, res) => {
    const id = receiptId(req)
    const input = createBatchBody.parse(req.body ?? {})
    res
      .status(201)
      .json({ data: await store.createBatch(id, input, actorId(req)) })
  })

  router.get('/:receiptId/batches/:batchId', async (req, res) => {
    const detail = await store.getBatch(receiptId(req), batchId(req))
    if (!detail) throw receiptErrors.batchNotFound()
    res.json({ data: detail })
  })

  router.post('/:receiptId/batches/:batchId/counts', async (req, res) => {
    const input = saveBatchCountsBody.parse(req.body ?? {})
    res.json({
      data: await store.saveBatchCounts(
        receiptId(req),
        batchId(req),
        input,
        actorId(req),
      ),
    })
  })

  router.post('/:receiptId/batches/:batchId/discrepancy', async (req, res) => {
    const input = submitDiscrepancyBody.parse(req.body ?? {})
    res.json({
      data: await store.submitDiscrepancy(
        receiptId(req),
        batchId(req),
        input,
        actorId(req),
      ),
    })
  })

  router.post(
    '/:receiptId/batches/:batchId/discrepancy/review',
    async (req, res) => {
      const input = reviewDiscrepancyBody.parse(req.body ?? {})
      res.json({
        data: await store.reviewDiscrepancy(
          receiptId(req),
          batchId(req),
          input,
          actorId(req),
        ),
      })
    },
  )

  router.post('/:receiptId/batches/:batchId/cancel', async (req, res) => {
    const input = cancelBatchBody.parse(req.body ?? {})
    res.json({
      data: await store.cancelBatch(
        receiptId(req),
        batchId(req),
        input,
        actorId(req),
      ),
    })
  })

  router.post('/:receiptId/batches/:batchId/complete', async (req, res) => {
    const id = receiptId(req)
    const bId = batchId(req)
    const input = completeBatchBody.parse(req.body ?? {})
    res.json({ data: await store.completeBatch(id, bId, input, actorId(req)) })
  })

  return router
}
