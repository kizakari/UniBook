// API Quản trị tài khoản & Luân chuyển kho — chỉ dành cho SYSTEM_ADMIN.
import { Router, type Request } from 'express'
import { z } from 'zod'
import { HttpError } from '../../config/lib/errors.js'
import { requireAuth } from '../auth/middleware.js'
import { assertRole } from '../auth/rbac.js'
import type { UserAdminStore } from './store.js'

const ID_RE = /^[1-9]\d{0,18}$/
const USERNAME_RE = /^[a-z0-9._-]{3,50}$/
const ROLES = [
  'SYSTEM_ADMIN',
  'PRODUCT_MANAGER',
  'INVENTORY_MANAGER',
  'WAREHOUSE_STAFF',
] as const

const listQuery = z
  .object({
    keyword: z.string().trim().max(100).optional(),
    role: z.enum(ROLES).optional(),
    warehouse_id: z.string().regex(ID_RE).optional(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict()

const createBody = z
  .object({
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(
        USERNAME_RE,
        'Tên đăng nhập gồm 3–50 ký tự chữ thường, số, dấu chấm, gạch dưới hoặc gạch ngang.',
      ),
    display_name: z.string().trim().min(2, 'Họ tên tối thiểu 2 ký tự.').max(150),
    password: z
      .string()
      .min(8, 'Mật khẩu tối thiểu 8 ký tự.')
      .max(128),
    role: z.enum(ROLES),
    scope_type: z.enum(['GLOBAL', 'WAREHOUSE']),
    warehouse_id: z.string().regex(ID_RE).nullable().optional().default(null),
  })
  .strict()

const updateBody = z
  .object({
    display_name: z.string().trim().min(2, 'Họ tên tối thiểu 2 ký tự.').max(150),
    role: z.enum(ROLES),
    scope_type: z.enum(['GLOBAL', 'WAREHOUSE']),
    warehouse_id: z.string().regex(ID_RE).nullable().optional().default(null),
  })
  .strict()

const transferBody = z
  .object({
    warehouse_id: z.string().regex(ID_RE, 'Kho đích không hợp lệ.'),
    reason: z
      .string()
      .trim()
      .min(3, 'Vui lòng nhập lý do luân chuyển (tối thiểu 3 ký tự).')
      .max(500),
  })
  .strict()

const statusBody = z
  .object({
    status: z.enum(['ACTIVE', 'INACTIVE']),
  })
  .strict()

const resetPasswordBody = z
  .object({
    password: z.string().min(8, 'Mật khẩu mới tối thiểu 8 ký tự.').max(128),
  })
  .strict()

function userIdParam(req: Request): string {
  const id = String(req.params.userId)
  if (!ID_RE.test(id)) {
    throw new HttpError(404, 'Không tìm thấy tài khoản.', 'NOT_FOUND')
  }
  return id
}

export function usersController(store: UserAdminStore) {
  const router = Router()
  router.use(requireAuth)
  router.use((req, _res, next) => {
    assertRole(
      req.user!,
      ['SYSTEM_ADMIN'],
      'Chỉ Quản trị viên hệ thống mới có quyền quản trị tài khoản.',
    )
    next()
  })

  router.get('/', async (req, res) => {
    const query = listQuery.parse(req.query)
    const { rows, total } = await store.list(query)
    res.json({
      data: rows,
      meta: { page: query.page, limit: query.limit, total },
    })
  })

  router.post('/', async (req, res) => {
    const input = createBody.parse(req.body ?? {})
    const created = await store.create(input, req.user!.id)
    res.status(201).json({ data: created })
  })

  router.patch('/:userId', async (req, res) => {
    const input = updateBody.parse(req.body ?? {})
    const updated = await store.update(userIdParam(req), input, req.user!.id)
    res.json({ data: updated })
  })

  router.post('/:userId/transfer-warehouse', async (req, res) => {
    const input = transferBody.parse(req.body ?? {})
    const updated = await store.transferWarehouse(
      userIdParam(req),
      input,
      req.user!.id,
    )
    res.json({ data: updated })
  })

  router.post('/:userId/status', async (req, res) => {
    const { status } = statusBody.parse(req.body ?? {})
    const updated = await store.setStatus(
      userIdParam(req),
      status,
      req.user!.id,
    )
    res.json({ data: updated })
  })

  router.post('/:userId/reset-password', async (req, res) => {
    const { password } = resetPasswordBody.parse(req.body ?? {})
    await store.resetPassword(userIdParam(req), password, req.user!.id)
    res.json({ data: { ok: true } })
  })

  return router
}
