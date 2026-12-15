import { config } from 'dotenv'
import { resolve } from 'node:path'
import { z } from 'zod'
config({ path: [resolve('.env'), resolve('../.env')], quiet: true })
const flag = z.enum(['true', 'false']).transform((value) => value === 'true')
const schema = z.object({
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.url(),
  DATABASE_SSL: flag.default(false),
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
