import { Router } from 'express'
import type { Response } from 'express'
import {
  assertRole,
  PRODUCT_MANAGE_ROLES,
  PRODUCT_VIEW_ROLES,
} from '../auth/rbac.js'

import { generateCategoryETag } from './service.js'
import type { CategoriesService } from './service.js'

import type { CategoryResponse } from './types.js'

import {
  categoryParamsSchema,
  createCategorySchema,
  deactivateCategorySchema,
  reactivateCategorySchema,
  listCategoriesQuerySchema,
  updateCategorySchema,
} from './validation.js'

// ========================================
// 1. Send category response with ETag
// ========================================

function sendCategoryResponse(
  res: Response,
  result: CategoryResponse,
  statusCode = 200,
) {
  const etag = generateCategoryETag(result.data)

  res.setHeader('ETag', etag)

  return res.status(statusCode).json(result)
}

// ========================================
// 2. Categories controller
// ========================================

export function categoriesController(service: CategoriesService) {
  const router = Router()

  // ========================================
  // 3. API-006: Get categories
  // GET /api/v1/categories
  // UC-PRO-07
  // ========================================

  router.get('/', async (req, res) => {
    if (req.user)
      assertRole(
        req.user,
        PRODUCT_VIEW_ROLES,
        'Bạn không có quyền xem danh mục sản phẩm.',
      )
    const query = listCategoriesQuerySchema.parse(req.query)

    const result = await service.list(query)

    res.status(200).json(result)
  })

  // ========================================
  // 4. Get category by ID
  // GET /api/v1/categories/:category_id
  // Supporting endpoint for ETag
  // ========================================

  router.get('/:category_id', async (req, res) => {
    if (req.user)
      assertRole(
        req.user,
        PRODUCT_VIEW_ROLES,
        'Bạn không có quyền xem danh mục sản phẩm.',
      )
    const { category_id } = categoryParamsSchema.parse(req.params)

    const result = await service.getById(category_id)

    sendCategoryResponse(res, result)
  })

  // ========================================
  // 5. API-007: Create category
  // POST /api/v1/categories
  // UC-PRO-08
  // ========================================

  router.post('/', async (req, res) => {
    if (req.user)
      assertRole(
        req.user,
        PRODUCT_MANAGE_ROLES,
        'Chỉ Quản lý sản phẩm mới có quyền thêm danh mục.',
      )
    const input = createCategorySchema.parse(req.body)

    const result = await service.create(input)

    res.setHeader('Location', `${req.baseUrl}/${result.data.id}`)

    sendCategoryResponse(res, result, 201)
  })

  // ========================================
  // 6. API-008: Update category
  // PATCH /api/v1/categories/:category_id
  // UC-PRO-09
  // ========================================

  router.patch('/:category_id', async (req, res) => {
    if (req.user)
      assertRole(
        req.user,
        PRODUCT_MANAGE_ROLES,
        'Chỉ Quản lý sản phẩm mới có quyền chỉnh sửa danh mục.',
      )
    const { category_id } = categoryParamsSchema.parse(req.params)

    const input = updateCategorySchema.parse(req.body)

    const ifMatch = req.get('If-Match')

    const result = await service.update(category_id, input, ifMatch)

    sendCategoryResponse(res, result)
  })

  // ========================================
  // 7. API-009: Deactivate category
  // POST /api/v1/categories/:category_id/deactivate
  // UC-PRO-10
  // ========================================

  router.post('/:category_id/deactivate', async (req, res) => {
    if (req.user)
      assertRole(
        req.user,
        PRODUCT_MANAGE_ROLES,
        'Chỉ Quản lý sản phẩm mới có quyền ngừng sử dụng danh mục.',
      )
    const { category_id } = categoryParamsSchema.parse(req.params)

    const input = deactivateCategorySchema.parse(req.body)

    const ifMatch = req.get('If-Match')

    const result = await service.deactivate(category_id, input, ifMatch)

    sendCategoryResponse(res, result)
  })

  router.post('/:category_id/reactivate', async (req, res) => {
    if (req.user)
      assertRole(
        req.user,
        PRODUCT_MANAGE_ROLES,
        'Chỉ Quản lý sản phẩm mới có quyền kích hoạt lại danh mục.',
      )
    const { category_id } = categoryParamsSchema.parse(req.params)
    reactivateCategorySchema.parse(req.body)
    const result = await service.reactivate(category_id, req.get('If-Match'))
    sendCategoryResponse(res, result)
  })

  // ========================================
  // 8. Delete empty leaf category
  // DELETE /api/v1/categories/:category_id
  // ========================================

  router.delete('/:category_id', async (req, res) => {
    if (req.user)
      assertRole(
        req.user,
        PRODUCT_MANAGE_ROLES,
        'Chỉ Quản lý sản phẩm mới có quyền xóa danh mục.',
      )
    const { category_id } = categoryParamsSchema.parse(req.params)

    await service.remove(category_id, req.get('If-Match'))

    res.status(204).end()
  })

  return router
}
