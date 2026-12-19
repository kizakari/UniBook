import { QueryTypes, Transaction } from 'sequelize'
import { createHash } from 'node:crypto'
import type { Database } from '../../config/database.js'
import { HttpError } from '../../config/lib/errors.js'
import type { filters } from './validation.js'
import type { z } from 'zod'

export type Row = Record<string, unknown> & {
  id: string
  product_id: string
  variant_id: string | null
  status: string
  category_id: string
  variant_type: string
  format: string
  isbn: string | null
  storage_key: string
  is_active: boolean
  is_primary: boolean
  version: number
  mime_type: string
}
export function check(ok: unknown, message: string, status = 409): asserts ok {
  if (!ok) throw new HttpError(status, message)
}
export function tag(value: unknown) {
  return (
    '"' + createHash('sha256').update(JSON.stringify(value)).digest('hex') + '"'
  )
}
export const imageCols =
  'id,product_id,variant_id,file_name,mime_type,file_size_bytes,alt_text,image_type,is_primary,sort_order,created_at,updated_at'
export const digitalCols =
  'id,variant_id,file_name,mime_type,file_size_bytes,version,version_notes,is_active,uploaded_by,created_at,updated_at'

// All table and column names below come from static SQL or strict Zod shapes.
export class Store {
  private db: Database
  private tx?: Transaction
  constructor(db: Database, tx?: Transaction) {
    this.db = db
    this.tx = tx
  }

