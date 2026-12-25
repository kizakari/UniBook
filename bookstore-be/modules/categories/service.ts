import { createHash } from 'node:crypto'

import {
  DatabaseError,
  ForeignKeyConstraintError,
  UniqueConstraintError,
} from 'sequelize'
import type { Transaction } from 'sequelize'

import type { CategoryModel } from '../../config/database.js'
import { HttpError } from '../../config/lib/errors.js'

import { mapCategoryToDto } from './model.js'
import type { CategoriesModel, UpdateCategoryData } from './model.js'

import type {
  CategoryDto,
  CategoryListResponse,
  CategoryResponse,
  CreateCategoryInput,
  DeactivateCategoryInput,
  ListCategoriesQuery,
  UpdateCategoryInput,
} from './types.js'

// ========================================
// 1. Categories service interface
// ========================================

export interface CategoriesService {
  list(query: ListCategoriesQuery): Promise<CategoryListResponse>

  getById(id: string): Promise<CategoryResponse>

  create(input: CreateCategoryInput): Promise<CategoryResponse>

  update(
    id: string,
    input: UpdateCategoryInput,
    ifMatch?: string,
  ): Promise<CategoryResponse>

  reactivate(id: string, ifMatch?: string): Promise<CategoryResponse>

  deactivate(
    id: string,
    input: DeactivateCategoryInput,
    ifMatch?: string,
  ): Promise<CategoryResponse>

  remove(id: string, ifMatch?: string): Promise<void>
}

// ========================================
// 2. Generate Vietnamese slug
// ========================================

export function generateCategorySlug(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 255)
    .replace(/-+$/g, '')

  if (!slug) {
    throw new HttpError(422, 'Không thể tạo slug hợp lệ từ tên danh mục.')
  }

  return slug
}

// ========================================
// 3. Generate category ETag
// ========================================

export function generateCategoryETag(category: CategoryDto): string {
  const hash = createHash('sha256')
    .update(JSON.stringify(category))
    .digest('hex')

  return `"${hash}"`
}

// ========================================
// 4. Validate category version
// ========================================

function validateCategoryVersion(
  category: CategoryModel,
  ifMatch?: string,
): void {
  if (!ifMatch?.trim()) {
    throw new HttpError(428, 'Thiếu thông tin phiên bản danh mục (If-Match).')
  }

  const currentETag = generateCategoryETag(mapCategoryToDto(category))

  if (ifMatch.trim() !== currentETag) {
    throw new HttpError(
      412,
      'Danh mục đã được thay đổi. Vui lòng tải lại dữ liệu.',
    )
  }
}

// ========================================
// 5. Handle database errors
// ========================================

function handleDatabaseError(error: unknown): never {
  if (error instanceof HttpError) {
    throw error
  }

  if (error instanceof UniqueConstraintError) {
    throw new HttpError(409, 'Slug danh mục đã tồn tại.')
  }

  if (error instanceof ForeignKeyConstraintError) {
    throw new HttpError(409, 'Dữ liệu danh mục liên quan không còn hợp lệ.')
  }

  if (error instanceof DatabaseError) {
    const parent = error.parent as Error & {
      code?: string
    }

    if (parent.code === '40001' || parent.code === '40P01') {
      throw new HttpError(
        409,
        'Xung đột cập nhật dữ liệu. Vui lòng tải lại và thử lại.',
      )
    }
  }

  throw error
}

// ========================================
// 6. Create categories service
// ========================================

