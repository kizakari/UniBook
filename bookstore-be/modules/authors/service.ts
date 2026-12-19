import { createHash } from 'node:crypto'
import type { Transaction } from 'sequelize'
import { HttpError } from '../../config/lib/errors.js'
import { authorDto, type AuthorsModel } from './model.js'
import type { CreateInput, PatchInput } from './validation.js'

export function authorETag(data: ReturnType<typeof authorDto>) {
  return (
    '"' + createHash('sha256').update(JSON.stringify(data)).digest('hex') + '"'
  )
}

export function createAuthorsService(model: AuthorsModel) {
  async function requireAuthor(id: string, tx?: Transaction) {
    const row = await model.find(id, tx)
    if (!row) throw new HttpError(404, 'Không tìm thấy tác giả.')
    return row
  }

  return {
    list: model.list,
    matches: model.matches,
    async products(id: string) {
      await requireAuthor(id)
      return model.products(id)
    },
    async get(id: string) {
      return authorDto(await requireAuthor(id))
    },
    async create(input: CreateInput) {
      return authorDto(await model.create(input))
    },
    async update(id: string, input: PatchInput, version?: string) {
      if (!version?.trim()) {
        throw new HttpError(
          428,
          'Thiếu phiên bản tác giả.',
          'PRECONDITION_REQUIRED',
        )
      }
      return model.transaction(async (tx) => {
        const row = await requireAuthor(id, tx)
        const current = authorDto(row)
        if (version.trim() !== authorETag(current)) {
          throw new HttpError(
            412,
            'Hồ sơ đã thay đổi. Vui lòng tải lại.',
            'STALE_VERSION',
          )
        }
        const changes: PatchInput = {}
        if (input.name !== undefined && input.name !== row.name)
          changes.name = input.name
        if (input.bio !== undefined && (input.bio || null) !== row.bio)
          changes.bio = input.bio || null
        if (!Object.keys(changes).length) return current
        return authorDto(await model.update(row, changes, tx))
      })
    },
  }
}

export type AuthorsService = ReturnType<typeof createAuthorsService>
