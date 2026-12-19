import { Op, QueryTypes } from 'sequelize'
import type { Transaction } from 'sequelize'
import type { AuthorModel, Database } from '../../config/database.js'
import type { AuthorQuery, CreateInput, PatchInput } from './validation.js'

export function authorDto(row: AuthorModel) {
  return {
    id: String(row.id),
    name: row.name,
    bio: row.bio ?? null,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  }
}

export function createAuthorsModel(db: Database) {
  return {
    async list({ keyword, page, limit }: AuthorQuery) {
      // Treat user-entered percent, underscore and backslash as literal characters.
      const term = keyword?.replace(/[\\%_]/g, (char) => '\\' + char)
      const { rows, count } = await db.Author.findAndCountAll({
        where: term ? { name: { [Op.iLike]: '%' + term + '%' } } : {},
        order: [
          ['updatedAt', 'DESC'],
          ['id', 'DESC'],
        ],
        limit,
        offset: (page - 1) * limit,
      })
      return { data: rows.map(authorDto), meta: { page, limit, total: count } }
    },

    matches(name: string) {
      return db.sequelize.query<{
        id: string
        name: string
        bio: string | null
      }>(
        `SELECT id::text AS id, name, left(bio, 180) AS bio
         FROM unibook.authors
         WHERE lower(regexp_replace(btrim(name), '[[:space:]]+', ' ', 'g')) =
               lower(regexp_replace(btrim($1::text), '[[:space:]]+', ' ', 'g'))
         ORDER BY authors.id DESC`,
        { bind: [name], type: QueryTypes.SELECT },
      )
    },

    products(id: string) {
      return db.sequelize.query<{ id: string; title: string; role: string }>(
        `SELECT p.id::text AS id, p.title, pa.role
         FROM unibook.product_authors pa
         JOIN unibook.products p ON p.id = pa.product_id
         WHERE pa.author_id = $1 ORDER BY p.title, p.id, pa.role`,
        { bind: [id], type: QueryTypes.SELECT },
      )
    },

    find(id: string, transaction?: Transaction) {
      return db.Author.findByPk(id, {
        transaction,
        lock: transaction ? true : undefined,
      })
    },

    create(input: CreateInput) {
      return db.Author.create({ name: input.name, bio: input.bio || null })
    },

    async update(
      row: AuthorModel,
      changes: PatchInput,
      transaction: Transaction,
    ) {
      await row.update(changes, { transaction })
      return row.reload({ transaction })
    },

    transaction<T>(work: (tx: Transaction) => Promise<T>) {
      return db.sequelize.transaction(work)
    },
  }
}

export type AuthorsModel = ReturnType<typeof createAuthorsModel>
