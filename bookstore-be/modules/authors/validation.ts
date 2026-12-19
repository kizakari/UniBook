import { z } from 'zod'

const name = z
  .string()
  .trim()
  .min(1, 'Vui lòng nhập tên tác giả.')
  .max(255, 'Tên tối đa 255 ký tự.')
const bio = z.string().trim().nullable().optional()
const id = z
  .string()
  .regex(/^[1-9]\d{0,18}$/)
  .refine(
    (value) => value.length < 19 || value <= '9223372036854775807',
    'Mã tác giả vượt giới hạn BIGINT.',
  )

export const authorParams = z.strictObject({ author_id: id })
export const authorQuery = z.strictObject({
  keyword: z.string().trim().max(255).optional(),
  page: z
    .string()
    .regex(/^[1-9]\d{0,8}$/)
    .transform(Number)
    .default(1),
  limit: z
    .string()
    .regex(/^[1-9]\d{0,2}$/)
    .transform(Number)
    .pipe(z.number().max(100))
    .default(20),
})
export const matchQuery = z.strictObject({ name })
export const createAuthor = z.strictObject({ name, bio })
export const patchAuthor = createAuthor
  .partial()
  .refine(
    (input) => input.name !== undefined || input.bio !== undefined,
    'Cần cung cấp ít nhất một trường.',
  )
export type AuthorQuery = z.infer<typeof authorQuery>
export type CreateInput = z.infer<typeof createAuthor>
export type PatchInput = z.infer<typeof patchAuthor>
