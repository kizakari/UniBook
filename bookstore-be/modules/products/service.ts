import type { Store, Row } from './model.js'
import { check } from './model.js'
import * as v from './validation.js'
import type { z } from 'zod'
import type { parseFile } from './files.js'

export type Detail = Awaited<ReturnType<Store['detail']>>
type Upload = Awaited<ReturnType<typeof parseFile>>
export function member(rows: Row[], id: string) {
  const row = rows.find((x) => x.id === id)
  check(row, 'Dữ liệu không thuộc ấn phẩm đã chọn.', 404)
  return row
}
export async function link(
  s: Store,
  pid: string,
  links: z.infer<typeof v.authors>['authors'],
) {
  await s.query(
    'DELETE FROM unibook.product_authors WHERE product_id=$1 RETURNING author_id',
    [pid],
  )
  for (const item of links)
    await s.insert('product_authors', { product_id: pid, ...item })
}
export async function create(s: Store, body: unknown) {
  const { authors, ...data } = v.create.parse(body)
  await s.category(data.category_id)
  const base =
    data.title
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'an-pham'
  for (let i = 0; i < 1000; i++) {
    const tail = i ? '-' + (i + 1) : ''
    const slug = base.slice(0, 255 - tail.length).replace(/-+$/, '') + tail
    const [row] = await s.insert(
      'products',
      { ...data, slug },
      'ON CONFLICT (slug) DO NOTHING',
    )
    if (row) {
      await link(s, row.id, authors)
      return s.detail(row.id)
    }
  }
  throw new Error('Slug allocation failed')
}
function valid(kind: string, format: string) {
  return kind === 'DIGITAL'
    ? ['PDF', 'EPUB'].includes(format)
    : ['PAPERBACK', 'HARDCOVER'].includes(format)
}
export async function productStatus(s: Store, p: Detail, body: unknown) {
  const { status } = v.status.parse(body)
  check(
    status !== p.status && (status !== 'INACTIVE' || p.status === 'ACTIVE'),
    'Chuyển trạng thái không hợp lệ.',
  )
  if (status === 'ACTIVE') {
    await s.category(p.category_id)
    check(
      p.variants.some(
        (r) =>
          r.status === 'ACTIVE' &&
          valid(r.variant_type, r.format) &&
          Number(r.price) >= 0,
      ),
      'Cần ít nhất một biến thể đang hoạt động có định dạng và giá hợp lệ.',
    )
  } else await s.stockGuard(p.id, null, status === 'ARCHIVED')
  return s.patch('products', p.id, {
    status,
    archived_at: status === 'ARCHIVED' ? new Date() : null,
  })
}
export async function sku(s: Store, p: Detail, body: unknown, vid?: string) {
  if (!vid) {
    const data = v.variant.parse(body)
    check(
      valid(data.variant_type, data.format),
      'Định dạng không khớp loại biến thể.',
      422,
    )
    check(
      data.variant_type === 'PHYSICAL' || !data.weight_grams,
      'Bản số không có khối lượng.',
      422,
    )
    return (
      await s.insert('product_variants', { ...data, product_id: p.id })
    )[0]!
  }
  const current = member(p.variants, vid)
  const data = v.editVariant.parse(body)
  check(
    valid(current.variant_type, data.format ?? current.format),
    'Định dạng không hợp lệ.',
    422,
  )
  check(
    current.variant_type === 'PHYSICAL' || !data.weight_grams,
    'Bản số không có khối lượng.',
    422,
  )
  const newFormat = data.format !== undefined && data.format !== current.format
  if (newFormat || (data.isbn !== undefined && data.isbn !== current.isbn)) {
    const history = await s.query(
      'SELECT id FROM unibook.stock_movements WHERE variant_id=$1 LIMIT 1',
      [vid],
    )
    check(
      !history.length,
      'Không thể đổi ISBN hoặc định dạng khi đã có lịch sử kho.',
    )
    check(
      !newFormat || !p.assets.some((x) => x.variant_id === vid),
      'Biến thể đã có tệp số. Hãy tạo biến thể mới nếu cần đổi định dạng.',
    )
  }
  return s.patch('product_variants', vid, data)
}
export async function switchSku(
  s: Store,
  p: Detail,
  vid: string,
  body: unknown,
) {
  const row = member(p.variants, vid)
  const { status } = v.skuStatus.parse(body)
  check(row.status !== status, 'Biến thể đã ở trạng thái này.')
  if (status === 'INACTIVE') {
    check(
      p.status !== 'ACTIVE' ||
        p.variants.some(
          (x) =>
            x.id !== vid &&
            x.status === 'ACTIVE' &&
            valid(x.variant_type, x.format),
        ),
      'Không thể ngừng biến thể hoạt động cuối cùng của ấn phẩm đang hoạt động.',
    )
    await s.stockGuard(p.id, vid, true)
  }
  return s.patch('product_variants', vid, { status })
}
export async function addImage(s: Store, p: Detail, file: Upload) {
  const input = v.image.parse(file.fields)
  if (input.variant_id) member(p.variants, input.variant_id)
  const scope = input.variant_id ?? null
  if (input.is_primary)
    await s.query(
      `UPDATE unibook.product_images SET is_primary=false
    WHERE product_id=$1 AND variant_id IS NOT DISTINCT FROM $2::bigint AND is_primary RETURNING id`,
      [p.id, scope],
    )
  const row = (
    await s.insert('product_images', {
      product_id: p.id,
      ...file.info,
      ...input,
    })
  )[0]!
  return row.id
}
export async function arrange(s: Store, p: Detail, body: unknown) {
  const { images } = v.display.parse(body)
  const ids = new Set(images.map((x) => x.image_id))
  check(ids.size === images.length, 'Ảnh bị lặp.', 422)
  const primary = new Set<string | null>()
  for (const item of images) {
    const row = member(p.images, item.image_id)
    if (item.is_primary) {
      check(
        !primary.has(row.variant_id),
        'Chỉ chọn một ảnh đại diện cho mỗi phạm vi.',
        422,
      )
      primary.add(row.variant_id)
    }
  }
  for (const row of p.images)
    if (row.is_primary && (ids.has(row.id) || primary.has(row.variant_id)))
      await s.patch('product_images', row.id, { is_primary: false })
  for (const { image_id, ...data } of images)
    await s.patch('product_images', image_id, data)
}
function assetRow(p: Detail, vid: string, aid: string) {
  const row = member(p.assets, aid)
  check(row.variant_id === vid, 'Tệp không thuộc biến thể này.', 404)
  return row
}
async function deactivateOthers(s: Store, vid: string) {
  await s.query(
    'UPDATE unibook.digital_assets SET is_active=false WHERE variant_id=$1 AND is_active RETURNING id',
    [vid],
  )
}
export async function storeAsset(
  s: Store,
  p: Detail,
  vid: string,
  file: Upload,
  user: string,
  aid?: string,
) {
  const variant = member(p.variants, vid)
  check(
    variant.variant_type === 'DIGITAL',
    'Chỉ biến thể số mới có tài nguyên số.',
  )
  check(
    variant.format === 'PDF'
      ? file.info.mime_type === 'application/pdf'
      : variant.format === 'EPUB' &&
          file.info.mime_type === 'application/epub+zip',
    'Tệp không khớp định dạng của biến thể.',
    422,
  )
  const input = v.upload.parse(file.fields)
  if (aid) {
    check(
      assetRow(p, vid, aid).is_active,
      'Chỉ thay thế phiên bản đang hoạt động.',
    )
    await deactivateOthers(s, vid)
  }
  const version =
    1 +
    p.assets
      .filter((x) => x.variant_id === vid)
      .reduce((n, x) => Math.max(n, x.version), 0)
  const row = (
    await s.insert('digital_assets', {
      ...file.info,
      ...input,
      variant_id: vid,
      version,
      is_active: Boolean(aid),
      uploaded_by: user,
      checksum_sha256: file.checksum,
    })
  )[0]!
  return row.id
}
export async function editAsset(
  s: Store,
  p: Detail,
  vid: string,
  aid: string,
  body: unknown,
) {
  assetRow(p, vid, aid)
  const input = v.asset.parse(body)
  if (input.is_active) await deactivateOthers(s, vid)
  await s.patch('digital_assets', aid, input)
}
