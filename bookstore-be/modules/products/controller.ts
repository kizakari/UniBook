import {
  Router,
  type Request,
  type Response,
  type ErrorRequestHandler,
} from 'express'
import type { Database } from '../../config/database.js'
import { HttpError } from '../../config/lib/errors.js'
import {
  assertRole,
  PRODUCT_MANAGE_ROLES,
  PRODUCT_VIEW_ROLES,
} from '../auth/rbac.js'
import { Store, check, tag, type Row } from './model.js'
import { filePath, parseFile, removeFile, saveFile } from './files.js'
import * as v from './validation.js'
import * as service from './service.js'

const param = (req: Request, key: string) => v.id.parse(req.params[key])
const product = '/products/:pid'
const variants = product + '/variants'
const images = product + '/images'
const assets = '/variants/:vid/digital-assets'

function page(
  res: Response,
  rows: Row[],
  q: { page: number; limit: number },
  detail: service.Detail,
) {
  const start = (q.page - 1) * q.limit
  res
    .set('ETag', tag(detail))
    .json({
      data: rows.slice(start, start + q.limit),
      meta: { ...q, total: rows.length },
    })
}
type FileData = Awaited<ReturnType<typeof parseFile>>
type Output = {
  kind:
    | 'product'
    | 'detail'
    | 'authors'
    | 'images'
    | 'delete'
    | 'variant'
    | 'asset'
    | 'image'
  id?: string
  created?: boolean
  remove?: string
}

