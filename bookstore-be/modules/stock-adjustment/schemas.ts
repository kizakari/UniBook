// Kiểm tra dữ liệu đầu vào API điều chỉnh tồn kho. Trường lạ → 422 (API_Specification §2).
import { z } from 'zod'
import { ADJUSTMENT_STATUSES, REASON_CODES } from './types.js'

export const ID_PATTERN = /^[1-9][0-9]{0,17}$/
const id = (label: string) =>
  z
    .string({ error: `Thiếu ${label}.` })
    .regex(ID_PATTERN, `${label} không hợp lệ.`)

const MAX_ITEMS = 200
const MAX_DELTA = 1_000_000

const reason = z
  .string({ error: 'Vui lòng nhập nội dung lý do điều chỉnh.' })
  .trim()
  .min(1, 'Vui lòng nhập nội dung lý do điều chỉnh.')
  .max(1000, 'Nội dung lý do tối đa 1000 ký tự.')

const reasonCode = z.enum(REASON_CODES, {
  error: 'Mã lý do điều chỉnh không hợp lệ.',
})

const version = z
  .number({ error: 'Thiếu version của đề xuất.' })
  .int()
  .positive()

const item = z
  .object({
    variant_id: id('Mã SKU'),
    delta: z
      .number({ error: 'Số lượng điều chỉnh phải là số nguyên khác 0.' })
      .int('Số lượng điều chỉnh phải là số nguyên khác 0.')
      .refine((v) => v !== 0, 'Số lượng điều chỉnh phải là số nguyên khác 0.')
      .refine(
        (v) => Math.abs(v) <= MAX_DELTA,
        `Số lượng điều chỉnh tối đa ${MAX_DELTA.toLocaleString('vi-VN')}.`,
      ),
    note: z
      .string()
      .trim()
      .max(500, 'Ghi chú tối đa 500 ký tự.')
      .nullable()
      .optional()
      .transform((v) => v || null),
  })
  .strict()

const items = z
  .array(item, { error: 'Danh sách SKU điều chỉnh không hợp lệ.' })
  .min(1, 'Đề xuất phải có ít nhất một dòng SKU điều chỉnh.')
  .max(MAX_ITEMS, `Đề xuất tối đa ${MAX_ITEMS} dòng SKU.`)
  .superRefine((rows, ctx) => {
    const seen = new Set<string>()
    rows.forEach((row, index) => {
      if (seen.has(row.variant_id))
        ctx.addIssue({
          code: 'custom',
          path: [index, 'variant_id'],
          message: 'Không được trùng SKU trong cùng đề xuất.',
        })
      seen.add(row.variant_id)
    })
  })

export const createAdjustmentBody = z
  .object({
    warehouse_id: id('Kho điều chỉnh'),
    stocktake_id: id('Phiếu kiểm kê').nullable().optional().default(null),
    reason_code: reasonCode,
    reason,
    items,
  })
  .strict()

/** PATCH (API-048): kho không đổi được sau khi tạo. */
export const updateAdjustmentBody = z
  .object({
    version,
    reason_code: reasonCode.optional(),
    reason: reason.optional(),
    items: items.optional(),
  })
  .strict()

export const submitBody = z.object({ version }).strict()

export const reviewBody = z
  .object({
    version,
    decision: z.enum(['APPROVED', 'REJECTED'], {
      error: 'Quyết định phải là APPROVED hoặc REJECTED.',
    }),
    review_note: z
      .string()
      .trim()
      .max(1000, 'Ghi chú duyệt tối đa 1000 ký tự.')
      .nullable()
      .optional()
      .transform((v) => v || null),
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
      .string({ error: 'Vui lòng nhập lý do hủy đề xuất.' })
      .trim()
      .min(1, 'Vui lòng nhập lý do hủy đề xuất.')
      .max(1000, 'Lý do hủy tối đa 1000 ký tự.'),
  })
  .strict()

export const listAdjustmentQuery = z
  .object({
    warehouse_id: id('Kho').optional(),
    status: z.enum(ADJUSTMENT_STATUSES).optional(),
    page: z.coerce.number().int().min(1).max(100000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict()
