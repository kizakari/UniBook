// API kiểm kê API-033…038, 046, 047 (API_Specification §6).
// Chưa chia vai trò: mọi người đã đăng nhập đều dùng được, nhưng vẫn không được tự duyệt phiếu
// do chính mình lập hoặc gửi duyệt. Khi có vai trò: WS lập/đếm/gửi/hủy, IM duyệt, cả hai xem.
import { Router, type Request } from 'express'
import { requireAuth } from '../auth/middleware.js'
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

export function stocktakeController(store: StocktakeStore) {
  const router = Router()
  router.use(requireAuth)

  router.get('/', async (req, res) => {
    const query = listStocktakeQuery.parse(req.query)
    const { rows, total } = await store.list(query)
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
    res.json({ data: detail })
  })

  router.post('/', async (req, res) => {
    const input = createStocktakeBody.parse(req.body ?? {})
    const detail = await store.create(input, actorId(req))
    res
      .status(201)
      .location(`${req.baseUrl}/${detail.id}`)
      .json({ data: detail })
  })

  router.patch('/:stocktakeId', async (req, res) => {
    const id = stocktakeId(req)
    const input = updateStocktakeBody.parse(req.body ?? {})
    res.json({ data: await store.update(id, input, actorId(req)) })
  })

  router.patch('/:stocktakeId/counts', async (req, res) => {
    const id = stocktakeId(req)
    const input = countsBody.parse(req.body ?? {})
    res.json({ data: await store.counts(id, input, actorId(req)) })
  })

  router.post('/:stocktakeId/submit', async (req, res) => {
    const id = stocktakeId(req)
    const { version } = submitBody.parse(req.body ?? {})
    res.json({ data: await store.submit(id, version, actorId(req)) })
  })

  router.post('/:stocktakeId/review', async (req, res) => {
    const id = stocktakeId(req)
    const input = reviewBody.parse(req.body ?? {})
    res.json({ data: await store.review(id, input, actorId(req)) })
  })

  router.post('/:stocktakeId/cancel', async (req, res) => {
    const id = stocktakeId(req)
    const input = cancelBody.parse(req.body ?? {})
    res.json({ data: await store.cancel(id, input, actorId(req)) })
  })

  return router
}
