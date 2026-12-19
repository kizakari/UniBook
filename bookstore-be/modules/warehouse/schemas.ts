// Kiểm tra dữ liệu đầu vào API kho. Trường lạ → 422 (API_Specification §2).
import { z } from 'zod'
import { WAREHOUSE_STATUSES, WAREHOUSE_TYPES } from './types.js'

/** Mã kho: chữ in hoa, số và . _ - (tự chuyển sang in hoa), để WH-01 và wh-01 không thành hai kho. */
export const WAREHOUSE_CODE_PATTERN = /^[A-Z0-9][A-Z0-9._-]*$/
const PHONE_PATTERN = /^[0-9+().\s-]+$/

/** Chuỗi tùy chọn: bỏ khoảng trắng hai đầu; rỗng hoặc null → null. */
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
    .min(1, 'Vui lòng nhập tên kho.')
    .max(255, 'Tên kho tối đa 255 ký tự.'),
  address: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập địa chỉ kho.')
    .max(500, 'Địa chỉ tối đa 500 ký tự.'),
  warehouse_type: z.enum(WAREHOUSE_TYPES, {
    error: 'Loại kho không hợp lệ.',
  }),
  phone: optionalText(20, 'Số điện thoại').refine(
    (v) => v === null || PHONE_PATTERN.test(v),
    'Số điện thoại chỉ gồm chữ số, dấu cách và + ( ) . -',
  ),
  email: optionalText(255, 'Email').refine(
    (v) => v === null || z.email().safeParse(v).success,
    'Email không hợp lệ.',
  ),
  description: optionalText(2000, 'Mô tả'),
}

export const createWarehouseBody = z
  .object({
    code: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập mã kho.')
      .max(50, 'Mã kho tối đa 50 ký tự.')
      .transform((v) => v.toUpperCase())
      .refine(
        (v) => WAREHOUSE_CODE_PATTERN.test(v),
        'Mã kho chỉ gồm chữ, số và dấu . _ -, bắt đầu bằng chữ hoặc số.',
      ),
    name: fields.name,
    address: fields.address,
    warehouse_type: fields.warehouse_type.optional().default('GENERAL'),
    phone: fields.phone.optional().default(null),
    email: fields.email.optional().default(null),
    description: fields.description.optional().default(null),
  })
  .strict()

/** PATCH: bỏ trường = giữ nguyên; `code` bất biến nên không có trong schema (gửi lên → 422). */
export const updateWarehouseBody = z
  .object({
    name: fields.name.optional(),
    address: fields.address.optional(),
    warehouse_type: fields.warehouse_type.optional(),
    phone: fields.phone.optional(),
    email: fields.email.optional(),
    description: fields.description.optional(),
  })
  .strict()
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: 'Không có thông tin nào để cập nhật.',
  })

export const changeStatusBody = z
  .object({
    status: z.enum(WAREHOUSE_STATUSES, { error: 'Trạng thái không hợp lệ.' }),
    reason: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập lý do.')
      .max(500, 'Lý do tối đa 500 ký tự.'),
  })
  .strict()

export const listWarehouseQuery = z
  .object({
    keyword: z
      .string()
      .trim()
      .max(100)
      .optional()
      .transform((v) => v || undefined),
    status: z.enum(WAREHOUSE_STATUSES).optional(),
    warehouse_type: z.enum(WAREHOUSE_TYPES).optional(),
    page: z.coerce.number().int().min(1).max(100000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict()

/** ID BIGINT dạng chuỗi số dương. Sai định dạng coi như không tồn tại (404). */
export const ID_PATTERN = /^[1-9][0-9]{0,17}$/

/** Token If-Match là updated_at ISO 8601 UTC. */
export const TOKEN_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/
