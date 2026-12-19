// Kiểm tra dữ liệu đầu vào API kiểm kê. Trường lạ → 422 (API_Specification §2).
import { z } from 'zod'
import { ID_PATTERN } from '../stock-adjustment/schemas.js'
import { STOCKTAKE_SCOPES, STOCKTAKE_STATUSES } from './types.js'

const id = (label: string) =>
  z
    .string({ error: `Thiếu ${label}.` })
    .regex(ID_PATTERN, `${label} không hợp lệ.`)

/** Giới hạn mỗi request (API_Specification: đề xuất 500 dòng). Phạm vi FULL do server tự lấy. */
const MAX_ITEMS = 500
const MAX_QTY = 1_000_000

const version = z
  .number({ error: 'Thiếu version của phiếu kiểm kê.' })
  .int()
  .positive()

const scope = z.enum(STOCKTAKE_SCOPES, {
  error: 'Phạm vi kiểm kê phải là FULL hoặc PARTIAL.',
})

const note = z
  .string()
  .trim()
  .max(1000, 'Ghi chú tối đa 1000 ký tự.')
  .nullable()
  .optional()
  .transform((v) => v || null)

/** Cho PATCH: không gửi = giữ nguyên, chuỗi rỗng/null = xóa. */
const noteKeep = z
  .string()
  .trim()
  .max(1000, 'Ghi chú tối đa 1000 ký tự.')
  .nullable()
  .optional()
  .transform((v) => (v === undefined ? undefined : v || null))

const variantIds = z
  .array(id('Mã SKU'), { error: 'Danh sách SKU không hợp lệ.' })
  .max(MAX_ITEMS, `Phiếu kiểm kê theo SKU tối đa ${MAX_ITEMS} SKU.`)
  .superRefine((rows, ctx) => {
    const seen = new Set<string>()
    rows.forEach((row, index) => {
      if (seen.has(row))
        ctx.addIssue({
          code: 'custom',
          path: [index],
          message: 'Không được trùng SKU trong cùng phiếu kiểm kê.',
        })
      seen.add(row)
    })
  })

/** PARTIAL cần ít nhất một SKU; FULL lấy toàn bộ SKU của kho nên không nhận variant_ids. */
function scopeRule(
  v: { scope?: string; variant_ids?: string[] | null },
  ctx: z.RefinementCtx,
) {
  if (v.scope === 'FULL' && v.variant_ids?.length)
    ctx.addIssue({
      code: 'custom',
      path: ['variant_ids'],
      message:
        'Kiểm kê toàn kho không chọn SKU; hệ thống lấy toàn bộ SKU của kho.',
    })
  if (
    v.scope === 'PARTIAL' &&
    v.variant_ids !== undefined &&
    !v.variant_ids?.length
  )
    ctx.addIssue({
      code: 'custom',
      path: ['variant_ids'],
      message: 'Kiểm kê theo SKU cần chọn ít nhất một SKU.',
    })
}

export const createStocktakeBody = z
  .object({
    warehouse_id: id('Kho kiểm kê'),
    scope,
    variant_ids: variantIds.nullable().optional(),
    note,
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.scope === 'PARTIAL' && !v.variant_ids?.length)
      ctx.addIssue({
        code: 'custom',
        path: ['variant_ids'],
        message: 'Kiểm kê theo SKU cần chọn ít nhất một SKU.',
      })
    scopeRule(v, ctx)
  })
  .transform((v) => ({ ...v, variant_ids: v.variant_ids ?? null }))

/** PATCH (API-046): kho không đổi được sau khi tạo. */
export const updateStocktakeBody = z
  .object({
    version,
    scope: scope.optional(),
    variant_ids: variantIds.optional(),
    note: noteKeep,
  })
  .strict()
  .superRefine(scopeRule)

export const countsBody = z
  .object({
    version,
    items: z
      .array(
        z
          .object({
            variant_id: id('Mã SKU'),
            counted_qty: z
              .number({ error: 'Số lượng thực đếm phải là số nguyên ≥ 0.' })
              .int('Số lượng thực đếm phải là số nguyên ≥ 0.')
              .min(0, 'Số lượng thực đếm phải là số nguyên ≥ 0.')
              .max(
                MAX_QTY,
                `Số lượng thực đếm tối đa ${MAX_QTY.toLocaleString('vi-VN')}.`,
              )
              .nullable(),
            note: noteKeep,
          })
          .strict(),
        { error: 'Danh sách kiểm đếm không hợp lệ.' },
      )
      .min(1, 'Cần ít nhất một dòng kiểm đếm.')
      .max(MAX_ITEMS, `Mỗi lần ghi nhận tối đa ${MAX_ITEMS} dòng.`)
      .superRefine((rows, ctx) => {
        const seen = new Set<string>()
        rows.forEach((row, index) => {
          if (seen.has(row.variant_id))
            ctx.addIssue({
              code: 'custom',
              path: [index, 'variant_id'],
              message: 'Không được trùng SKU trong cùng lần ghi nhận.',
            })
          seen.add(row.variant_id)
        })
      }),
  })
  .strict()

export const submitBody = z.object({ version }).strict()

export const reviewBody = z
  .object({
    version,
    decision: z.enum(['APPROVED', 'REJECTED'], {
      error: 'Quyết định phải là APPROVED hoặc REJECTED.',
    }),
    review_note: note,
  })
  .strict()
  .refine((v) => v.decision !== 'REJECTED' || v.review_note, {
    path: ['review_note'],
    message: 'Vui lòng nhập lý do từ chối.',
  })

export const cancelBody = z
  .object({
    version,
    reason: z
      .string({ error: 'Vui lòng nhập lý do hủy phiếu.' })
      .trim()
      .min(1, 'Vui lòng nhập lý do hủy phiếu.')
      .max(1000, 'Lý do hủy tối đa 1000 ký tự.'),
  })
  .strict()

export const listStocktakeQuery = z
  .object({
    warehouse_id: id('Kho').optional(),
    status: z.enum(STOCKTAKE_STATUSES).optional(),
    page: z.coerce.number().int().min(1).max(100000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict()

export const detailQuery = z
  .object({
    discrepancies_only: z
      .enum(['true', 'false'], {
        error: 'discrepancies_only phải là true hoặc false.',
      })
      .optional()
      .transform((v) => v === 'true'),
  })
  .strict()
