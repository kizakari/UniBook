import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../config/app.js'
import {
  createDatabase,
  DATABASE_SCHEMA,
  type Book,
  type ProductModel,
} from '../config/database.js'
import { listMigrationFiles, sha256 } from '../config/migrations.js'
import { HttpError } from '../config/lib/errors.js'
import { mapProductToBook } from '../modules/catalog/model.js'
import {
  fakeAdjustmentStore,
  fakeInventoryStore,
  fakeMovementStore,
  fakeStocktakeStore,
  memoryWarehouseStore,
} from './support/memory.js'

const book: Book = {
  id: '1',
  slug: 'giai-tich-1',
  title: 'Giải tích 1',
  author: 'Bộ môn Toán',
  description: 'Giáo trình minh họa.',
  price: 85000,
}

function fixture(ready = async () => {}) {
  return createApp({
    books: {
      list: async () => [book],
      get: async (slug) => {
        if (slug !== book.slug)
          throw new HttpError(404, 'Không tìm thấy ấn phẩm mẫu.')
        return book
      },
    },
    auth: {
      login: async () => Promise.reject(new Error('not used')),
      authenticate: async () => null,
      logout: async () => {},
    },
    warehouses: memoryWarehouseStore().store,
    inventory: fakeInventoryStore().store,
    adjustments: fakeAdjustmentStore().store,
    movements: fakeMovementStore().store,
    stocktakes: fakeStocktakeStore().store,
    ready,
    appOrigins: ['http://localhost:3000'],
    cookieSecure: false,
  })
}

describe('public product API', () => {
  it('returns the product list without creating a session', async () => {
    const response = await request(fixture()).get('/api/products')
    expect(response.status).toBe(200)
    expect(response.body).toEqual({ data: [book] })
    expect(response.headers['set-cookie']).toBeUndefined()
  })

  it('returns a product by slug', async () => {
    const response = await request(fixture()).get('/api/products/' + book.slug)
    expect(response.status).toBe(200)
    expect(response.body).toEqual({ data: book })
  })

  it('returns 404 with a request ID for a missing product', async () => {
    const response = await request(fixture()).get('/api/products/missing-book')
    expect(response.status).toBe(404)
    expect(response.body.error.requestId).toBe(response.headers['x-request-id'])
  })

  it('rejects an oversized slug', async () => {
    const response = await request(fixture()).get(
      '/api/products/' + 'a'.repeat(256),
    )
    expect(response.status).toBe(422)
  })

  it.each([
    { method: 'post', path: '/api/products' },
    { method: 'put', path: '/api/products/' + book.id },
    { method: 'delete', path: '/api/products/' + book.id },
  ] as const)(
    'does not expose $method product writes',
    async ({ method, path }) => {
      const response = await request(fixture())[method](path)
      expect(response.status).toBe(404)
    },
  )

  it('reports database readiness through health', async () => {
    expect((await request(fixture()).get('/health')).status).toBe(200)
    const unavailable = fixture(async () => {
      throw new Error('Database unavailable')
    })
    expect((await request(unavailable).get('/health')).status).toBe(503)
  })
})

describe('unibook database mapping', () => {
  it('binds catalog models to the unibook schema', async () => {
    const db = createDatabase(
      'postgres://bookstore:bookstore_dev@localhost:55433/bookstore',
    )
    try {
      expect(db.Category.getTableName()).toMatchObject({
        tableName: 'categories',
        schema: DATABASE_SCHEMA,
      })
      expect(db.Author.getTableName()).toMatchObject({
        tableName: 'authors',
        schema: DATABASE_SCHEMA,
      })
      expect(db.Product.getTableName()).toMatchObject({
        tableName: 'products',
        schema: DATABASE_SCHEMA,
      })
      expect(db.ProductAuthor.getTableName()).toMatchObject({
        tableName: 'product_authors',
        schema: DATABASE_SCHEMA,
      })
      expect(db.ProductVariant.getTableName()).toMatchObject({
        tableName: 'product_variants',
        schema: DATABASE_SCHEMA,
      })
    } finally {
      await db.sequelize.close()
    }
  })

  it('maps ordered authors, lowest numeric variant price, and nullable fields', () => {
    const product = {
      id: '42',
      slug: 'giai-tich-1',
      title: 'Giải tích 1',
      description: null,
      productAuthors: [
        { authorOrder: 2, author: { name: 'Tác giả B' } },
        { authorOrder: 1, author: { name: 'Tác giả A' } },
        { authorOrder: 3, author: { name: 'Tác giả A' } },
      ],
      variants: [{ price: '120000.00' }, { price: '85000.50' }],
    } as unknown as ProductModel

    expect(mapProductToBook(product)).toEqual({
      id: '42',
      slug: 'giai-tich-1',
      title: 'Giải tích 1',
      author: 'Tác giả A, Tác giả B',
      description: '',
      price: 85000.5,
    })
  })

  it('lists only sorted .sql migration files and computes sha256', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'unibook-migrations-'))
    try {
      await writeFile(join(dir, 'README.md'), '# ignore')
      await writeFile(join(dir, '002_second.sql'), 'SELECT 2;')
      await writeFile(join(dir, '001_first.sql'), 'SELECT 1;')

      const files = await listMigrationFiles(dir)
      expect(files.map((f) => f.version)).toEqual([
        '001_first.sql',
        '002_second.sql',
      ])
      expect(sha256('SELECT 1;')).toHaveLength(64)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
