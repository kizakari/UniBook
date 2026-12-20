import { z } from 'zod'
import { RECEIPT_STATUSES, RECEIPT_TYPES, REVIEW_DECISIONS } from './types.js'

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
    unit_cost: z
      .union([
        z.coerce.number().min(0, 'Đơn giá nhập không được âm.'),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === undefined ? null : v)),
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

export const listReceiptQuery = z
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
      .refine((v) => !v || ID_PATTERN.test(v), 'Mã kho không hợp lệ.')
      .transform((v) => v || undefined)
      .optional(),
    receipt_type: z
      .enum(RECEIPT_TYPES)
      .or(z.literal(''))
      .transform((v) => (v ? v : undefined))
      .optional(),
    supplier_id: z
      .string()
      .trim()
      .refine((v) => !v || ID_PATTERN.test(v), 'Mã nhà cung cấp không hợp lệ.')
      .transform((v) => v || undefined)
      .optional(),
    status: z
      .enum(RECEIPT_STATUSES)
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

export const createReceiptBody = z
  .object({
    receipt_type: z.enum(RECEIPT_TYPES).default('SUPPLIER'),
    warehouse_id: idField('Kho nhập'),
    supplier_id: z
      .union([idField('Nhà cung cấp'), z.null()])
      .optional()
      .transform((v) => v ?? null),
    source_issue_id: z
      .union([idField('Yêu cầu xuất nguồn'), z.null()])
      .optional()
      .transform((v) => v ?? null),
    source_warehouse_id: z
      .union([idField('Kho xuất nguồn'), z.null()])
      .optional()
      .transform((v) => v ?? null),
    note: optionalText(2000),
    items: z
      .array(lineSchema)
      .min(1, 'Cần chọn ít nhất một SKU để tạo yêu cầu nhập kho.')
      .refine(
        uniqueVariants,
        'Mỗi SKU chỉ được xuất hiện một lần trong phiếu.',
      ),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.receipt_type === 'SUPPLIER') {
      if (!data.supplier_id) {
        ctx.addIssue({
          code: 'custom',
          path: ['supplier_id'],
          message: 'Vui lòng chọn nhà cung cấp.',
        })
      }
      if (data.source_issue_id) {
        ctx.addIssue({
          code: 'custom',
          path: ['source_issue_id'],
          message:
            'Phiếu nhập nhà cung cấp không gắn với yêu cầu xuất chuyển kho.',
        })
      }
      if (data.source_warehouse_id) {
        ctx.addIssue({
          code: 'custom',
          path: ['source_warehouse_id'],
          message: 'Phiếu nhập nhà cung cấp không có kho xuất nguồn.',
        })
      }
    }
    if (data.receipt_type === 'INTERNAL_TRANSFER') {
      if (!data.source_issue_id && !data.source_warehouse_id) {
        ctx.addIssue({
          code: 'custom',
          path: ['source_warehouse_id'],
          message:
            'Vui lòng chọn kho xuất nguồn hoặc yêu cầu xuất chuyển kho nguồn.',
        })
      }
      if (
        data.source_warehouse_id &&
        data.source_warehouse_id === data.warehouse_id
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['source_warehouse_id'],
          message: 'Kho xuất nguồn phải khác kho nhập.',
        })
      }
      if (data.supplier_id) {
        ctx.addIssue({
          code: 'custom',
          path: ['supplier_id'],
          message: 'Phiếu nhập chuyển kho nội bộ không có nhà cung cấp.',
        })
      }
    }
  })

export const updateReceiptBody = z
  .object({
    version: versionField,
    warehouse_id: idField('Kho nhập').optional(),
    supplier_id: z.union([idField('Nhà cung cấp'), z.null()]).optional(),
    note: optionalText(2000).optional(),
    items: z
      .array(lineSchema)
      .min(1, 'Cần có ít nhất một dòng SKU.')
      .refine(uniqueVariants, 'Mỗi SKU chỉ được xuất hiện một lần trong phiếu.')
      .optional(),
  })
  .strict()

export const submitReceiptBody = z.object({ version: versionField }).strict()

export const reviewReceiptBody = z
  .object({
    version: versionField,
    decision: z.enum(REVIEW_DECISIONS),
    note: optionalText(1000),
  })
  .strict()

export const cancelReceiptBody = z
  .object({
    version: versionField,
    reason: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập lý do hủy yêu cầu.')
      .max(1000, 'Lý do tối đa 1000 ký tự.'),
  })
  .strict()

export const closeReceiptBody = z
  .object({
    version: versionField,
    reason: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập lý do đóng phần còn lại.')
      .max(1000, 'Lý do tối đa 1000 ký tự.'),
  })
  .strict()

export const createBatchBody = z
  .object({
    note: optionalText(1000),
    items: z
      .array(
        z
          .object({
            receipt_item_id: idField('Dòng SKU'),
            planned_qty: z.coerce
              .number()
              .int('Số lượng kế hoạch phải là số nguyên.')
              .positive('Số lượng kế hoạch phải lớn hơn 0.'),
            note: optionalText(500),
          })
          .strict(),
      )
      .min(1, 'Cần chọn ít nhất một dòng SKU cho lô nhập.'),
  })
  .strict()

export const completeBatchBody = z
  .object({
    version: versionField,
    note: optionalText(1000),
    items: z
      .array(
        z
          .object({
            batch_item_id: idField('Dòng lô nhập'),
            actual_qty: z.coerce
              .number()
              .int('Số lượng thực nhận phải là số nguyên.')
              .min(0, 'Số lượng thực nhận không được âm.'),
            note: optionalText(500),
          })
          .strict(),
      )
      .min(1, 'Cần nhập số lượng thực nhận cho các dòng SKU.'),
  })
  .strict()

export const saveBatchCountsBody = z
  .object({
    version: versionField,
    items: z
      .array(
        z
          .object({
            batch_item_id: idField('Dòng lô nhập'),
            actual_qty: z
              .union([
                z.coerce
                  .number()
                  .int('Số lượng thực nhận phải là số nguyên.')
                  .min(0, 'Số lượng thực nhận không được âm.'),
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

export const submitDiscrepancyBody = z
  .object({
    version: versionField,
    reason: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập lý do gửi xử lý chênh lệch.')
      .max(1000, 'Lý do tối đa 1000 ký tự.'),
  })
  .strict()

export const reviewDiscrepancyBody = z
  .object({
    version: versionField,
    decision: z.enum(REVIEW_DECISIONS),
    note: optionalText(1000),
  })
  .strict()

export const cancelBatchBody = z
  .object({
    version: versionField,
    reason: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập lý do hủy lô nhập.')
      .max(1000, 'Lý do tối đa 1000 ký tự.'),
  })
  .strict()

export const listVariantsQuery = z
  .object({
    keyword: z
      .string()
      .trim()
      .max(100)
      .transform((v) => v || undefined)
      .optional(),
  })
  .strict()
