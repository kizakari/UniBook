import type { FormInstance } from 'antd'
import { isApiError } from './client'

/**
 * Đưa lỗi theo trường từ API (422 VALIDATION_ERROR, 409 DUPLICATE có `details[].field`)
 * vào đúng ô của form Ant Design. Trả về true nếu đã gắn được ít nhất một lỗi.
 */
export function applyApiFieldErrors<T>(
  form: FormInstance<T>,
  error: unknown,
): boolean {
  if (!isApiError(error)) return false
  const fieldNames = new Set(
    Object.keys(form.getFieldsValue(true) as Record<string, unknown>),
  )
  const fields = error.details
    .filter((d) => d.field && fieldNames.has(d.field))
    .map((d) => ({ name: d.field as never, errors: [d.message] }))
  if (fields.length) form.setFields(fields)
  return fields.length > 0
}
