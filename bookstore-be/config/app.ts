import express, { Router } from 'express'
import helmet from 'helmet'
import { randomUUID } from 'node:crypto'
import { errorHandler, HttpError } from './lib/errors.js'
import type { BooksModel } from '../modules/catalog/model.js'
import { booksController } from '../modules/catalog/controller.js'
import type { AuthService } from '../modules/auth/service.js'
import { authController } from '../modules/auth/controller.js'
import type { WarehouseStore } from '../modules/warehouse/store.js'
import { warehouseController } from '../modules/warehouse/controller.js'
import type { InventoryStore } from '../modules/inventory/store.js'
import { inventoryController } from '../modules/inventory/controller.js'
import type { AdjustmentStore } from '../modules/stock-adjustment/store.js'
import { adjustmentController } from '../modules/stock-adjustment/controller.js'
import type { MovementStore } from '../modules/stock-movement/store.js'
import { movementController } from '../modules/stock-movement/controller.js'
import type { StocktakeStore } from '../modules/stocktake/store.js'
import { stocktakeController } from '../modules/stocktake/controller.js'
import {
  loadSession,
  rejectCrossSiteWrites,
} from '../modules/auth/middleware.js'

export interface Dependencies {
  books: BooksModel
  auth: AuthService
  warehouses: WarehouseStore
  inventory: InventoryStore
  adjustments: AdjustmentStore
  movements: MovementStore
  stocktakes: StocktakeStore
  ready: () => Promise<void>
  /** Origin của FE được phép gửi thao tác ghi. */
  appOrigins: string[]
  cookieSecure: boolean
}
export function createApp(deps: Dependencies) {
  const app = express()
  app.disable('x-powered-by')
  // FE (Vite proxy / Nitro) đứng trước API trên cùng máy: lấy IP thật từ X-Forwarded-For.
  app.set('trust proxy', 'loopback')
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

  // API quản trị theo API_Specification: base /api/v1, có phiên đăng nhập.
  const v1 = Router()
  v1.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store')
    next()
  })
  v1.use(rejectCrossSiteWrites(deps.appOrigins))
  v1.use(express.json({ limit: '100kb' }))
  v1.use(loadSession(deps.auth))
  v1.use(
    '/auth',
    authController(deps.auth, { cookieSecure: deps.cookieSecure }),
  )
  v1.use(inventoryController(deps.inventory))
  v1.use('/warehouses', warehouseController(deps.warehouses))
  v1.use('/stock-adjustments', adjustmentController(deps.adjustments))
  v1.use('/stock-movements', movementController(deps.movements))
  v1.use('/stocktakes', stocktakeController(deps.stocktakes))
  app.use('/api/v1', v1)

  app.use((_req, _res) => {
    throw new HttpError(404, 'Không tìm thấy tài nguyên.')
  })
  app.use(errorHandler)
  return app
}
