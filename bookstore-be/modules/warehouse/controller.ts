// API kho API-026…030 (API_Specification §5). Chưa chia vai trò: mọi người đã đăng nhập đều dùng được;
// khi có vai trò, thêm kiểm tra quyền (IM tạo/sửa/đổi trạng thái; IM, WS xem) và phạm vi kho tại đây.
import { Router, type Request } from 'express'
import { HttpError } from '../../config/lib/errors.js'
import { requireAuth } from '../auth/middleware.js'
import {
  assertGlobalRole,
  assertRole,
  assertScopeAccess,
  WAREHOUSE_MANAGE_ROLES,
  WAREHOUSE_VIEW_ROLES,
} from '../auth/rbac.js'
import { etagOf, parseIfMatch, warehouseErrors } from './rules.js'
import {
  changeStatusBody,
  createWarehouseBody,
  ID_PATTERN,
  listWarehouseQuery,
  TOKEN_PATTERN,
  updateWarehouseBody,
} from './schemas.js'
import type { WarehouseStore } from './store.js'

function warehouseId(req: Request) {
  const id = String(req.params.warehouseId)
  if (!ID_PATTERN.test(id)) throw warehouseErrors.notFound()
  return id
}

/** If-Match bắt buộc khi sửa (API_Specification §2.1); token là updated_at lấy từ lần đọc trước. */
function ifMatch(req: Request) {
  const token = parseIfMatch(req.get('if-match'))
  if (!token)
    throw new HttpError(
      428,
      'Thiếu If-Match: cần gửi updated_at của bản đang sửa.',
      'PRECONDITION_REQUIRED',
    )
  if (!TOKEN_PATTERN.test(token)) throw warehouseErrors.stale()
  return token
}

const actorId = (req: Request) => req.user!.id

export function warehouseController(store: WarehouseStore) {
  const router = Router()
  router.use(requireAuth)

  router.get('/', async (req, res) => {
    assertRole(
      req.user!,
      WAREHOUSE_VIEW_ROLES,
      'Bạn không có quyền xem danh sách kho.',
    )
    const query = listWarehouseQuery.parse(req.query)
    const { rows, total } = await store.list(query)
    res.json({
      data: rows,
      meta: { page: query.page, limit: query.limit, total },
    })
  })

  router.get('/:warehouseId', async (req, res) => {
    assertRole(
      req.user!,
      WAREHOUSE_VIEW_ROLES,
      'Bạn không có quyền xem thông tin kho.',
    )
    const warehouse = await store.get(warehouseId(req))
    if (!warehouse) throw warehouseErrors.notFound()
    res.setHeader('ETag', etagOf(warehouse))
    res.json({ data: warehouse })
  })

  router.post('/', async (req, res) => {
    assertGlobalRole(
      req.user!,
      WAREHOUSE_MANAGE_ROLES,
      'Chỉ Quản lý kho tổng mới có quyền thêm kho mới.',
    )
    const input = createWarehouseBody.parse(req.body ?? {})
    const warehouse = await store.create(input, actorId(req))
    res
      .status(201)
      .location(`${req.baseUrl}/${warehouse.id}`)
      .setHeader('ETag', etagOf(warehouse))
      .json({ data: warehouse })
  })

  router.patch('/:warehouseId', async (req, res) => {
    const id = warehouseId(req)
    assertScopeAccess(
      req.user!,
      'WAREHOUSE',
      id,
      WAREHOUSE_MANAGE_ROLES,
      'Chỉ Quản lý kho phụ trách kho này mới có quyền chỉnh sửa thông tin kho.',
    )
    const token = ifMatch(req)
    const patch = updateWarehouseBody.parse(req.body ?? {})
    const warehouse = await store.update(id, patch, token, actorId(req))
    res.setHeader('ETag', etagOf(warehouse)).json({ data: warehouse })
  })

  router.post('/:warehouseId/status', async (req, res) => {
    const id = warehouseId(req)
    assertScopeAccess(
      req.user!,
      'WAREHOUSE',
      id,
      WAREHOUSE_MANAGE_ROLES,
      'Chỉ Quản lý kho phụ trách kho này mới có quyền thay đổi trạng thái kho.',
    )
    const token = ifMatch(req)
    const change = changeStatusBody.parse(req.body ?? {})
    const warehouse = await store.changeStatus(id, change, token, actorId(req))
    res.setHeader('ETag', etagOf(warehouse)).json({ data: warehouse })
  })

  return router
}
