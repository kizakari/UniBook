import { Router } from 'express'
import {
  assertRole,
  PRODUCT_MANAGE_ROLES,
  PRODUCT_VIEW_ROLES,
} from '../auth/rbac.js'
import { authorETag, type AuthorsService } from './service.js'
import {
  authorParams,
  authorQuery,
  createAuthor,
  matchQuery,
  patchAuthor,
} from './validation.js'

export function authorsController(service: AuthorsService) {
  const router = Router()

  router.get('/', async (req, res) => {
    if (req.user)
      assertRole(
        req.user,
        PRODUCT_VIEW_ROLES,
        'Bạn không có quyền xem danh sách tác giả.',
      )
    res.json(await service.list(authorQuery.parse(req.query)))
  })

  router.get('/matches', async (req, res) => {
    if (req.user) assertRole(req.user, PRODUCT_VIEW_ROLES)
    const { name } = matchQuery.parse(req.query)
    res.json({ data: await service.matches(name) })
  })

  router.get('/:author_id/products', async (req, res) => {
    if (req.user) assertRole(req.user, PRODUCT_VIEW_ROLES)
    const { author_id } = authorParams.parse(req.params)
    res.json({ data: await service.products(author_id) })
  })

  router.get('/:author_id', async (req, res) => {
    if (req.user) assertRole(req.user, PRODUCT_VIEW_ROLES)
    const { author_id } = authorParams.parse(req.params)
    const data = await service.get(author_id)
    res.set('ETag', authorETag(data)).json({ data })
  })

  router.post('/', async (req, res) => {
    if (req.user)
      assertRole(
        req.user,
        PRODUCT_MANAGE_ROLES,
        'Chỉ Quản lý sản phẩm mới có quyền thêm tác giả.',
      )
    const data = await service.create(createAuthor.parse(req.body))
    res
      .location(req.baseUrl + '/' + data.id)
      .set('ETag', authorETag(data))
      .status(201)
      .json({ data })
  })

  router.patch('/:author_id', async (req, res) => {
    if (req.user)
      assertRole(
        req.user,
        PRODUCT_MANAGE_ROLES,
        'Chỉ Quản lý sản phẩm mới có quyền chỉnh sửa tác giả.',
      )
    const { author_id } = authorParams.parse(req.params)
    const data = await service.update(
      author_id,
      patchAuthor.parse(req.body),
      req.get('If-Match'),
    )
    res.set('ETag', authorETag(data)).json({ data })
  })

  return router
}