export function createCategoriesService(
  model: CategoriesModel,
): CategoriesService {
  // ----------------------------------------
  // Find existing category
  // ----------------------------------------

  async function requireCategory(
    id: string,
    transaction?: Transaction,
  ): Promise<CategoryModel> {
    const category = await model.findById(id, transaction)

    if (!category) {
      throw new HttpError(404, 'Không tìm thấy danh mục.')
    }

    return category
  }

  // ----------------------------------------
  // BR-PRO-53: Validate unique slug
  // ----------------------------------------

  async function validateUniqueSlug(
    slug: string,
    transaction: Transaction,
    excludeId?: string,
  ): Promise<void> {
    const existingCategory = await model.findBySlug(slug, transaction)

    if (existingCategory && String(existingCategory.id) !== excludeId) {
      throw new HttpError(409, 'Slug danh mục đã tồn tại.')
    }
  }

  // ----------------------------------------
  // BR-PRO-54: Validate parent category
  // ----------------------------------------

  async function validateParentCategory(
    parentId: string | null,
    transaction: Transaction,
    categoryId?: string,
  ): Promise<void> {
    if (parentId === null) {
      return
    }

    if (categoryId && parentId === categoryId) {
      throw new HttpError(422, 'Danh mục không thể là cha của chính nó.')
    }

    const parent = await model.findById(parentId, transaction)

    if (!parent) {
      throw new HttpError(422, 'Danh mục cha không tồn tại.')
    }

    if (parent.status !== 'ACTIVE') {
      throw new HttpError(409, 'Danh mục cha đã ngừng hoạt động.')
    }

    if (categoryId) {
      const wouldCreateCycle = await model.wouldCreateCycle(
        categoryId,
        parentId,
        transaction,
      )

      if (wouldCreateCycle) {
        throw new HttpError(
          422,
          'Không thể chọn danh mục con hoặc hậu duệ làm danh mục cha.',
        )
      }
    }
  }

  // ----------------------------------------
  // Execute database transaction
  // ----------------------------------------

  async function executeTransaction<T>(
    callback: (transaction: Transaction) => Promise<T>,
  ): Promise<T> {
    try {
      return await model.transaction(callback)
    } catch (error) {
      return handleDatabaseError(error)
    }
  }

  return {
    // ========================================
    // 7. API-006: Get categories
    // UC-PRO-07
    // BR-PRO-52
    // ========================================

    async list(query) {
      return model.list(query)
    },

    // ========================================
    // 8. Get category by ID
    // ========================================

    async getById(id) {
      const category = await requireCategory(id)

      return {
        data: mapCategoryToDto(category),
      }
    },

    // ========================================
    // 9. API-007: Create category
    // UC-PRO-08
    // BR-PRO-53, BR-PRO-54
    // ========================================

    async create(input) {
      return executeTransaction(async (transaction) => {
        const name = input.name.trim()
        const parentId = input.parent_id ?? null
        const description = input.description?.trim() || null

        const slug = generateCategorySlug(name)

        await validateParentCategory(parentId, transaction)

        await validateUniqueSlug(slug, transaction)

        const category = await model.create(
          {
            name,
            slug,
            parentId,
            description,
          },
          transaction,
        )

        return {
          data: mapCategoryToDto(category),
        }
      })
    },

    // ========================================
    // 10. API-008: Update category
    // UC-PRO-09
    // BR-PRO-53, BR-PRO-54, BR-PRO-55
    // ========================================

    async update(id, input, ifMatch) {
      return executeTransaction(async (transaction) => {
        const category = await requireCategory(id, transaction)

        validateCategoryVersion(category, ifMatch)

        const updateData: UpdateCategoryData = {}

        // Update name
        if (input.name !== undefined) {
          updateData.name = input.name.trim()
        }

        // Update slug only when explicitly provided
        if (input.slug !== undefined) {
          const slug = input.slug.trim()

          if (slug !== category.slug) {
            await validateUniqueSlug(slug, transaction, id)

            updateData.slug = slug
          }
        }

        // Update parent category
        if (input.parent_id !== undefined) {
          const parentId = input.parent_id

          if (parentId !== category.parentId) {
            await validateParentCategory(parentId, transaction, id)

            updateData.parentId = parentId
          }
        }

        // Update description
        if (input.description !== undefined) {
          updateData.description = input.description?.trim() || null
        }

        // Return current category if nothing changed
        if (Object.keys(updateData).length === 0) {
          return {
            data: mapCategoryToDto(category),
          }
        }

        const updatedCategory = await model.update(
          category,
          updateData,
          transaction,
        )

        return {
          data: mapCategoryToDto(updatedCategory),
        }
      })
    },

    // ========================================
    // Reactivate category
    // ========================================

    async reactivate(id, ifMatch) {
      return executeTransaction(async (transaction) => {
        const category = await requireCategory(id, transaction)
        validateCategoryVersion(category, ifMatch)
        if (category.status !== 'INACTIVE') {
          throw new HttpError(409, 'Danh mục đang hoạt động.')
        }

        // Reads the parent under the same row lock as other category writes.
        await validateParentCategory(category.parentId, transaction)
        const updated = await model.reactivate(category, transaction)
        return { data: mapCategoryToDto(updated) }
      })
    },

    // ========================================
    // 11. API-009: Deactivate category
    // UC-PRO-10
    // BR-PRO-56
    // ========================================

    async deactivate(id, input, ifMatch) {
      return executeTransaction(async (transaction) => {
        const category = await requireCategory(id, transaction)

        validateCategoryVersion(category, ifMatch)

        // Already inactive
        if (category.status === 'INACTIVE') {
          return {
            data: mapCategoryToDto(category),
          }
        }

        // Check active child categories
        const hasActiveChildren = await model.hasActiveChildren(id, transaction)

        if (hasActiveChildren) {
          throw new HttpError(
            409,
            'Không thể ngừng sử dụng danh mục còn danh mục con đang hoạt động.',
          )
        }

        // Check related products without removing associations
        await model.countProducts(id, transaction)

        // Reason is optional and reserved for audit integration
        void input.reason

        const deactivatedCategory = await model.deactivate(
          category,
          transaction,
        )

        return {
          data: mapCategoryToDto(deactivatedCategory),
        }
      })
    },

    // ========================================
    // 12. Delete empty leaf category
    // ========================================

    async remove(id, ifMatch) {
      return executeTransaction(async (transaction) => {
        const category = await requireCategory(id, transaction)

        validateCategoryVersion(category, ifMatch)

        if (category.status !== 'INACTIVE') {
          throw new HttpError(
            409,
            'Chỉ có thể xóa danh mục đã ngừng sử dụng. Vui lòng ngừng sử dụng danh mục trước.',
          )
        }

        const hasChildren = await model.hasChildren(id, transaction)

        if (hasChildren) {
          throw new HttpError(
            409,
            'Không thể xóa danh mục đang có danh mục con. Vui lòng xóa danh mục con trước hoặc sử dụng chức năng Ngừng sử dụng.',
          )
        }

        const productCount = await model.countProducts(id, transaction)

        if (productCount > 0) {
          throw new HttpError(
            409,
            `Không thể xóa danh mục đang có ${productCount} ấn phẩm liên kết. Vui lòng sử dụng chức năng Ngừng sử dụng.`,
          )
        }

        await model.remove(category, transaction)
      })
    },
  }
}
