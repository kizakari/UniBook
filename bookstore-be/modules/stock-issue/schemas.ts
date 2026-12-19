import { z } from 'zod'
import { ISSUE_STATUSES, ISSUE_TYPES, REVIEW_DECISIONS } from './types.js'

export const ID_PATTERN = /^\d{1,19}$/
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

const idField = (label: string) =>
  z
    .union([z.string(), z.number().int().positive()])
    .transform((v) => String(v).trim())
    .refine((v) => ID_PATTERN.test(v), `${label} không hợp lệ.`)

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự.`)
    .transform((v) => v || null)
    .nullable()
    .optional()
    .transform((v) => v ?? null)

const versionField = z.coerce
  .number()
  .int('Phiên bản phải là số nguyên.')
  .positive('Phiên bản không hợp lệ.')

const lineSchema = z
  .object({
    variant_id: idField('Biến thể ấn phẩm'),
    requested_qty: z.coerce
      .number()
      .int('Số lượng yêu cầu phải là số nguyên.')
      .positive('Số lượng yêu cầu phải lớn hơn 0.'),
    note: optionalText(500),
  })
  .strict()

function uniqueVariants(items: { variant_id: string }[]) {
  const seen = new Set<string>()
  for (const item of items) {
    if (seen.has(item.variant_id)) return false
    seen.add(item.variant_id)
  }
  return true
}

export const listIssueQuery = z
  .object({
    keyword: z
      .string()
      .trim()
      .max(100)
      .transform((v) => v || undefined)
      .optional(),
    warehouse_id: z
      .string()
      .trim()
      .refine((v) => !v || ID_PATTERN.test(v), 'Mã kho xuất không hợp lệ.')
      .transform((v) => v || undefined)
      .optional(),
    issue_type: z
      .enum(ISSUE_TYPES)
      .or(z.literal(''))
      .transform((v) => (v ? v : undefined))
      .optional(),
    destination_warehouse_id: z
      .string()
      .trim()
      .refine((v) => !v || ID_PATTERN.test(v), 'Mã kho đích không hợp lệ.')
      .transform((v) => v || undefined)
      .optional(),
    status: z
      .enum(ISSUE_STATUSES)
      .or(z.literal(''))
      .transform((v) => (v ? v : undefined))
      .optional(),
    from: z
      .string()
      .trim()
      .refine((v) => !v || DATE_PATTERN.test(v), 'Ngày bắt đầu không hợp lệ.')
      .transform((v) => v || undefined)
      .optional(),
    to: z
      .string()
      .trim()
      .refine((v) => !v || DATE_PATTERN.test(v), 'Ngày kết thúc không hợp lệ.')
      .transform((v) => v || undefined)
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict()
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    message: 'Từ ngày phải nhỏ hơn hoặc bằng Đến ngày.',
    path: ['from'],
  })

export const createIssueBody = z
  .object({
    issue_type: z.enum(ISSUE_TYPES),
    warehouse_id: idField('Kho xuất'),
    destination_warehouse_id: z
      .union([idField('Kho đích'), z.null()])
      .optional()
      .transform((v) => v ?? null),
    recipient: optionalText(255),
    purpose: optionalText(1000),
    disposal_reason: optionalText(1000),
    note: optionalText(2000),
    items: z
      .array(lineSchema)
      .min(1, 'Cần chọn ít nhất một SKU để tạo yêu cầu xuất kho.')
      .refine(
        uniqueVariants,
        'Mỗi SKU chỉ được xuất hiện một lần trong phiếu.',
      ),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.issue_type === 'INTERNAL_TRANSFER') {
      if (!data.destination_warehouse_id) {
        ctx.addIssue({
          code: 'custom',
          path: ['destination_warehouse_id'],
          message: 'Vui lòng chọn kho đích cho yêu cầu chuyển kho.',
        })
      } else if (data.destination_warehouse_id === data.warehouse_id) {
        ctx.addIssue({
          code: 'custom',
          path: ['destination_warehouse_id'],
          message: 'Kho đích phải khác kho xuất.',
        })
      }
    } else if (data.destination_warehouse_id !== null) {
      ctx.addIssue({
        code: 'custom',
        path: ['destination_warehouse_id'],
        message: 'Chỉ yêu cầu chuyển kho mới được chọn kho đích.',
      })
    }

    if (data.issue_type === 'INTERNAL_ALLOCATION') {
      if (!data.recipient) {
        ctx.addIssue({
          code: 'custom',
          path: ['recipient'],
          message: 'Vui lòng nhập đơn vị / người nhận cấp phát.',
        })
      }
      if (!data.purpose) {
        ctx.addIssue({
          code: 'custom',
          path: ['purpose'],
          message: 'Vui lòng nhập mục đích cấp phát.',
        })
      }
    }

    if (data.issue_type === 'DAMAGED_GOODS_DISPOSAL' && !data.disposal_reason) {
      ctx.addIssue({
        code: 'custom',
        path: ['disposal_reason'],
        message: 'Vui lòng nhập lý do xuất hủy hàng hỏng.',
      })
    }
  })

export const updateIssueBody = z
  .object({
    version: versionField,
    warehouse_id: idField('Kho xuất').optional(),
    destination_warehouse_id: z
      .union([idField('Kho đích'), z.null()])
      .optional(),
    recipient: optionalText(255).optional(),
    purpose: optionalText(1000).optional(),
    disposal_reason: optionalText(1000).optional(),
    note: optionalText(2000).optional(),
    items: z
      .array(lineSchema)
      .min(1, 'Cần có ít nhất một dòng SKU.')
      .refine(uniqueVariants, 'Mỗi SKU chỉ được xuất hiện một lần trong phiếu.')
      .optional(),
  })
  .strict()

export const submitIssueBody = z.object({ version: versionField }).strict()

export const reviewIssueBody = z
  .object({
    version: versionField,
    decision: z.enum(REVIEW_DECISIONS),
    note: optionalText(1000),
  })
  .strict()

export const cancelIssueBody = z
  .object({
    version: versionField,
    reason: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập lý do hủy yêu cầu.')
      .max(1000, 'Lý do tối đa 1000 ký tự.'),
  })
  .strict()

export const closeIssueBody = z
  .object({
    version: versionField,
    reason: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập lý do đóng phần còn lại.')
      .max(1000, 'Lý do tối đa 1000 ký tự.'),
  })
  .strict()

export const createIssueBatchBody = z
  .object({
    note: optionalText(1000),
    items: z
      .array(
        z
          .object({
            issue_item_id: idField('Dòng SKU'),
            planned_qty: z.coerce
              .number()
              .int('Số lượng kế hoạch phải là số nguyên.')
              .positive('Số lượng kế hoạch phải lớn hơn 0.'),
            note: optionalText(500),
          })
          .strict(),
      )
      .min(1, 'Cần chọn ít nhất một dòng SKU cho lô xuất.'),
  })
  .strict()

export const completeIssueBatchBody = z
  .object({
    version: versionField,
    note: optionalText(1000),
    items: z
      .array(
        z
          .object({
            batch_item_id: idField('Dòng lô xuất'),
            actual_qty: z.coerce
              .number()
              .int('Số lượng thực xuất phải là số nguyên.')
              .min(0, 'Số lượng thực xuất không được âm.'),
            note: optionalText(500),
          })
          .strict(),
      )
      .min(1, 'Cần nhập số lượng thực xuất cho các dòng SKU.'),
  })
  .strict()

export const saveIssueBatchCountsBody = z
  .object({
    version: versionField,
    items: z
      .array(
        z
          .object({
            batch_item_id: idField('Dòng lô xuất'),
            actual_qty: z
              .union([
                z.coerce
                  .number()
                  .int('Số lượng thực xuất phải là số nguyên.')
                  .min(0, 'Số lượng thực xuất không được âm.'),
                z.null(),
              ])
              .optional()
              .transform((v) => (v === undefined ? null : v)),
            note: optionalText(500),
          })
          .strict(),
      )
      .min(1, 'Cần có ít nhất một dòng SKU.'),
  })
  .strict()

export const submitIssueDiscrepancyBody = z
  .object({
    version: versionField,
    reason: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập lý do gửi xử lý chênh lệch.')
      .max(1000, 'Lý do tối đa 1000 ký tự.'),
  })
  .strict()

export const reviewIssueDiscrepancyBody = z
  .object({
    version: versionField,
    decision: z.enum(REVIEW_DECISIONS),
    note: optionalText(1000),
  })
  .strict()

export const cancelIssueBatchBody = z
  .object({
    version: versionField,
    reason: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập lý do hủy lô xuất.')
      .max(1000, 'Lý do tối đa 1000 ký tự.'),
  })
  .strict()
