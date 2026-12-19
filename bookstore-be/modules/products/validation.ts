import { z } from 'zod'

export const id = z
  .string()
  .regex(/^[1-9]\d{0,18}$/)
  .refine((v) => v.length < 19 || v <= '9223372036854775807')
const text = (max: number) => z.string().trim().min(1).max(max)
const optional = (max: number) =>
  z.string().trim().max(max).nullable().optional()
const positive = z.number().int().positive().max(2147483647)
const queryInt = z
  .string()
  .regex(/^[1-9]\d{0,8}$/)
  .transform(Number)
const variantStatus = z.enum(['ACTIVE', 'INACTIVE'])
const kind = z.enum(['PHYSICAL', 'DIGITAL'])
const format = z.enum(['PAPERBACK', 'HARDCOVER', 'PDF', 'EPUB'])
export const paging = z.strictObject({
  page: queryInt.default(1),
  limit: queryInt.pipe(z.number().max(100)).default(20),
})
export const variantList = paging.extend({ status: variantStatus.optional() })
export const filters = paging.extend({
  keyword: text(255).optional(),
  category_id: id.optional(),
  author_id: id.optional(),
  status: z.enum(['DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED']).optional(),
  variant_type: kind.optional(),
  format: format.optional(),
  publisher: text(255).optional(),
  publication_year: queryInt.optional(),
  language: text(20).optional(),
})
export const authors = z.strictObject({
  authors: z
    .array(
      z.strictObject({
        author_id: id,
        role: text(30),
        author_order: positive,
      }),
    )
    .refine(
      (rows) => new Set(rows.map((a) => a.author_id)).size === rows.length,
      'Tác giả không được trùng lặp.',
    ),
})
const product = z.strictObject({
  title: text(255),
  category_id: id,
  description: optional(100000),
  publisher: optional(255),
  language: optional(20),
  edition: optional(100),
  publication_year: positive.nullable().optional(),
})
const changed = (v: object) => Object.keys(v).length > 0
export const create = product.extend({
  authors: authors.shape.authors.default([]),
})
export const update = product
  .extend({ slug: text(255).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/) })
  .partial()
  .refine(changed)
export const restore = z.strictObject({ reason: optional(1000) }).default({})
export const status = z.strictObject({
  status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']),
  reason: optional(1000),
})
export const skuStatus = status.extend({ status: variantStatus })
const attrs = z.strictObject({
  format,
  price: z
    .string()
    .regex(/^(0|[1-9]\d{0,12})(\.\d{1,2})?$/, 'Giá không hợp lệ.'),
  isbn: optional(20),
  weight_grams: positive.nullable().optional(),
  page_count: positive.nullable().optional(),
})
export const variant = attrs.extend({ sku: text(50), variant_type: kind })
export const editVariant = attrs.partial().refine(changed)
const order = z.number().int().min(0).max(2147483647)
export const image = z.strictObject({
  variant_id: id.optional(),
  alt_text: optional(255),
  image_type: z.enum([
    'COVER',
    'BACK_COVER',
    'SPINE',
    'SAMPLE',
    'CONTENTS',
    'OTHER',
  ]),
  sort_order: z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(order)
    .default(0),
  is_primary: z
    .enum(['true', 'false'])
    .transform((x) => x === 'true')
    .default(false),
})
export const display = z.strictObject({
  images: z
    .array(
      z.strictObject({
        image_id: id,
        sort_order: order,
        is_primary: z.boolean(),
        alt_text: optional(255),
      }),
    )
    .min(1),
})
export const upload = z.strictObject({ version_notes: optional(5000) })
export const asset = upload
  .extend({ is_active: z.boolean().optional() })
  .refine(changed)
