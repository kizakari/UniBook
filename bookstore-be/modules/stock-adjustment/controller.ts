// API điều chỉnh tồn kho API-039…043, 048, 049 (API_Specification §6).
// Chưa chia vai trò: mọi người đã đăng nhập đều dùng được, nhưng vẫn không được tự duyệt đề xuất
// do chính mình lập hoặc gửi duyệt. Khi có vai trò: WS lập/sửa/gửi/hủy, IM duyệt, cả hai xem.
import { Router, type Request } from 'express'
import { requireAuth } from '../auth/middleware.js'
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

export function adjustmentController(store: AdjustmentStore) {
  const router = Router()
  router.use(requireAuth)

  router.get('/', async (req, res) => {
    const query = listAdjustmentQuery.parse(req.query)
    const { rows, total } = await store.list(query)
    res.json({
      data: rows,
      meta: { page: query.page, limit: query.limit, total },
    })
  })

  router.get('/:adjustmentId', async (req, res) => {
    const detail = await store.get(adjustmentId(req))
    if (!detail) throw adjustmentErrors.notFound()
    res.json({ data: detail })
  })

  router.post('/', async (req, res) => {
    const input = createAdjustmentBody.parse(req.body ?? {})
    const detail = await store.create(input, actorId(req))
    res
      .status(201)
      .location(`${req.baseUrl}/${detail.id}`)
      .json({ data: detail })
  })

  router.patch('/:adjustmentId', async (req, res) => {
    const id = adjustmentId(req)
    const input = updateAdjustmentBody.parse(req.body ?? {})
    res.json({ data: await store.update(id, input, actorId(req)) })
  })

  router.post('/:adjustmentId/submit', async (req, res) => {
    const id = adjustmentId(req)
    const { version } = submitBody.parse(req.body ?? {})
    res.json({ data: await store.submit(id, version, actorId(req)) })
  })

  router.post('/:adjustmentId/review', async (req, res) => {
    const id = adjustmentId(req)
    const input = reviewBody.parse(req.body ?? {})
    res.json({ data: await store.review(id, input, actorId(req)) })
  })

  router.post('/:adjustmentId/cancel', async (req, res) => {
    const id = adjustmentId(req)
    const input = cancelBody.parse(req.body ?? {})
    res.json({ data: await store.cancel(id, input, actorId(req)) })
  })

  return router
}
