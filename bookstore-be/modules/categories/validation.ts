import { z } from 'zod'

import type {
  CategoryParams,
  CreateCategoryInput,
  DeactivateCategoryInput,
  ListCategoriesQuery,
  UpdateCategoryInput,
} from './types.js'

// ========================================
// 1. Shared validation schemas
// ========================================

const idSchema = z
  .string()
  .regex(/^[1-9]\d*$/, 'ID phải là số nguyên dương')
  .refine(
    (value) =>
      value.length < 19 ||
      (value.length === 19 && value <= '9223372036854775807'),
    'ID vượt quá phạm vi BIGINT',
  )

const nameSchema = z
  .string()
  .trim()
  .min(1, 'Tên danh mục không được để trống')
  .max(255, 'Tên danh mục không được vượt quá 255 ký tự')

const slugSchema = z
  .string()
  .trim()
  .min(1, 'Slug không được để trống')
  .max(255, 'Slug không được vượt quá 255 ký tự')

const descriptionSchema = z.string().trim().nullable()

const statusSchema = z.enum(['ACTIVE', 'INACTIVE'])

const positiveIntegerSchema = z
  .string()
  .regex(/^[1-9]\d*$/, 'Giá trị phải là số nguyên dương')
  .transform(Number)
  .pipe(z.number().int().positive())

// ========================================
// 2. Category path parameters
// ========================================

export const categoryParamsSchema = z.strictObject({
  category_id: idSchema,
}) satisfies z.ZodType<CategoryParams>

// ========================================
// 3. API-006: Get categories
// ========================================

export const listCategoriesQuerySchema = z.strictObject({
  keyword: z.string().trim().optional(),
  status: statusSchema.optional(),
  parent_id: idSchema.optional(),
  page: positiveIntegerSchema.default(1),
  limit: positiveIntegerSchema
    .pipe(z.number().max(100, 'Limit không được vượt quá 100'))
    .default(20),
}) satisfies z.ZodType<ListCategoriesQuery>

// ========================================
// 4. API-007: Create category
// ========================================

export const createCategorySchema = z.strictObject({
  name: nameSchema,
  parent_id: idSchema.nullable().optional(),
  description: descriptionSchema.optional(),
}) satisfies z.ZodType<CreateCategoryInput>

// ========================================
// 5. API-008: Update category
// ========================================

export const updateCategorySchema = z
  .strictObject({
    name: nameSchema.optional(),
    parent_id: idSchema.nullable().optional(),
    description: descriptionSchema.optional(),
    slug: slugSchema.optional(),
  })
  .refine(
    (data) => Object.values(data).some((value) => value !== undefined),
    'Phải cung cấp ít nhất một trường cần cập nhật',
  ) satisfies z.ZodType<UpdateCategoryInput>

// ========================================
// 6. API-009: Deactivate category
// ========================================

export const deactivateCategorySchema = z
  .strictObject({
    reason: z.string().trim().optional(),
  })
  .default({}) satisfies z.ZodType<DeactivateCategoryInput>

export const reactivateCategorySchema = z.strictObject({}).default({})
