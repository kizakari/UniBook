import { config } from 'dotenv'
import { resolve } from 'node:path'
import { z } from 'zod'
config({ path: [resolve('.env'), resolve('../.env')], quiet: true })
const flag = z.enum(['true', 'false']).transform((value) => value === 'true')
const schema = z.object({
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.url(),
  DATABASE_SSL: flag.default(false),
  /** Bật khi chạy sau HTTPS để cookie phiên có cờ Secure. */
  COOKIE_SECURE: flag.default(false),
  /** Các origin được gửi thao tác ghi (chống CSRF), phân tách bằng dấu phẩy. */
  APP_ORIGINS: z
    .string()
    .default('http://localhost:3000')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
})
export function readEnv(input = process.env) {
  const result = schema.safeParse(input)
  if (!result.success)
    throw new Error(
      'Invalid environment: ' +
        result.error.issues
          .map((i) => i.path.join('.') + ': ' + i.message)
          .join('; '),
    )
  return result.data
}