export function productsController(db: Database) {
  const router = Router()
  const store = new Store(db)

  async function owner(s: Store, req: Request) {
    if (req.params.pid) return param(req, 'pid')
    return (
      await s.one(
        'SELECT product_id FROM unibook.product_variants WHERE id=$1',
        [param(req, 'vid')],
      )
    ).product_id
  }

  async function audit(
    s: Store,
    req: Request,
    after: service.Detail,
    before?: service.Detail,
  ) {
    const reason =
      typeof req.body?.reason === 'string' ? req.body.reason.trim() : undefined
    const fields = (p: service.Detail) => ({
      status: p.status,
      etag: tag(p),
      variant_count: p.variants.length,
      image_count: p.images.length,
      asset_count: p.assets.length,
    })
    await s.insert('audit_logs', {
      actor_id: req.user!.id,
      entity_type: 'PRODUCT',
      entity_id: after.id,
      action: !before
        ? 'CREATE'
        : req.route.path === product + '/restore'
          ? 'RESTORE'
          : req.route.path === product + '/status'
            ? 'STATUS'
            : 'UPDATE',
      old_values: before ? JSON.stringify(fields(before)) : null,
      new_values: JSON.stringify({
        ...fields(after),
        source: req.method + ' ' + req.baseUrl + req.path,
        reason,
      }),
    })
  }

  // Every existing resource uses the ETag from its complete product profile.
  async function change(
    req: Request,
    res: Response,
    job: (s: Store, p: service.Detail, file?: FileData) => Promise<Output>,
    upload?: 'image' | 'asset',
  ) {
    if (req.user)
      assertRole(
        req.user,
        PRODUCT_MANAGE_ROLES,
        'Chỉ Quản lý sản phẩm mới có quyền chỉnh sửa thông tin ấn phẩm.',
      )
    const version = req.get('If-Match')?.trim()
    if (!version)
      throw new HttpError(428, 'Thiếu If-Match.', 'PRECONDITION_REQUIRED')
    const file = upload ? await parseFile(req, upload === 'asset') : undefined
    let stored = false
    const result = await store
      .run(async (s) => {
        const pid = await owner(s, req)
        await s.one('SELECT id FROM unibook.products WHERE id=$1 FOR UPDATE', [
          pid,
        ])
        const before = await s.detail(pid)
        if (tag(before) !== version)
          throw new HttpError(
            412,
            'Hồ sơ đã thay đổi. Hãy tải lại trước khi lưu.',
            'STALE_VERSION',
          )
        if (
          before.status === 'ARCHIVED' &&
          req.route.path !== product + '/restore'
        )
          throw new HttpError(409, 'Hãy khôi phục ấn phẩm trước khi chỉnh sửa.')
        const out = await job(s, before, file)
        if (file) {
          await saveFile(file)
          stored = true
        }
        if (!['product', 'detail'].includes(out.kind))
          await s.query(
            'UPDATE unibook.products SET updated_at=clock_timestamp() WHERE id=$1 RETURNING id',
            [pid],
          )
        const detail = await s.detail(pid)
        await audit(s, req, detail, before)
        return { out, detail }
      })
      .catch(async (error: unknown) => {
        if (stored && file) await removeFile(file.info.storage_key)
        throw error
      })
    const { out, detail } = result
    if (out.remove) await removeFile(out.remove)
    res.set('ETag', tag(detail))
    if (out.kind === 'delete') {
      res.status(204).end()
      return
    }
    let data: unknown = detail
    if (out.kind === 'product')
      data = Object.fromEntries(
        Object.entries(detail).filter(
          ([key]) =>
            ![
              'authors',
              'images',
              'variants',
              'assets',
              'category_name',
              'category_status',
            ].includes(key),
        ),
      )
    if (out.kind === 'authors') data = detail.authors
    if (out.kind === 'images') data = detail.images
    if (out.kind === 'variant') data = service.member(detail.variants, out.id!)
    if (out.kind === 'asset') data = service.member(detail.assets, out.id!)
    if (out.kind === 'image') data = service.member(detail.images, out.id!)
    res.status(out.created ? 201 : 200).json({ data })
  }

  router.get('/products', async (req, res) => {
    if (req.user)
      assertRole(
        req.user,
        PRODUCT_VIEW_ROLES,
        'Bạn không có quyền xem danh sách ấn phẩm.',
      )
    const q = v.filters.parse(req.query)
    res.json(await store.run((s) => s.list(q), false))
  })
  router.get(product, async (req, res) => {
    if (req.user) assertRole(req.user, PRODUCT_VIEW_ROLES)
    const data = await store.run((s) => s.detail(param(req, 'pid')), false)
    res.set('ETag', tag(data)).json({ data })
  })
  router.post('/products', async (req, res) => {
    if (req.user)
      assertRole(
        req.user,
        PRODUCT_MANAGE_ROLES,
        'Chỉ Quản lý sản phẩm mới có quyền thêm ấn phẩm.',
      )
    const data = await store.run(async (s) => {
      const created = await service.create(s, req.body)
      await audit(s, req, created)
      return created
    })
    res
      .location('/api/v1/products/' + data.id)
      .set('ETag', tag(data))
      .status(201)
      .json({ data })
  })
  router.patch(product, (req, res) =>
    change(req, res, async (s, p) => {
      const input = v.update.parse(req.body)
      if (input.category_id && input.category_id !== p.category_id)
        await s.category(input.category_id)
      await s.patch('products', p.id, input)
      return { kind: 'detail' }
    }),
  )
  router.post(product + '/status', (req, res) =>
    change(req, res, async (s, p) => {
      await service.productStatus(s, p, req.body)
      return { kind: 'product' }
    }),
  )
  router.post(product + '/restore', (req, res) =>
    change(req, res, async (s, p) => {
      v.restore.parse(req.body)
      check(p.status === 'ARCHIVED', 'Ấn phẩm chưa lưu trữ.')
      await s.patch('products', p.id, { status: 'DRAFT', archived_at: null })
      return { kind: 'product' }
    }),
  )
  router.put(product + '/authors', (req, res) =>
    change(req, res, async (s, p) => {
      await service.link(s, p.id, v.authors.parse(req.body).authors)
      return { kind: 'authors' }
    }),
  )
  router.get(variants, async (req, res) => {
    const q = v.variantList.parse(req.query)
    const p = await store.run((s) => s.detail(param(req, 'pid')), false)
    page(
      res,
      p.variants.filter((x) => !q.status || x.status === q.status),
      q,
      p,
    )
  })
  router.post(variants, (req, res) =>
    change(req, res, async (s, p) => {
      const row = await service.sku(s, p, req.body)
      return { kind: 'variant', id: row.id, created: true }
    }),
  )
  router.patch(variants + '/:vid', (req, res) =>
    change(req, res, async (s, p) => {
      const row = await service.sku(s, p, req.body, param(req, 'vid'))
      return { kind: 'variant', id: row.id }
    }),
  )
  router.post(variants + '/:vid/status', (req, res) =>
    change(req, res, async (s, p) => {
      const row = await service.switchSku(s, p, param(req, 'vid'), req.body)
      return { kind: 'variant', id: row.id }
    }),
  )
  router.get(images + '/:iid/content', async (req, res) => {
    const row = await store.one(
      'SELECT storage_key,mime_type FROM unibook.product_images WHERE product_id=$1 AND id=$2',
      [param(req, 'pid'), param(req, 'iid')],
    )
    check(
      ['image/jpeg', 'image/png', 'image/webp'].includes(row.mime_type),
      'Ảnh không hợp lệ.',
      404,
    )
    res
      .type(row.mime_type)
      .sendFile(filePath(row.storage_key), {
        dotfiles: 'allow',
        cacheControl: false,
      })
  })
  router.post(images, (req, res) =>
    change(
      req,
      res,
      async (s, p, file) => ({
        kind: 'image',
        created: true,
        id: await service.addImage(s, p, file!),
      }),
      'image',
    ),
  )
  router.delete(images + '/:iid', (req, res) =>
    change(req, res, async (s, p) => {
      const row = await s.one(
        'DELETE FROM unibook.product_images WHERE id=$1 AND product_id=$2 RETURNING storage_key',
        [param(req, 'iid'), p.id],
      )
      return { kind: 'delete', remove: row.storage_key }
    }),
  )
  router.patch(images + '/display', (req, res) =>
    change(req, res, async (s, p) => {
      await service.arrange(s, p, req.body)
      return { kind: 'images' }
    }),
  )
  router.get(assets, async (req, res) => {
    const vid = param(req, 'vid')
    const p = await store.run(async (s) => s.detail(await owner(s, req)), false)
    check(
      service.member(p.variants, vid).variant_type === 'DIGITAL',
      'Chỉ áp dụng cho bản số.',
    )
    page(
      res,
      p.assets.filter((a) => a.variant_id === vid),
      v.paging.parse(req.query),
      p,
    )
  })
  for (const replace of [false, true]) {
    router.post(assets + (replace ? '/:aid/replace' : ''), (req, res) =>
      change(
        req,
        res,
        async (s, p, file) => ({
          kind: 'asset',
          created: true,
          id: await service.storeAsset(
            s,
            p,
            param(req, 'vid'),
            file!,
            String(req.user!.id),
            replace ? param(req, 'aid') : undefined,
          ),
        }),
        'asset',
      ),
    )
  }
  router.patch(assets + '/:aid', (req, res) =>
    change(req, res, async (s, p) => {
      const id = param(req, 'aid')
      await service.editAsset(s, p, param(req, 'vid'), id, req.body)
      return { kind: 'asset', id }
    }),
  )
  const errors: ErrorRequestHandler = (err, _req, _res, next) => {
    switch (err?.parent?.code) {
      case '23505':
        return next(
          new HttpError(
            409,
            'SKU, đường dẫn hoặc liên kết đã tồn tại.',
            'DUPLICATE',
          ),
        )
      case '23503':
        return next(
          new HttpError(
            422,
            'Danh mục, tác giả hoặc liên kết không còn hợp lệ.',
          ),
        )
      case '40001':
      case '40P01':
        return next(new HttpError(409, 'Có cập nhật đồng thời. Hãy tải lại.'))
      default:
        next(err)
    }
  }
  router.use(errors)
  return router
}