  run<T>(job: (s: Store) => Promise<T>, write = true) {
    return this.db.sequelize.transaction(
      {
        isolationLevel: write
          ? Transaction.ISOLATION_LEVELS.READ_COMMITTED
          : Transaction.ISOLATION_LEVELS.REPEATABLE_READ,
      },
      (tx) => job(new Store(this.db, tx)),
    )
  }
  query(sql: string, bind: unknown[] = []) {
    return this.db.sequelize.query<Row>(sql, {
      bind,
      type: QueryTypes.SELECT,
      transaction: this.tx,
    })
  }
  async one(sql: string, bind: unknown[] = []) {
    const row = (await this.query(sql, bind))[0]
    check(row, 'Không tìm thấy dữ liệu.', 404)
    return row
  }
  insert(table: string, data: Record<string, unknown>, suffix = '') {
    const keys = Object.keys(data)
    const values = keys.map((_, i) => '$' + (i + 1))
    return this.query(
      `INSERT INTO unibook.${table} (${keys.join(',')}) VALUES (${values.join(',')}) ${suffix} RETURNING *`,
      Object.values(data),
    )
  }
  patch(table: string, id: string, data: Record<string, unknown>) {
    const columns = Object.keys(data).map((key, i) => key + '=$' + (i + 2))
    return this.one(
      `UPDATE unibook.${table} SET ${columns.join(',')} WHERE id=$1 RETURNING *`,
      [id, ...Object.values(data)],
    )
  }
  async list(x: z.infer<typeof filters>) {
    const args: unknown[] = []
    const add = (v: unknown) => '$' + args.push(v)
    const where = ['true']
    const like = (v: string) =>
      add('%' + v.replace(/[\\%_]/g, (c) => '\\' + c) + '%')
    if (x.keyword) {
      const k = like(x.keyword)
      where.push(`(p.title ILIKE ${k} OR p.slug ILIKE ${k} OR EXISTS
        (SELECT 1 FROM unibook.product_variants v WHERE v.product_id=p.id AND (v.sku ILIKE ${k} OR v.isbn ILIKE ${k}))
        OR EXISTS (SELECT 1 FROM unibook.product_authors l JOIN unibook.authors a ON a.id=l.author_id
        WHERE l.product_id=p.id AND a.name ILIKE ${k}))`)
    }
    for (const key of ['category_id', 'status', 'publication_year'] as const)
      if (x[key]) where.push('p.' + key + '=' + add(x[key]))
    for (const key of ['publisher', 'language'] as const)
      if (x[key]) where.push('p.' + key + ' ILIKE ' + like(x[key]))
    if (x.author_id)
      where.push(
        'EXISTS (SELECT 1 FROM unibook.product_authors l WHERE l.product_id=p.id AND l.author_id=' +
          add(x.author_id) +
          ')',
      )
    if (x.variant_type || x.format) {
      const conditions = ['v.product_id=p.id']
      if (x.variant_type)
        conditions.push('v.variant_type=' + add(x.variant_type))
      if (x.format) conditions.push('v.format=' + add(x.format))
      where.push(
        'EXISTS (SELECT 1 FROM unibook.product_variants v WHERE ' +
          conditions.join(' AND ') +
          ')',
      )
    }
    const from =
      ' FROM unibook.products p JOIN unibook.categories c ON c.id=p.category_id WHERE ' +
      where.join(' AND ')
    const total = Number(
      (await this.one('SELECT count(*) AS total' + from, args)).total,
    )
    const data = await this.query(
      `SELECT p.*,c.name AS category_name,
      (SELECT count(*)::int FROM unibook.product_variants v WHERE v.product_id=p.id) AS variant_count,
      (SELECT to_jsonb(i)-'storage_key'||jsonb_build_object('id',i.id::text,'product_id',i.product_id::text,'file_size_bytes',i.file_size_bytes::text)
       FROM unibook.product_images i WHERE i.product_id=p.id AND i.variant_id IS NULL AND i.is_primary LIMIT 1) AS primary_image
       ${from} ORDER BY p.updated_at DESC,p.id DESC LIMIT ${add(x.limit)} OFFSET ${add((x.page - 1) * x.limit)}`,
      args,
    )
    return { data, meta: { page: x.page, limit: x.limit, total } }
  }
  async detail(pid: string) {
    const p = await this.one(
      `SELECT p.*,c.name AS category_name,c.status AS category_status
      FROM unibook.products p JOIN unibook.categories c ON p.category_id=c.id WHERE p.id=$1`,
      [pid],
    )
    const authors = await this.query(
      `SELECT l.*,a.name FROM unibook.product_authors l JOIN unibook.authors a ON a.id=l.author_id
      WHERE l.product_id=$1 ORDER BY l.author_order,l.author_id,l.role`,
      [pid],
    )
    const variants = await this.query(
      'SELECT * FROM unibook.product_variants WHERE product_id=$1 ORDER BY id',
      [pid],
    )
    const images = await this.query(
      `SELECT ${imageCols} FROM unibook.product_images WHERE product_id=$1 ORDER BY sort_order,id`,
      [pid],
    )
    const assets = await this.query(
      `SELECT ${digitalCols} FROM unibook.digital_assets WHERE variant_id IN
      (SELECT id FROM unibook.product_variants WHERE product_id=$1) ORDER BY variant_id,version DESC`,
      [pid],
    )
    return { ...p, authors, variants, images, assets }
  }
  async category(id: string) {
    const category = await this.one(
      'SELECT * FROM unibook.categories WHERE id=$1 FOR SHARE',
      [id],
    )
    check(category.status === 'ACTIVE', 'Danh mục đã ngừng sử dụng.')
  }
  async stockGuard(pid: string, vid: string | null, blockStock: boolean) {
    await this.query(
      'SELECT id FROM unibook.product_variants WHERE product_id=$1 AND ($2::bigint IS NULL OR id=$2) ORDER BY id FOR UPDATE',
      [pid, vid],
    )
    if (blockStock)
      await this.query(
        'SELECT id FROM unibook.inventory WHERE variant_id IN (SELECT id FROM unibook.product_variants WHERE product_id=$1 AND ($2::bigint IS NULL OR id=$2)) ORDER BY id FOR UPDATE',
        [pid, vid],
      )
    const open = ['receipt', 'issue']
      .map(
        (t) => `EXISTS (SELECT 1 FROM unibook.stock_${t}_items item
      JOIN unibook.stock_${t}s doc ON doc.id=item.${t}_id
      WHERE item.variant_id=v.id AND (doc.status NOT IN ('COMPLETED','CLOSED','CANCELLED','REJECTED')
      OR EXISTS (SELECT 1 FROM unibook.stock_${t}_batches b WHERE b.${t}_id=doc.id
      AND b.status NOT IN ('COMPLETED','CANCELLED','REJECTED'))))`,
      )
      .join(' OR ')
    const hits = await this.query(
      `SELECT v.id FROM unibook.product_variants v WHERE v.product_id=$1
      AND ($2::bigint IS NULL OR v.id=$2) AND (${open} OR ($3::boolean AND EXISTS
      (SELECT 1 FROM unibook.inventory i WHERE i.variant_id=v.id AND (i.quantity_on_hand>0 OR i.quantity_reserved>0)))) LIMIT 1`,
      [pid, vid, blockStock],
    )
    check(
      !hits.length,
      blockStock
        ? 'Còn tồn kho hoặc chứng từ đang xử lý.'
        : 'Còn chứng từ nhập hoặc xuất đang xử lý.',
    )
  }
}
