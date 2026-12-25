import { Router, type Request } from 'express'
import { HttpError } from '../../config/lib/errors.js'
import { requireAuth } from '../auth/middleware.js'
import {
  assertRole,
  WAREHOUSE_MANAGE_ROLES,
  WAREHOUSE_VIEW_ROLES,
} from '../auth/rbac.js'
import { etagOf, parseIfMatch, supplierErrors } from './rules.js'
import {
  changeSupplierStatusBody,
  createSupplierBody,
  ID_PATTERN,
  listSupplierQuery,
  TOKEN_PATTERN,
  updateSupplierBody,
} from './schemas.js'
import type { SupplierStore } from './store.js'

function supplierId(req: Request) {
  const id = String(req.params.supplierId)
  if (!ID_PATTERN.test(id)) throw supplierErrors.notFound()
  return id
}

function ifMatch(req: Request) {
  const token = parseIfMatch(req.get('if-match'))
  if (!token)
    throw new HttpError(
      428,
      'Thiếu If-Match: cần gửi updated_at của bản đang sửa.',
      'PRECONDITION_REQUIRED',
    )
  if (!TOKEN_PATTERN.test(token)) throw supplierErrors.stale()
  return token
}

const actorId = (req: Request) => req.user!.id

export function supplierController(store: SupplierStore) {
  const router = Router()
  router.use(requireAuth)

  router.get('/', async (req, res) => {
    assertRole(
      req.user!,
      WAREHOUSE_VIEW_ROLES,
      'Bạn không có quyền xem danh sách nhà cung cấp.',
    )
    const query = listSupplierQuery.parse(req.query)
    const { rows, total } = await store.list(query)
    res.json({
      data: rows,
      meta: { page: query.page, limit: query.limit, total },
    })
  })

  router.get('/:supplierId', async (req, res) => {
    assertRole(
      req.user!,
      WAREHOUSE_VIEW_ROLES,
      'Bạn không có quyền xem thông tin nhà cung cấp.',
    )
    const supplier = await store.get(supplierId(req))
    if (!supplier) throw supplierErrors.notFound()
    res.setHeader('ETag', etagOf(supplier))
    res.json({ data: supplier })
  })

  router.post('/', async (req, res) => {
    assertRole(
      req.user!,
      WAREHOUSE_MANAGE_ROLES,
      'Chỉ Quản lý kho mới có quyền thêm nhà cung cấp.',
    )
    const input = createSupplierBody.parse(req.body ?? {})
    const supplier = await store.create(input, actorId(req))
    res
      .status(201)
      .location(`${req.baseUrl}/${supplier.id}`)
      .setHeader('ETag', etagOf(supplier))
      .json({ data: supplier })
  })

  router.patch('/:supplierId', async (req, res) => {
    assertRole(
      req.user!,
      WAREHOUSE_MANAGE_ROLES,
      'Chỉ Quản lý kho mới có quyền chỉnh sửa nhà cung cấp.',
    )
    const id = supplierId(req)
    const token = ifMatch(req)
    const patch = updateSupplierBody.parse(req.body ?? {})
    const supplier = await store.update(id, patch, token, actorId(req))
    res.setHeader('ETag', etagOf(supplier)).json({ data: supplier })
  })

  router.post('/:supplierId/status', async (req, res) => {
    assertRole(
      req.user!,
      WAREHOUSE_MANAGE_ROLES,
      'Chỉ Quản lý kho mới có quyền thay đổi trạng thái nhà cung cấp.',
    )
    const id = supplierId(req)
    const token = ifMatch(req)
    const change = changeSupplierStatusBody.parse(req.body ?? {})
    const supplier = await store.changeStatus(id, change, token, actorId(req))
    res.setHeader('ETag', etagOf(supplier)).json({ data: supplier })
  })

  return router
}
