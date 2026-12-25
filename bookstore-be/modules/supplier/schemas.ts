import { z } from 'zod'
import { SUPPLIER_STATUSES } from './types.js'

export const SUPPLIER_CODE_PATTERN = /^[A-Z0-9][A-Z0-9._-]*$/
const PHONE_PATTERN = /^[0-9+().\s-]+$/
const TAX_CODE_PATTERN = /^[0-9A-Za-z-]+$/

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} tối đa ${max} ký tự.`)
    .nullable()
    .transform((v) => (v ? v : null))

const fields = {
  name: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập tên nhà cung cấp.')
    .max(255, 'Tên nhà cung cấp tối đa 255 ký tự.'),
  tax_code: optionalText(20, 'Mã số thuế').refine(
    (v) => v === null || TAX_CODE_PATTERN.test(v),
    'Mã số thuế chỉ gồm chữ, số và dấu gạch ngang.',
  ),
  contact_name: optionalText(255, 'Người liên hệ'),
  phone: optionalText(20, 'Số điện thoại').refine(
    (v) => v === null || PHONE_PATTERN.test(v),
    'Số điện thoại chỉ gồm chữ số, dấu cách và + ( ) . -',
  ),
  email: optionalText(255, 'Email').refine(
    (v) => v === null || z.email().safeParse(v).success,
    'Email không hợp lệ.',
  ),
  address: optionalText(500, 'Địa chỉ'),
  description: optionalText(2000, 'Mô tả'),
}

export const createSupplierBody = z
  .object({
    code: z
      .string()
      .trim()
      .max(50, 'Mã nhà cung cấp tối đa 50 ký tự.')
      .transform((v) => (v ? v.toUpperCase() : undefined))
      .refine(
        (v) => v === undefined || SUPPLIER_CODE_PATTERN.test(v),
        'Mã nhà cung cấp chỉ gồm chữ, số và dấu . _ -, bắt đầu bằng chữ hoặc số.',
      )
      .optional(),
    name: fields.name,
    tax_code: fields.tax_code.optional().default(null),
    contact_name: fields.contact_name.optional().default(null),
    phone: fields.phone.optional().default(null),
    email: fields.email.optional().default(null),
    address: fields.address.optional().default(null),
    description: fields.description.optional().default(null),
  })
  .strict()

export const updateSupplierBody = z
  .object({
    name: fields.name.optional(),
    tax_code: fields.tax_code.optional(),
    contact_name: fields.contact_name.optional(),
    phone: fields.phone.optional(),
    email: fields.email.optional(),
    address: fields.address.optional(),
    description: fields.description.optional(),
  })
  .strict()
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: 'Không có thông tin nào để cập nhật.',
  })

export const changeSupplierStatusBody = z
  .object({
    status: z.enum(SUPPLIER_STATUSES, { error: 'Trạng thái không hợp lệ.' }),
    reason: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập lý do.')
      .max(500, 'Lý do tối đa 500 ký tự.'),
  })
  .strict()

export const listSupplierQuery = z
  .object({
    keyword: z
      .string()
      .trim()
      .max(100)
      .optional()
      .transform((v) => v || undefined),
    status: z.enum(SUPPLIER_STATUSES).optional(),
    page: z.coerce.number().int().min(1).max(100000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict()

export const ID_PATTERN = /^[1-9][0-9]{0,17}$/

export const TOKEN_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/
