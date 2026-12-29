import express, { Router } from 'express'
import helmet from 'helmet'
import { randomUUID } from 'node:crypto'

import { errorHandler, HttpError } from './lib/errors.js'

import type { BooksModel } from '../modules/catalog/model.js'
import { booksController } from '../modules/catalog/controller.js'

import type { AuthService } from '../modules/auth/service.js'
import { auditLogController } from '../modules/audit-log/controller.js'
import type { AuditLogStore } from '../modules/audit-log/store.js'
import { authController } from '../modules/auth/controller.js'
import type { WarehouseStore } from '../modules/warehouse/store.js'
import { usersController } from '../modules/users/controller.js'
import type { UserAdminStore } from '../modules/users/store.js'
import { warehouseController } from '../modules/warehouse/controller.js'
import type { InventoryStore } from '../modules/inventory/store.js'
import { inventoryController } from '../modules/inventory/controller.js'
import type { AdjustmentStore } from '../modules/stock-adjustment/store.js'
import { adjustmentController } from '../modules/stock-adjustment/controller.js'
import type { MovementStore } from '../modules/stock-movement/store.js'
import { movementController } from '../modules/stock-movement/controller.js'
import type { StocktakeStore } from '../modules/stocktake/store.js'
import { stocktakeController } from '../modules/stocktake/controller.js'
import type { SupplierStore } from '../modules/supplier/store.js'
import { supplierController } from '../modules/supplier/controller.js'
import type { StockReceiptStore } from '../modules/stock-receipt/store.js'
import { stockReceiptController } from '../modules/stock-receipt/controller.js'
import type { StockIssueStore } from '../modules/stock-issue/store.js'
import { stockIssueController } from '../modules/stock-issue/controller.js'
import {
  notificationController,
  type NotificationService,
} from '../modules/notification/controller.js'
import {
  loadSession,
  rejectCrossSiteWrites,
  requireAuth,
} from '../modules/auth/middleware.js'

import type { Database } from './database.js'
import { productsController } from '../modules/products/controller.js'
import { authorsController } from '../modules/authors/controller.js'
import type { AuthorsService } from '../modules/authors/service.js'
import type { CategoriesService } from '../modules/categories/service.js'
import { categoriesController } from '../modules/categories/controller.js'

// ========================================
// 1. Application dependencies
// ========================================

export interface Dependencies {
  books: BooksModel
  auth: AuthService
  productDb?: Database
  authors?: AuthorsService
  categories?: CategoriesService
  warehouses: WarehouseStore
  inventory: InventoryStore
  adjustments: AdjustmentStore
  movements: MovementStore
  stocktakes: StocktakeStore
  suppliers?: SupplierStore
  stockReceipts?: StockReceiptStore
  stockIssues?: StockIssueStore
  notifications?: NotificationService
  auditLogs?: AuditLogStore
  usersAdmin?: UserAdminStore
  ready: () => Promise<void>
  appOrigins: string[]
  cookieSecure: boolean
}

// ========================================
// 2. Create Express application
// ========================================

export function createApp(deps: Dependencies) {
  const app = express()

  // ----------------------------------------
  // Application configuration
  // ----------------------------------------

  app.disable('x-powered-by')

  app.set('trust proxy', 'loopback')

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
  // Public product catalog
  // ----------------------------------------

  app.use('/api/products', booksController(deps.books))

  // ========================================
  // 3. Admin API Router
  // ========================================

  const v1 = Router()

  v1.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store')
    next()
  })

  // ----------------------------------------
  // CSRF protection
  // ----------------------------------------

  v1.use(rejectCrossSiteWrites(deps.appOrigins))

  // ----------------------------------------
  // JSON body parser
  // ----------------------------------------

  v1.use(express.json({ limit: '100kb' }))

  // ----------------------------------------
  // Session middleware
  // ----------------------------------------

  v1.use(loadSession(deps.auth))

  // ----------------------------------------
  // Authentication routes
  // ----------------------------------------

  v1.use(
    '/auth',
    authController(deps.auth, {
      cookieSecure: deps.cookieSecure,
    }),
  )

  // ----------------------------------------
  // PRO-01: Category management routes
  // ----------------------------------------

  if (deps.categories) {
    v1.use('/categories', requireAuth, categoriesController(deps.categories))
  }

  // ----------------------------------------
  // PRO-02: Author management
  // ----------------------------------------

  if (deps.authors) {
    v1.use('/authors', requireAuth, authorsController(deps.authors))
  }

  // ----------------------------------------
  // Register API version
  // ----------------------------------------

  if (deps.productDb) {
    v1.use(['/products', '/variants'], requireAuth)
    v1.use(productsController(deps.productDb))
  }

  v1.use(inventoryController(deps.inventory))
  v1.use('/warehouses', warehouseController(deps.warehouses))
  v1.use(
    '/stock-adjustments',
    adjustmentController(deps.adjustments, deps.notifications),
  )
  v1.use('/stock-movements', movementController(deps.movements))
  v1.use('/stocktakes', stocktakeController(deps.stocktakes, deps.notifications))
  if (deps.suppliers) v1.use('/suppliers', supplierController(deps.suppliers))
  if (deps.stockReceipts)
    v1.use(
      '/stock-receipts',
      stockReceiptController(deps.stockReceipts, deps.notifications),
    )
  if (deps.stockIssues)
    v1.use(
      '/stock-issues',
      stockIssueController(deps.stockIssues, deps.notifications),
    )
  if (deps.notifications)
    v1.use('/notifications', notificationController(deps.notifications))
  if (deps.auditLogs) v1.use('/audit-logs', auditLogController(deps.auditLogs))
  if (deps.usersAdmin) v1.use('/users', usersController(deps.usersAdmin))
  app.use('/api/v1', v1)

  // ========================================
  // 4. Error handling
  // ========================================

  app.use((_req, _res) => {
    throw new HttpError(404, 'Không tìm thấy tài nguyên.')
  })

  app.use(errorHandler)

  return app
}
