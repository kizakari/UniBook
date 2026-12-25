import { Op, Transaction } from 'sequelize'
import type { WhereOptions } from 'sequelize'

import type { CategoryModel, Database } from '../../config/database.js'

import type {
  CategoryDto,
  CategoryListResponse,
  ListCategoriesQuery,
} from './types.js'

// ========================================
// 1. Database input types
// ========================================

export interface CreateCategoryData {
  name: string
  slug: string
  parentId: string | null
  description: string | null
}

export interface UpdateCategoryData {
  name?: string
  slug?: string
  parentId?: string | null
  description?: string | null
}

// ========================================
// 2. Categories model interface
// ========================================

export interface CategoriesModel {
  list(query: ListCategoriesQuery): Promise<CategoryListResponse>

  findById(id: string, transaction?: Transaction): Promise<CategoryModel | null>

  findBySlug(
    slug: string,
    transaction?: Transaction,
  ): Promise<CategoryModel | null>

  create(
    data: CreateCategoryData,
    transaction: Transaction,
  ): Promise<CategoryModel>

  update(
    category: CategoryModel,
    data: UpdateCategoryData,
    transaction: Transaction,
  ): Promise<CategoryModel>

  reactivate(
    category: CategoryModel,
    transaction: Transaction,
  ): Promise<CategoryModel>

  deactivate(
    category: CategoryModel,
    transaction: Transaction,
  ): Promise<CategoryModel>

  remove(category: CategoryModel, transaction: Transaction): Promise<void>

  hasChildren(id: string, transaction: Transaction): Promise<boolean>

  hasActiveChildren(id: string, transaction: Transaction): Promise<boolean>

  countProducts(id: string, transaction?: Transaction): Promise<number>

  wouldCreateCycle(
    categoryId: string,
    parentId: string,
    transaction: Transaction,
  ): Promise<boolean>

  transaction<T>(callback: (transaction: Transaction) => Promise<T>): Promise<T>
}

// ========================================
// 3. Map Sequelize model to API DTO
// ========================================

export function mapCategoryToDto(category: CategoryModel): CategoryDto {
  return {
    id: String(category.id),
    parent_id: category.parentId === null ? null : String(category.parentId),
    name: category.name,
    slug: category.slug,
    description: category.description ?? null,
    status: category.status,
    created_at: category.createdAt.toISOString(),
    updated_at: category.updatedAt.toISOString(),
  }
}

// ========================================
// 4. Create categories model
// ========================================

export function createCategoriesModel(db: Database): CategoriesModel {
  return {
    // ----------------------------------------
    // API-006: Get categories
    // ----------------------------------------

    async list(query) {
      const { keyword, status, parent_id, page, limit } = query

      const where: WhereOptions = {}

      if (keyword) {
        const escapedKeyword = keyword.replace(/[\\%_]/g, '\\$&')

        where.name = {
          [Op.iLike]: `%${escapedKeyword}%`,
        }
      }

      if (status) {
        where.status = status
      }

      if (parent_id !== undefined) {
        where.parentId = parent_id
      }

      const offset = (page - 1) * limit

      const { rows, count } = await db.Category.findAndCountAll({
        where,
        order: [['id', 'DESC']],
        limit,
        offset,
      })

      return {
        data: rows.map(mapCategoryToDto),
        meta: {
          page,
          limit,
          total: count,
        },
      }
    },

    // ----------------------------------------
    // Find category by ID
    // ----------------------------------------

    async findById(id, transaction) {
      return db.Category.findByPk(id, {
        transaction,
        lock: transaction ? Transaction.LOCK.UPDATE : undefined,
      })
    },

    // ----------------------------------------
    // Find category by slug
    // ----------------------------------------

    async findBySlug(slug, transaction) {
      return db.Category.findOne({
        where: { slug },
        transaction,
      })
    },

    // ----------------------------------------
    // API-007: Create category
    // ----------------------------------------

    async create(data, transaction) {
      return db.Category.create(
        {
          name: data.name,
          slug: data.slug,
          parentId: data.parentId,
          description: data.description,
          status: 'ACTIVE',
        },
        { transaction },
      )
    },

    // ----------------------------------------
    // API-008: Update category
    // ----------------------------------------

    async update(category, data, transaction) {
      await category.update(data, {
        transaction,
        fields: ['name', 'slug', 'parentId', 'description'],
      })

      return category.reload({ transaction })
    },

    // ----------------------------------------
    // Reactivate only the selected category.
    // ----------------------------------------

    async reactivate(category, transaction) {
      await category.update(
        { status: 'ACTIVE' },
        { transaction, fields: ['status'] },
      )
      return category.reload({ transaction })
    },

    // ----------------------------------------
    // API-009: Deactivate category
    // ----------------------------------------

    async deactivate(category, transaction) {
      await category.update(
        {
          status: 'INACTIVE',
        },
        {
          transaction,
          fields: ['status'],
        },
      )

      return category.reload({ transaction })
    },

    // ----------------------------------------
    // Delete empty leaf category
    // ----------------------------------------

    async remove(category, transaction) {
      await category.destroy({ transaction })
    },

    // ----------------------------------------
    // Check any direct child categories
    // ----------------------------------------

    async hasChildren(id, transaction) {
      const child = await db.Category.findOne({
        attributes: ['id'],
        where: {
          parentId: id,
        },
        transaction,
      })

      return child !== null
    },

    // ----------------------------------------
    // Check active child categories
    // ----------------------------------------

    async hasActiveChildren(id, transaction) {
      const child = await db.Category.findOne({
        attributes: ['id'],
        where: {
          parentId: id,
          status: 'ACTIVE',
        },
        transaction,
      })

      return child !== null
    },

    // ----------------------------------------
    // Count related products
    // ----------------------------------------

    async countProducts(id, transaction) {
      return db.Product.count({
        where: {
          categoryId: id,
        },
        transaction,
      })
    },

    // ----------------------------------------
    // Check category hierarchy cycle
    // ----------------------------------------

    async wouldCreateCycle(categoryId, parentId, transaction) {
      const visited = new Set<string>()

      let currentId: string | null = parentId

      while (currentId !== null) {
        if (currentId === categoryId) {
          return true
        }

        if (visited.has(currentId)) {
          return true
        }

        visited.add(currentId)

        const parent: CategoryModel | null = await db.Category.findByPk(
          currentId,
          {
            attributes: ['id', 'parentId'],
            transaction,
          },
        )

        if (!parent) {
          break
        }

        currentId = parent.parentId
      }

      return false
    },

    // ----------------------------------------
    // Database transaction
    // ----------------------------------------

    async transaction(callback) {
      return db.sequelize.transaction(
        {
          isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE,
        },
        callback,
      )
    },
  }
}
