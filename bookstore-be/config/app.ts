import express from 'express'
import type { ErrorRequestHandler } from 'express'
import helmet from 'helmet'
import { randomUUID } from 'node:crypto'

import { errorHandler, HttpError } from './lib/errors.js'

import type { BooksModel } from '../modules/catalog/model.js'
import { booksController } from '../modules/catalog/controller.js'

import type { CategoriesService } from '../modules/categories/service.js'
import { categoriesController } from '../modules/categories/controller.js'

// ========================================
// 1. Application dependencies
// ========================================

export interface Dependencies {
  books: BooksModel
  categories?: CategoriesService
  ready: () => Promise<void>
}

// ========================================
// 2. JSON parsing error handler
// ========================================

const jsonErrorHandler: ErrorRequestHandler = (
  error: unknown,
  _req,
  _res,
  next,
) => {
  if (
    error instanceof SyntaxError &&
    'type' in error &&
    error.type === 'entity.parse.failed'
  ) {
    next(new HttpError(400, 'Dữ liệu JSON không hợp lệ.'))
    return
  }

  if (
    error instanceof Error &&
    'type' in error &&
    error.type === 'entity.too.large'
  ) {
    next(new HttpError(413, 'Dữ liệu gửi lên quá lớn.'))
    return
  }

  next(error)
}

// ========================================
// 3. Create Express application
// ========================================

export function createApp(deps: Dependencies) {
  const app = express()

  // ----------------------------------------
  // Application configuration
  // ----------------------------------------

  app.disable('x-powered-by')

  // ----------------------------------------
  // Request ID
  // ----------------------------------------

  app.use((_req, res, next) => {
    res.setHeader('X-Request-Id', randomUUID())
    next()
  })

  // ----------------------------------------
  // Security middleware
  // ----------------------------------------

  app.use(helmet())

  // ----------------------------------------
  // JSON body parser
  // ----------------------------------------

  app.use(express.json())

  app.use(jsonErrorHandler)

  // ----------------------------------------
  // Health check
  // ----------------------------------------

  app.get('/health', async (_req, res) => {
    try {
      await deps.ready()

      res.json({
        data: {
          status: 'ready',
        },
      })
    } catch {
      res.status(503).json({
        error: {
          message: 'Dependencies unavailable',
        },
      })
    }
  })

  // ----------------------------------------
  // Existing product catalog routes
  // ----------------------------------------

  app.use('/api/products', booksController(deps.books))

  // ----------------------------------------
  // PRO-01: Category management routes
  // ----------------------------------------

  if (deps.categories) {
    app.use('/api/v1/categories', categoriesController(deps.categories))
  }

  // ----------------------------------------
  // Route not found
  // ----------------------------------------

  app.use((_req, _res) => {
    throw new HttpError(404, 'Không tìm thấy tài nguyên.')
  })

  // ----------------------------------------
  // Global error handler
  // ----------------------------------------

  app.use(errorHandler)

  return app
}
