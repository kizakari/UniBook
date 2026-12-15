import express from 'express'
import helmet from 'helmet'
import { randomUUID } from 'node:crypto'
import { errorHandler, HttpError } from './lib/errors.js'
import type { BooksModel } from '../modules/catalog/model.js'
import { booksController } from '../modules/catalog/controller.js'

export interface Dependencies {
  books: BooksModel
  ready: () => Promise<void>
}
export function createApp(deps: Dependencies) {
  const app = express()
  app.disable('x-powered-by')
  app.use((_req, res, next) => {
    res.setHeader('X-Request-Id', randomUUID())
    next()
  })
  app.use(helmet())
  app.get('/health', async (_req, res) => {
    try {
      await deps.ready()
      res.json({ data: { status: 'ready' } })
    } catch {
      res.status(503).json({ error: { message: 'Dependencies unavailable' } })
    }
  })
  app.use('/api/products', booksController(deps.books))
  app.use((_req, _res) => {
    throw new HttpError(404, 'Không tìm thấy tài nguyên.')
  })
  app.use(errorHandler)
  return app
}
