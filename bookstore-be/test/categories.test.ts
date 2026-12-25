import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import type { Transaction } from 'sequelize'

import { SESSION_COOKIE } from '../modules/auth/middleware.js'
import { createApp } from '../config/app.js'
import type { CategoryModel } from '../config/database.js'

import {
  createCategoriesService,
  generateCategoryETag,
  generateCategorySlug,
} from '../modules/categories/service.js'
import {
  fakeAdjustmentStore,
  fakeInventoryStore,
  fakeMovementStore,
  fakeStocktakeStore,
  memoryWarehouseStore,
} from './support/memory.js'
import { mapCategoryToDto } from '../modules/categories/model.js'

import type { CategoriesModel } from '../modules/categories/model.js'

import type { CategoryDto } from '../modules/categories/types.js'

// ========================================
// 1. Test constants
// ========================================

const BASE_URL = '/api/v1/categories'

const TEST_SESSION_TOKEN = 'test-category-session'
const TEST_COOKIE = `${SESSION_COOKIE}=${TEST_SESSION_TOKEN}`

const createdAt = new Date('2026-12-18T08:00:00.000Z')
const updatedAt = new Date('2026-12-18T09:00:00.000Z')

// ========================================
// 2. Mock category data
// ========================================

function createMockCategory(
  overrides: Partial<CategoryModel> = {},
): CategoryModel {
  return {
    id: '1',
    parentId: null,
    name: 'Giáo trình',
    slug: 'giao-trinh',
    description: 'Giáo trình đại học',
    status: 'ACTIVE',
    createdAt,
    updatedAt,
    ...overrides,
  } as CategoryModel
}

function createMockCategoryDto(
  overrides: Partial<CategoryDto> = {},
): CategoryDto {
  return {
    id: '1',
    parent_id: null,
    name: 'Giáo trình',
    slug: 'giao-trinh',
    description: 'Giáo trình đại học',
    status: 'ACTIVE',
    created_at: createdAt.toISOString(),
    updated_at: updatedAt.toISOString(),
    ...overrides,
  }
}

// ========================================
// 3. Test fixture
// ========================================

function fixture() {
  const category = createMockCategory()

  const transaction = {} as Transaction

  const model = {
    list: vi.fn<CategoriesModel['list']>().mockResolvedValue({
      data: [createMockCategoryDto()],
      meta: {
        page: 1,
        limit: 20,
        total: 1,
      },
    }),

    findById: vi.fn<CategoriesModel['findById']>().mockResolvedValue(category),

    findBySlug: vi.fn<CategoriesModel['findBySlug']>().mockResolvedValue(null),

    create: vi
      .fn<CategoriesModel['create']>()
      .mockImplementation(async (data) =>
        createMockCategory({
          id: '2',
          name: data.name,
          slug: data.slug,
          parentId: data.parentId,
          description: data.description,
        }),
      ),

    update: vi
      .fn<CategoriesModel['update']>()
      .mockImplementation(async (currentCategory, data) =>
        createMockCategory({
          ...currentCategory,
          ...data,
          updatedAt: new Date('2026-12-18T10:00:00.000Z'),
        }),
      ),

    reactivate: vi
      .fn<CategoriesModel['reactivate']>()
      .mockImplementation(async (current) =>
        createMockCategory({
          ...current,
          status: 'ACTIVE',
          updatedAt: new Date('2026-12-18T10:00:00.000Z'),
        }),
      ),

    deactivate: vi
      .fn<CategoriesModel['deactivate']>()
      .mockImplementation(async (currentCategory) =>
        createMockCategory({
          ...currentCategory,
          status: 'INACTIVE',
          updatedAt: new Date('2026-12-18T10:00:00.000Z'),
        }),
      ),

    remove: vi.fn<CategoriesModel['remove']>().mockResolvedValue(undefined),

    hasChildren: vi
      .fn<CategoriesModel['hasChildren']>()
      .mockResolvedValue(false),

    hasActiveChildren: vi
      .fn<CategoriesModel['hasActiveChildren']>()
      .mockResolvedValue(false),

    countProducts: vi
      .fn<CategoriesModel['countProducts']>()
      .mockResolvedValue(0),

    wouldCreateCycle: vi
      .fn<CategoriesModel['wouldCreateCycle']>()
      .mockResolvedValue(false),

    async transaction<T>(callback: (t: Transaction) => Promise<T>): Promise<T> {
      return callback(transaction)
    },
  } satisfies CategoriesModel

  const service = createCategoriesService(model)

  const app = createApp({
    books: {
      list: async () => [],
      get: async () => {
        throw new Error('Not implemented')
      },
    },
    auth: {
      login: async () => {
        throw new Error('Login is not used in category tests')
      },
      authenticate: async (token) => {
        if (token !== TEST_SESSION_TOKEN) return null
        return {
          id: '1',
          username: 'qlsp',
          display_name: 'Quản lý sản phẩm',
          roles: [],
        }
      },
      logout: async () => {},
    },
    appOrigins: ['http://localhost:3000'],
    cookieSecure: false,
    categories: service,
    warehouses: memoryWarehouseStore().store,
    inventory: fakeInventoryStore().store,
    adjustments: fakeAdjustmentStore().store,
    movements: fakeMovementStore().store,
    stocktakes: fakeStocktakeStore().store,
    ready: async () => {},
  })

  const etag = generateCategoryETag(mapCategoryToDto(category))

  return {
    app,
    model,
    service,
    category,
    transaction,
    etag,
  }
}

