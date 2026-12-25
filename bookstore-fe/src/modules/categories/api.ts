import { cleanParams, http } from '../../lib/api/client'

import {
  CATEGORY_DEFAULT_PAGE,
  CATEGORY_DEFAULT_LIMIT,
  CATEGORY_MAX_LIMIT,
} from './types'

import type {
  Category,
  CategoryCreateInput,
  CategoryDeactivateInput,
  CategoryDetail,
  CategoryListQuery,
  CategoryListResponse,
  CategoryUpdateInput,
} from './types'

// ========================================
// 1. API endpoint
// ========================================

const CATEGORY_ENDPOINT = '/categories'

// ========================================
// 2. API response
// ========================================

interface CategoryApiResponse {
  data: Category
}

// ========================================
// 3. Category API interface
// ========================================

export interface CategoryApi {
  list(query?: CategoryListQuery): Promise<CategoryListResponse>

  listAll(): Promise<Category[]>

  get(id: string): Promise<CategoryDetail>

  create(input: CategoryCreateInput): Promise<CategoryDetail>

  update(
    id: string,
    input: CategoryUpdateInput,
    ifMatch: string,
  ): Promise<CategoryDetail>

  reactivate(id: string, ifMatch: string): Promise<CategoryDetail>

  deactivate(
    id: string,
    input: CategoryDeactivateInput,
    ifMatch: string,
  ): Promise<CategoryDetail>

  remove(id: string, ifMatch: string): Promise<void>
}

// ========================================
// 4. Extract ETag
// ========================================

function extractETag(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('Không nhận được phiên bản danh mục từ máy chủ.')
  }

  return value
}

// ========================================
// 5. Build category endpoint
// ========================================

function categoryEndpoint(id: string): string {
  return `${CATEGORY_ENDPOINT}/${encodeURIComponent(id)}`
}

// ========================================
// 6. API implementation
// ========================================

export const categoryApi: CategoryApi = {
  // ----------------------------------------
  // API-006: Get category list
  // ----------------------------------------

  async list(query = {}) {
    const response = await http.get<CategoryListResponse>(CATEGORY_ENDPOINT, {
      params: cleanParams({
        keyword: query.keyword?.trim(),
        status: query.status,
        parent_id: query.parent_id,
        page: query.page ?? CATEGORY_DEFAULT_PAGE,
        limit: query.limit ?? CATEGORY_DEFAULT_LIMIT,
      }),
    })

    return response.data
  },

  // ----------------------------------------
  // Get all categories for tree structure
  // ----------------------------------------

  async listAll() {
    const firstPage = await categoryApi.list({
      page: CATEGORY_DEFAULT_PAGE,
      limit: CATEGORY_MAX_LIMIT,
    })

    const categories: Category[] = [...firstPage.data]

    const totalPages = Math.ceil(firstPage.meta.total / firstPage.meta.limit)

    for (let page = 2; page <= totalPages; page++) {
      const response = await categoryApi.list({
        page,
        limit: CATEGORY_MAX_LIMIT,
      })

      categories.push(...response.data)
    }

    return categories
  },

  // ----------------------------------------
  // Get category detail and ETag
  // GET /api/v1/categories/:category_id
  // ----------------------------------------

  async get(id) {
    const response = await http.get<CategoryApiResponse>(categoryEndpoint(id))

    return {
      data: response.data.data,
      etag: extractETag(response.headers.etag),
    }
  },

  // ----------------------------------------
  // API-007: Create category
  // POST /api/v1/categories
  // ----------------------------------------

  async create(input) {
    const response = await http.post<CategoryApiResponse>(
      CATEGORY_ENDPOINT,
      input,
    )

    return {
      data: response.data.data,
      etag: extractETag(response.headers.etag),
    }
  },

  // ----------------------------------------
  // API-008: Update category
  // PATCH /api/v1/categories/:category_id
  // ----------------------------------------

  async update(id, input, ifMatch) {
    const response = await http.patch<CategoryApiResponse>(
      categoryEndpoint(id),
      input,
      {
        headers: {
          'If-Match': ifMatch,
        },
      },
    )

    return {
      data: response.data.data,
      etag: extractETag(response.headers.etag),
    }
  },

  // ----------------------------------------
  // Reactivate category
  // ----------------------------------------

  async reactivate(id, ifMatch) {
    const response = await http.post<CategoryApiResponse>(
      `${categoryEndpoint(id)}/reactivate`,
      {},
      { headers: { 'If-Match': ifMatch } },
    )
    return {
      data: response.data.data,
      etag: extractETag(response.headers.etag),
    }
  },

  // ----------------------------------------
  // API-009: Deactivate category
  // POST /api/v1/categories/:category_id/deactivate
  // ----------------------------------------

  async deactivate(id, input, ifMatch) {
    const response = await http.post<CategoryApiResponse>(
      `${categoryEndpoint(id)}/deactivate`,
      input,
      {
        headers: {
          'If-Match': ifMatch,
        },
      },
    )

    return {
      data: response.data.data,
      etag: extractETag(response.headers.etag),
    }
  },

  // ----------------------------------------
  // Delete empty leaf category
  // DELETE /api/v1/categories/:category_id
  // ----------------------------------------

  async remove(id, ifMatch) {
    await http.delete(categoryEndpoint(id), {
      headers: {
        'If-Match': ifMatch,
      },
    })
  },
}
