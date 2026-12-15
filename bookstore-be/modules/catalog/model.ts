import type { Database, Book, ProductModel } from '../../config/database.js'
import { HttpError } from '../../config/lib/errors.js'

export interface BooksModel {
  list(): Promise<Book[]>
  get(slug: string): Promise<Book>
}

export function mapProductToBook(product: ProductModel): Book {
  const orderedAuthors = [...(product.productAuthors ?? [])]
    .sort((a, b) => a.authorOrder - b.authorOrder)
    .map((entry) => entry.author?.name?.trim() ?? '')
    .filter((name) => name.length > 0)
  const author = [...new Set(orderedAuthors)].join(', ')

  const activePrices = (product.variants ?? [])
    .map((variant) => Number(variant.price))
    .filter((value) => Number.isFinite(value))
  const price = activePrices.length > 0 ? Math.min(...activePrices) : 0

  return {
    id: String(product.id),
    slug: product.slug,
    title: product.title,
    author,
    description: product.description ?? '',
    price,
  }
}

export function createBooksModel(db: Database): BooksModel {
  const include = [
    {
      model: db.Category,
      as: 'category',
      attributes: ['id', 'name', 'slug'],
      where: { status: 'ACTIVE' },
      required: true,
    },
    {
      model: db.ProductAuthor,
      as: 'productAuthors',
      separate: true,
      order: [['authorOrder', 'ASC']] as [string, 'ASC' | 'DESC'][],
      include: [
        {
          model: db.Author,
          as: 'author',
          attributes: ['id', 'name'],
        },
      ],
    },
    {
      model: db.ProductVariant,
      as: 'variants',
      separate: true,
      where: { status: 'ACTIVE' },
      order: [
        ['price', 'ASC'],
        ['id', 'ASC'],
      ] as [string, 'ASC' | 'DESC'][],
    },
  ]

  return {
    async list() {
      const products = await db.Product.findAll({
        where: { status: 'ACTIVE' },
        include,
        order: [['title', 'ASC']],
        limit: 100,
      })
      return products.map(mapProductToBook)
    },
    async get(slug) {
      const product = await db.Product.findOne({
        where: { slug, status: 'ACTIVE' },
        include,
      })
      if (!product) throw new HttpError(404, 'Không tìm thấy ấn phẩm mẫu.')
      return mapProductToBook(product)
    },
  }
}