// ========================================
// 4. Slug generation
// ========================================

describe('PRO-01 - Category slug generation', () => {
  it('TC-CAT-001: Generate slug from Vietnamese name', () => {
    expect(generateCategorySlug('Giáo trình')).toBe('giao-trinh')
  })

  it('TC-CAT-002: Generate slug with Vietnamese letter Đ', () => {
    expect(generateCategorySlug('Điện tử viễn thông')).toBe(
      'dien-tu-vien-thong',
    )
  })

  it('TC-CAT-003: Remove redundant whitespace', () => {
    expect(generateCategorySlug('  Công   nghệ   thông   tin  ')).toBe(
      'cong-nghe-thong-tin',
    )
  })

  it('TC-CAT-004: Remove special characters', () => {
    expect(generateCategorySlug('Toán & Khoa học!')).toBe('toan-khoa-hoc')
  })

  it('TC-CAT-005: Reject invalid slug source', () => {
    expect(() => generateCategorySlug('!!!')).toThrow()
  })

  it('TC-CAT-006: Limit slug length to 255 characters', () => {
    const slug = generateCategorySlug('a'.repeat(300))

    expect(slug.length).toBeLessThanOrEqual(255)
  })
})

// ========================================
// 5. API-006: Get categories
// ========================================

describe('API-006 - GET /api/v1/categories', () => {
  it('TC-CAT-007: Get category list successfully', async () => {
    const { app } = fixture()

    const response = await request(app)
      .get(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .expect(200)

    expect(response.body.data).toHaveLength(1)
    expect(response.body.data[0].name).toBe('Giáo trình')

    expect(response.body.meta).toEqual({
      page: 1,
      limit: 20,
      total: 1,
    })
  })

  it('TC-CAT-008: Apply default pagination', async () => {
    const { app, model } = fixture()

    await request(app).get(BASE_URL).set('Cookie', TEST_COOKIE).expect(200)

    expect(model.list).toHaveBeenCalledWith({
      page: 1,
      limit: 20,
    })
  })

  it('TC-CAT-009: Search categories by keyword', async () => {
    const { app, model } = fixture()

    await request(app)
      .get(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .query({ keyword: 'Giáo trình' })
      .expect(200)

    expect(model.list).toHaveBeenCalledWith(
      expect.objectContaining({
        keyword: 'Giáo trình',
      }),
    )
  })

  it('TC-CAT-010: Filter categories by status', async () => {
    const { app, model } = fixture()

    await request(app)
      .get(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .query({ status: 'ACTIVE' })
      .expect(200)

    expect(model.list).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'ACTIVE',
      }),
    )
  })

  it('TC-CAT-011: Filter categories by parent ID', async () => {
    const { app, model } = fixture()

    await request(app)
      .get(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .query({ parent_id: '1' })
      .expect(200)

    expect(model.list).toHaveBeenCalledWith(
      expect.objectContaining({
        parent_id: '1',
      }),
    )
  })

  it('TC-CAT-012: Apply custom pagination', async () => {
    const { app, model } = fixture()

    await request(app)
      .get(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .query({ page: 2, limit: 5 })
      .expect(200)

    expect(model.list).toHaveBeenCalledWith({
      page: 2,
      limit: 5,
    })
  })

  it('TC-CAT-013: Return empty category list', async () => {
    const { app, model } = fixture()

    model.list.mockResolvedValueOnce({
      data: [],
      meta: {
        page: 1,
        limit: 20,
        total: 0,
      },
    })

    const response = await request(app)
      .get(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .expect(200)

    expect(response.body.data).toEqual([])
    expect(response.body.meta.total).toBe(0)
  })

  it('TC-CAT-014: Reject page equal to zero', async () => {
    const { app } = fixture()

    await request(app)
      .get(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .query({ page: 0 })
      .expect(422)
  })

  it('TC-CAT-015: Reject negative page', async () => {
    const { app } = fixture()

    await request(app)
      .get(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .query({ page: -1 })
      .expect(422)
  })

  it('TC-CAT-016: Reject limit greater than 100', async () => {
    const { app } = fixture()

    await request(app)
      .get(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .query({ limit: 101 })
      .expect(422)
  })

  it('TC-CAT-017: Reject invalid status', async () => {
    const { app } = fixture()

    await request(app)
      .get(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .query({ status: 'DELETED' })
      .expect(422)
  })

  it('TC-CAT-018: Reject unknown query parameters', async () => {
    const { app } = fixture()

    await request(app)
      .get(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .query({ unknown: 'value' })
      .expect(422)
  })
})

// ========================================
// 6. Get category detail
// ========================================

describe('GET /api/v1/categories/:category_id', () => {
  it('TC-CAT-019: Get category by ID successfully', async () => {
    const { app } = fixture()

    const response = await request(app)
      .get(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .expect(200)

    expect(response.body.data.id).toBe('1')
    expect(response.body.data.name).toBe('Giáo trình')
  })

  it('TC-CAT-020: Return category ETag', async () => {
    const { app, etag } = fixture()

    const response = await request(app)
      .get(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .expect(200)

    expect(response.headers.etag).toBe(etag)
  })

  it('TC-CAT-021: Reject nonexistent category', async () => {
    const { app, model } = fixture()

    model.findById.mockResolvedValueOnce(null)

    await request(app)
      .get(`${BASE_URL}/999`)
      .set('Cookie', TEST_COOKIE)
      .expect(404)
  })

  it('TC-CAT-022: Reject invalid category ID', async () => {
    const { app } = fixture()

    await request(app)
      .get(`${BASE_URL}/abc`)
      .set('Cookie', TEST_COOKIE)
      .expect(422)
  })

  it('TC-CAT-023: Reject category ID exceeding BIGINT', async () => {
    const { app } = fixture()

    await request(app)
      .get(`${BASE_URL}/9223372036854775808`)
      .set('Cookie', TEST_COOKIE)
      .expect(422)
  })
})

// ========================================
// 7. API-007: Create category
// ========================================

describe('API-007 - POST /api/v1/categories', () => {
  it('TC-CAT-024: Create root category successfully', async () => {
    const { app, model, transaction } = fixture()

    const response = await request(app)
      .post(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .send({
        name: 'Kỹ thuật phần mềm',
      })
      .expect(201)

    expect(response.body.data.name).toBe('Kỹ thuật phần mềm')
    expect(response.body.data.slug).toBe('ky-thuat-phan-mem')
    expect(response.body.data.status).toBe('ACTIVE')
    expect(response.body.data.parent_id).toBeNull()

    expect(model.create).toHaveBeenCalledWith(
      {
        name: 'Kỹ thuật phần mềm',
        slug: 'ky-thuat-phan-mem',
        parentId: null,
        description: null,
      },
      transaction,
    )
  })

  it('TC-CAT-025: Create child category successfully', async () => {
    const { app } = fixture()

    const response = await request(app)
      .post(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .send({
        name: 'Lập trình Java',
        parent_id: '1',
        description: 'Tài liệu Java',
      })
      .expect(201)

    expect(response.body.data.parent_id).toBe('1')
    expect(response.body.data.slug).toBe('lap-trinh-java')
  })

  it('TC-CAT-026: Return Location header', async () => {
    const { app } = fixture()

    const response = await request(app)
      .post(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .send({
        name: 'Toán học',
      })
      .expect(201)

    expect(response.headers.location).toBe(`${BASE_URL}/2`)
    expect(response.headers.etag).toBeDefined()
  })

  it('TC-CAT-027: Trim category name', async () => {
    const { app } = fixture()

    const response = await request(app)
      .post(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .send({
        name: '   Toán học   ',
      })
      .expect(201)

    expect(response.body.data.name).toBe('Toán học')
  })

  it('TC-CAT-028: Reject missing category name', async () => {
    const { app, model } = fixture()

    await request(app)
      .post(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .send({})
      .expect(422)

    expect(model.create).not.toHaveBeenCalled()
  })

  it('TC-CAT-029: Reject empty category name', async () => {
    const { app } = fixture()

    await request(app)
      .post(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .send({ name: '' })
      .expect(422)
  })

  it('TC-CAT-030: Reject whitespace-only name', async () => {
    const { app } = fixture()

    await request(app)
      .post(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .send({ name: '     ' })
      .expect(422)
  })

  it('TC-CAT-031: Reject name exceeding 255 characters', async () => {
    const { app } = fixture()

    await request(app)
      .post(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .send({ name: 'a'.repeat(256) })
      .expect(422)
  })

  it('TC-CAT-032: Reject duplicate slug', async () => {
    const { app, model, category } = fixture()

    model.findBySlug.mockResolvedValueOnce(category)

    await request(app)
      .post(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .send({ name: 'Giáo trình' })
      .expect(409)

    expect(model.create).not.toHaveBeenCalled()
  })

  it('TC-CAT-033: Reject nonexistent parent category', async () => {
    const { app, model } = fixture()

    model.findById.mockResolvedValueOnce(null)

    await request(app)
      .post(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .send({
        name: 'Danh mục con',
        parent_id: '999',
      })
      .expect(422)

    expect(model.create).not.toHaveBeenCalled()
  })

  it('TC-CAT-034: Reject inactive parent category', async () => {
    const { app, model } = fixture()

    model.findById.mockResolvedValueOnce(
      createMockCategory({
        status: 'INACTIVE',
      }),
    )

    await request(app)
      .post(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .send({
        name: 'Danh mục con',
        parent_id: '1',
      })
      .expect(409)

    expect(model.create).not.toHaveBeenCalled()
  })

  it('TC-CAT-035: Reject manually supplied status', async () => {
    const { app } = fixture()

    await request(app)
      .post(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .send({
        name: 'Toán học',
        status: 'INACTIVE',
      })
      .expect(422)
  })

  it('TC-CAT-036: Reject manually supplied slug', async () => {
    const { app } = fixture()

    await request(app)
      .post(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .send({
        name: 'Toán học',
        slug: 'toan-hoc',
      })
      .expect(422)
  })

  it('TC-CAT-037: Reject numeric parent ID', async () => {
    const { app } = fixture()

    await request(app)
      .post(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .send({
        name: 'Toán học',
        parent_id: 1,
      })
      .expect(422)
  })
})

// ========================================
// 8. API-008: Update category
// ========================================

describe('API-008 - PATCH /api/v1/categories/:category_id', () => {
  it('TC-CAT-038: Update category name successfully', async () => {
    const { app, etag } = fixture()

    const response = await request(app)
      .patch(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .send({
        name: 'Giáo trình đại học',
      })
      .expect(200)

    expect(response.body.data.name).toBe('Giáo trình đại học')
    expect(response.body.data.id).toBe('1')
    expect(response.body.data.slug).toBe('giao-trinh')
  })

  it('TC-CAT-039: Update category slug successfully', async () => {
    const { app, etag } = fixture()

    const response = await request(app)
      .patch(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .send({
        slug: 'giao-trinh-dai-hoc',
      })
      .expect(200)

    expect(response.body.data.slug).toBe('giao-trinh-dai-hoc')
  })

  it('TC-CAT-040: Update category description', async () => {
    const { app, etag } = fixture()

    const response = await request(app)
      .patch(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .send({
        description: 'Mô tả mới',
      })
      .expect(200)

    expect(response.body.data.description).toBe('Mô tả mới')
  })

  it('TC-CAT-041: Remove category description', async () => {
    const { app, etag } = fixture()

    const response = await request(app)
      .patch(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .send({
        description: null,
      })
      .expect(200)

    expect(response.body.data.description).toBeNull()
  })

  it('TC-CAT-042: Change parent category', async () => {
    const { app, model, category, etag } = fixture()

    model.findById.mockResolvedValueOnce(category).mockResolvedValueOnce(
      createMockCategory({
        id: '2',
        name: 'Danh mục cha mới',
      }),
    )

    const response = await request(app)
      .patch(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .send({
        parent_id: '2',
      })
      .expect(200)

    expect(response.body.data.parent_id).toBe('2')
    expect(model.wouldCreateCycle).toHaveBeenCalledOnce()
  })

  it('TC-CAT-043: Move category to root', async () => {
    const { app, model } = fixture()

    const child = createMockCategory({
      parentId: '2',
    })

    model.findById.mockResolvedValueOnce(child)

    const etag = generateCategoryETag(mapCategoryToDto(child))

    const response = await request(app)
      .patch(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .send({
        parent_id: null,
      })
      .expect(200)

    expect(response.body.data.parent_id).toBeNull()
  })

  it('TC-CAT-044: Reject empty update body', async () => {
    const { app, etag } = fixture()

    await request(app)
      .patch(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .send({})
      .expect(422)
  })

  it('TC-CAT-045: Reject self-referencing category', async () => {
    const { app, model, etag } = fixture()

    await request(app)
      .patch(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .send({
        parent_id: '1',
      })
      .expect(422)

    expect(model.update).not.toHaveBeenCalled()
  })

  it('TC-CAT-046: Reject hierarchy cycle', async () => {
    const { app, model, category, etag } = fixture()

    model.findById.mockResolvedValueOnce(category).mockResolvedValueOnce(
      createMockCategory({
        id: '3',
        parentId: '1',
      }),
    )

    model.wouldCreateCycle.mockResolvedValueOnce(true)

    await request(app)
      .patch(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .send({
        parent_id: '3',
      })
      .expect(422)

    expect(model.update).not.toHaveBeenCalled()
  })

  it('TC-CAT-047: Reject duplicate updated slug', async () => {
    const { app, model, etag } = fixture()

    model.findBySlug.mockResolvedValueOnce(
      createMockCategory({
        id: '2',
        slug: 'toan-hoc',
      }),
    )

    await request(app)
      .patch(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .send({
        slug: 'toan-hoc',
      })
      .expect(409)

    expect(model.update).not.toHaveBeenCalled()
  })

  it('TC-CAT-048: Reject nonexistent category', async () => {
    const { app, model, etag } = fixture()

    model.findById.mockResolvedValueOnce(null)

    await request(app)
      .patch(`${BASE_URL}/999`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .send({
        name: 'Tên mới',
      })
      .expect(404)
  })

  it('TC-CAT-049: Reject missing If-Match header', async () => {
    const { app, model } = fixture()

    await request(app)
      .patch(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .send({
        name: 'Tên mới',
      })
      .expect(428)

    expect(model.update).not.toHaveBeenCalled()
  })

  it('TC-CAT-050: Reject stale ETag', async () => {
    const { app, model } = fixture()

    await request(app)
      .patch(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', '"outdated-version"')
      .send({
        name: 'Tên mới',
      })
      .expect(412)

    expect(model.update).not.toHaveBeenCalled()
  })

  it('TC-CAT-051: Reject direct status modification', async () => {
    const { app, etag } = fixture()

    await request(app)
      .patch(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .send({
        status: 'INACTIVE',
      })
      .expect(422)
  })

  it('TC-CAT-052: Return new ETag after update', async () => {
    const { app, etag } = fixture()

    const response = await request(app)
      .patch(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .send({
        name: 'Tên danh mục mới',
      })
      .expect(200)

    expect(response.headers.etag).toBeDefined()
    expect(response.headers.etag).not.toBe(etag)
  })
})

// ========================================
// 9. API-009: Deactivate category
// ========================================

describe('API-009 - POST /api/v1/categories/:category_id/deactivate', () => {
  it('TC-CAT-053: Deactivate category successfully', async () => {
    const { app, model, etag } = fixture()

    const response = await request(app)
      .post(`${BASE_URL}/1/deactivate`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .send({
        reason: 'Không còn sử dụng',
      })
      .expect(200)

    expect(response.body.data.status).toBe('INACTIVE')
    expect(response.body.data.id).toBe('1')
    expect(model.deactivate).toHaveBeenCalledOnce()
  })

  it('TC-CAT-054: Deactivate without reason', async () => {
    const { app, etag } = fixture()

    const response = await request(app)
      .post(`${BASE_URL}/1/deactivate`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .send({})
      .expect(200)

    expect(response.body.data.status).toBe('INACTIVE')
  })

  it('TC-CAT-055: Reject category with active children', async () => {
    const { app, model, etag } = fixture()

    model.hasActiveChildren.mockResolvedValueOnce(true)

    await request(app)
      .post(`${BASE_URL}/1/deactivate`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .send({})
      .expect(409)

    expect(model.deactivate).not.toHaveBeenCalled()
  })

  it('TC-CAT-056: Allow category with existing products', async () => {
    const { app, model, etag } = fixture()

    model.countProducts.mockResolvedValueOnce(15)

    const response = await request(app)
      .post(`${BASE_URL}/1/deactivate`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .send({})
      .expect(200)

    expect(response.body.data.status).toBe('INACTIVE')
    expect(model.countProducts).toHaveBeenCalledOnce()
    expect(model.deactivate).toHaveBeenCalledOnce()
  })

  it('TC-CAT-057: Handle already inactive category', async () => {
    const { app, model } = fixture()

    const inactiveCategory = createMockCategory({
      status: 'INACTIVE',
    })

    model.findById.mockResolvedValueOnce(inactiveCategory)

    const etag = generateCategoryETag(mapCategoryToDto(inactiveCategory))

    const response = await request(app)
      .post(`${BASE_URL}/1/deactivate`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .send({})
      .expect(200)

    expect(response.body.data.status).toBe('INACTIVE')
    expect(model.deactivate).not.toHaveBeenCalled()
  })

  it('TC-CAT-058: Reject nonexistent category', async () => {
    const { app, model, etag } = fixture()

    model.findById.mockResolvedValueOnce(null)

    await request(app)
      .post(`${BASE_URL}/999/deactivate`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .send({})
      .expect(404)
  })

  it('TC-CAT-059: Reject missing If-Match header', async () => {
    const { app, model } = fixture()

    await request(app)
      .post(`${BASE_URL}/1/deactivate`)
      .set('Cookie', TEST_COOKIE)
      .send({})
      .expect(428)

    expect(model.deactivate).not.toHaveBeenCalled()
  })

  it('TC-CAT-060: Reject stale ETag', async () => {
    const { app, model } = fixture()

    await request(app)
      .post(`${BASE_URL}/1/deactivate`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', '"stale-version"')
      .send({})
      .expect(412)

    expect(model.deactivate).not.toHaveBeenCalled()
  })

  it('TC-CAT-061: Reject invalid reason type', async () => {
    const { app, etag } = fixture()

    await request(app)
      .post(`${BASE_URL}/1/deactivate`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .send({
        reason: 123,
      })
      .expect(422)
  })

  it('TC-CAT-062: Reject unknown body fields', async () => {
    const { app, etag } = fixture()

    await request(app)
      .post(`${BASE_URL}/1/deactivate`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .send({
        reason: 'Không còn sử dụng',
        status: 'DELETED',
      })
      .expect(422)
  })
})

// ========================================
// 10. Error handling
// ========================================

describe('PRO-01 - Error handling', () => {
  it('TC-CAT-063: Reject malformed JSON', async () => {
    const { app } = fixture()

    await request(app)
      .post(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .set('Content-Type', 'application/json')
      .send('{"name":')
      .expect(400)
  })

  it('TC-CAT-064: Return request ID header', async () => {
    const { app } = fixture()

    const response = await request(app)
      .get(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .expect(200)

    expect(response.headers['x-request-id']).toBeDefined()
  })

  it('TC-CAT-065: Return validation error structure', async () => {
    const { app } = fixture()

    const response = await request(app)
      .post(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .send({
        name: '',
      })
      .expect(422)

    expect(response.body.error).toBeDefined()
    expect(response.body.error.message).toBeDefined()
    expect(response.body.error.requestId).toBeDefined()
  })

  it('TC-CAT-066: Reject unsupported PUT request', async () => {
    const { app } = fixture()

    await request(app)
      .put(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .expect(404)
  })
})

// ========================================
// 11. Authentication
// ========================================

describe('PRO-01 - Authentication', () => {
  it('TC-CAT-067: Reject unauthenticated category list', async () => {
    const { app, model } = fixture()

    await request(app).get(BASE_URL).expect(401)

    expect(model.list).not.toHaveBeenCalled()
  })

  it('TC-CAT-068: Reject unauthenticated category detail', async () => {
    const { app, model } = fixture()

    await request(app).get(`${BASE_URL}/1`).expect(401)

    expect(model.findById).not.toHaveBeenCalled()
  })

  it('TC-CAT-069: Reject unauthenticated category creation', async () => {
    const { app, model } = fixture()

    await request(app)
      .post(BASE_URL)
      .send({ name: 'Danh mục thử nghiệm' })
      .expect(401)

    expect(model.create).not.toHaveBeenCalled()
  })

  it('TC-CAT-070: Reject unauthenticated category update', async () => {
    const { app, model, etag } = fixture()

    await request(app)
      .patch(`${BASE_URL}/1`)
      .set('If-Match', etag)
      .send({ name: 'Danh mục thử nghiệm' })
      .expect(401)

    expect(model.update).not.toHaveBeenCalled()
  })

  it('TC-CAT-071: Reject unauthenticated deactivation', async () => {
    const { app, model, etag } = fixture()

    await request(app)
      .post(`${BASE_URL}/1/deactivate`)
      .set('If-Match', etag)
      .send({})
      .expect(401)

    expect(model.deactivate).not.toHaveBeenCalled()
  })

  it('TC-CAT-072: Reject invalid session', async () => {
    const { app, model } = fixture()

    await request(app)
      .get(BASE_URL)
      .set('Cookie', `${SESSION_COOKIE}=invalid-session`)
      .expect(401)

    expect(model.list).not.toHaveBeenCalled()
  })

  it('TC-CAT-073: Reject cross-site write request', async () => {
    const { app, model } = fixture()

    const response = await request(app)
      .post(BASE_URL)
      .set('Cookie', TEST_COOKIE)
      .set('Origin', 'https://untrusted.example')
      .set('Sec-Fetch-Site', 'cross-site')
      .send({ name: 'Danh mục thử nghiệm' })
      .expect(403)

    expect(response.body.error.code).toBe('CSRF_REJECTED')
    expect(model.create).not.toHaveBeenCalled()
  })
})

describe('POST /api/v1/categories/:category_id/reactivate', () => {
  function setup(parentId: string | null = null) {
    const f = fixture()
    const row = createMockCategory({ status: 'INACTIVE', parentId })
    f.model.findById.mockResolvedValue(row)
    const version = generateCategoryETag(mapCategoryToDto(row))
    const post = (id = '1') =>
      request(f.app)
        .post(`${BASE_URL}/${id}/reactivate`)
        .set('Cookie', TEST_COOKIE)
    return { ...f, row, version, post }
  }

  it('TC-CAT-074: Reactivate a root without changing children or products', async () => {
    const f = setup()
    const res = await f.post().set('If-Match', f.version).send({}).expect(200)
    expect(res.body.data).toMatchObject({
      id: '1',
      status: 'ACTIVE',
      slug: f.row.slug,
      parent_id: null,
    })
    expect(res.headers.etag).toBe(generateCategoryETag(res.body.data))
    expect(res.headers.etag).not.toBe(f.version)
    expect(f.model.reactivate).toHaveBeenCalledOnce()
    expect(f.model.reactivate).toHaveBeenCalledWith(f.row, f.transaction)
    expect(f.model.update).not.toHaveBeenCalled()
    expect(f.model.countProducts).not.toHaveBeenCalled()
  })

  it('TC-CAT-075: Reactivate child of an active parent', async () => {
    const f = setup('2')
    f.model.findById
      .mockResolvedValueOnce(f.row)
      .mockResolvedValueOnce(createMockCategory({ id: '2' }))
    const res = await f.post().set('If-Match', f.version).send({}).expect(200)
    expect(res.body.data).toMatchObject({ status: 'ACTIVE', parent_id: '2' })
    expect(f.model.findById).toHaveBeenCalledWith('2', f.transaction)
  })

  it('TC-CAT-076: Reject inactive parent', async () => {
    const f = setup('2')
    f.model.findById
      .mockResolvedValueOnce(f.row)
      .mockResolvedValueOnce(
        createMockCategory({ id: '2', status: 'INACTIVE' }),
      )
    await f.post().set('If-Match', f.version).send({}).expect(409)
    expect(f.model.reactivate).not.toHaveBeenCalled()
  })

  it('TC-CAT-077: Reject missing parent', async () => {
    const f = setup('2')
    f.model.findById.mockResolvedValueOnce(f.row).mockResolvedValueOnce(null)
    await f.post().set('If-Match', f.version).send({}).expect(422)
    expect(f.model.reactivate).not.toHaveBeenCalled()
  })

  it('TC-CAT-078: Reject already active category', async () => {
    const f = setup()
    f.model.findById.mockResolvedValue(f.category)
    await f.post().set('If-Match', f.etag).send({}).expect(409)
    expect(f.model.reactivate).not.toHaveBeenCalled()
  })

  it('TC-CAT-079: Reject missing category', async () => {
    const f = setup()
    f.model.findById.mockResolvedValue(null)
    await f.post().set('If-Match', f.version).send({}).expect(404)
    expect(f.model.reactivate).not.toHaveBeenCalled()
  })

  it('TC-CAT-080: Require If-Match', async () => {
    const f = setup()
    await f.post().send({}).expect(428)
    expect(f.model.reactivate).not.toHaveBeenCalled()
  })

  it('TC-CAT-081: Reject stale version after another edit', async () => {
    const f = setup()
    f.model.findById.mockResolvedValue(
      createMockCategory({ status: 'INACTIVE', name: 'Tên khác' }),
    )
    await f.post().set('If-Match', f.version).send({}).expect(412)
    expect(f.model.reactivate).not.toHaveBeenCalled()
  })

  it('TC-CAT-082: Reject supplied status', async () => {
    const f = setup()
    await f
      .post()
      .set('If-Match', f.version)
      .send({ status: 'ACTIVE' })
      .expect(422)
    expect(f.model.reactivate).not.toHaveBeenCalled()
  })

  it('TC-CAT-083: Reject BIGINT overflow', async () => {
    const f = setup()
    await f
      .post('9223372036854775808')
      .set('If-Match', f.version)
      .send({})
      .expect(422)
    expect(f.model.reactivate).not.toHaveBeenCalled()
  })

  it('TC-CAT-084: Require authentication', async () => {
    const f = setup()
    await request(f.app)
      .post(`${BASE_URL}/1/reactivate`)
      .set('If-Match', f.version)
      .send({})
      .expect(401)
    expect(f.model.reactivate).not.toHaveBeenCalled()
  })

  it('TC-CAT-085: Reject cross-site write', async () => {
    const f = setup()
    await f
      .post()
      .set('Origin', 'https://untrusted.example')
      .set('If-Match', f.version)
      .send({})
      .expect(403)
    expect(f.model.reactivate).not.toHaveBeenCalled()
  })
})

describe('DELETE /api/v1/categories/:category_id', () => {
  function setupInactive() {
    const f = fixture()
    const row = createMockCategory({ status: 'INACTIVE' })
    const version = generateCategoryETag(mapCategoryToDto(row))
    f.model.findById.mockResolvedValue(row)
    return { ...f, row, version }
  }

  it('TC-CAT-086: Delete inactive empty leaf category successfully', async () => {
    const { app, model, row, transaction, version } = setupInactive()

    await request(app)
      .delete(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', version)
      .expect(204)

    expect(model.hasChildren).toHaveBeenCalledWith('1', transaction)
    expect(model.countProducts).toHaveBeenCalledWith('1', transaction)
    expect(model.remove).toHaveBeenCalledWith(row, transaction)
  })

  it('TC-CAT-087: Reject deleting active category', async () => {
    const { app, model, etag } = fixture()

    const response = await request(app)
      .delete(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', etag)
      .expect(409)

    expect(response.body.error.message).toContain('ngừng sử dụng')
    expect(model.remove).not.toHaveBeenCalled()
  })

  it('TC-CAT-088: Reject deleting category with child categories', async () => {
    const { app, model, version } = setupInactive()
    model.hasChildren.mockResolvedValueOnce(true)

    const response = await request(app)
      .delete(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', version)
      .expect(409)

    expect(response.body.error.message).toContain('danh mục con')
    expect(model.remove).not.toHaveBeenCalled()
  })

  it('TC-CAT-089: Reject deleting category with linked products', async () => {
    const { app, model, version } = setupInactive()
    model.countProducts.mockResolvedValueOnce(3)

    const response = await request(app)
      .delete(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', version)
      .expect(409)

    expect(response.body.error.message).toContain('3 ấn phẩm liên kết')
    expect(model.remove).not.toHaveBeenCalled()
  })

  it('TC-CAT-090: Require If-Match header when deleting category', async () => {
    const { app, model } = setupInactive()

    await request(app)
      .delete(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .expect(428)

    expect(model.remove).not.toHaveBeenCalled()
  })

  it('TC-CAT-091: Reject stale ETag when deleting category', async () => {
    const { app, model } = setupInactive()

    await request(app)
      .delete(`${BASE_URL}/1`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', '"stale-etag"')
      .expect(412)

    expect(model.remove).not.toHaveBeenCalled()
  })

  it('TC-CAT-092: Reject deleting missing category', async () => {
    const { app, model, version } = setupInactive()
    model.findById.mockResolvedValueOnce(null)

    await request(app)
      .delete(`${BASE_URL}/999`)
      .set('Cookie', TEST_COOKIE)
      .set('If-Match', version)
      .expect(404)

    expect(model.remove).not.toHaveBeenCalled()
  })
})
