import { createServer } from 'node:http'

import { readEnv } from './config/env.js'
import { createDatabase } from './config/database.js'
import { createApp } from './config/app.js'

import { createBooksModel } from './modules/catalog/model.js'
import { createAuditLogStore } from './modules/audit-log/store.js'
import { createAuthService } from './modules/auth/service.js'
import { createUserStore } from './modules/auth/store.js'
import { createUserAdminStore } from './modules/users/store.js'
import { createWarehouseStore } from './modules/warehouse/store.js'
import { createInventoryStore } from './modules/inventory/store.js'
import { createAdjustmentStore } from './modules/stock-adjustment/store.js'
import { createMovementStore } from './modules/stock-movement/store.js'
import { createStocktakeStore } from './modules/stocktake/store.js'
import { createSupplierStore } from './modules/supplier/store.js'
import { createStockReceiptStore } from './modules/stock-receipt/store.js'
import { createStockIssueStore } from './modules/stock-issue/store.js'
import { createNotificationHub } from './modules/notification/hub.js'
import { createNotificationStore } from './modules/notification/store.js'

import { createAuthorsService } from './modules/authors/service.js'
import { createAuthorsModel } from './modules/authors/model.js'
import { createCategoriesModel } from './modules/categories/model.js'
import { createCategoriesService } from './modules/categories/service.js'

// ========================================
// 1. Environment configuration
// ========================================

const config = readEnv()

// ========================================
// 2. Database initialization
// ========================================

const db = createDatabase(config.DATABASE_URL, config.DATABASE_SSL)

try {
  // ----------------------------------------
  // Database connection
  // ----------------------------------------

  await db.sequelize.authenticate()

  await db.Product.count()

  // ----------------------------------------
  // Catalog module
  // ----------------------------------------

  const booksModel = createBooksModel(db)

  // ----------------------------------------
  // PRO-01: Category management module
  // ----------------------------------------

  const categoriesModel = createCategoriesModel(db)

  const categoriesService = createCategoriesService(categoriesModel)

  // ----------------------------------------
  // Application dependency injection
  // ----------------------------------------

  const app = createApp({
    books: booksModel,
    productDb: db,
    categories: categoriesService,
    authors: createAuthorsService(createAuthorsModel(db)),
    auth: createAuthService(createUserStore(db)),
    warehouses: createWarehouseStore(db),
    inventory: createInventoryStore(db),
    adjustments: createAdjustmentStore(db),
    movements: createMovementStore(db),
    stocktakes: createStocktakeStore(db),
    suppliers: createSupplierStore(db),
    stockReceipts: createStockReceiptStore(db),
    stockIssues: createStockIssueStore(db),
    notifications: {
      store: createNotificationStore(db),
      hub: createNotificationHub(),
    },
    auditLogs: createAuditLogStore(db),
    usersAdmin: createUserAdminStore(db),
    ready: () => db.sequelize.authenticate(),
    appOrigins: config.APP_ORIGINS,
    cookieSecure: config.COOKIE_SECURE,
  })

  // ----------------------------------------
  // HTTP server
  // ----------------------------------------

  const server = createServer(app)

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)

    server.listen(config.API_PORT, () => {
      server.off('error', reject)
      resolve()
    })
  })

  // ----------------------------------------
  // Graceful shutdown
  // ----------------------------------------

  let stopping = false

  const stop = async () => {
    if (stopping) return

    stopping = true

    const deadline = setTimeout(() => process.exit(1), 10000).unref()

    try {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))

        server.closeIdleConnections()
      })

      await db.sequelize.close()

      clearTimeout(deadline)

      process.exit(0)
    } catch {
      console.error('Could not close application connections.')

      process.exit(1)
    }
  }

  process.once('SIGINT', () => void stop())
  process.once('SIGTERM', () => void stop())

  console.info(`API ready on port ${config.API_PORT}`)
} catch {
  console.error(
    'Startup failed. Check environment, pnpm db:init and service connections.',
  )

  await db.sequelize.close()

  process.exit(1)
}
