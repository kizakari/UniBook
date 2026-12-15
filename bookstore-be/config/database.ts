import {
  Sequelize,
  DataTypes,
  Model,
  type InferAttributes,
  type InferCreationAttributes,
  type CreationOptional,
  type NonAttribute,
} from 'sequelize'

export const DATABASE_SCHEMA = 'unibook'

export interface Book {
  id: string
  slug: string
  title: string
  author: string
  description: string
  price: number
}

export class CategoryModel extends Model<
  InferAttributes<CategoryModel>,
  InferCreationAttributes<CategoryModel>
> {
  declare id: CreationOptional<string>
  declare parentId: CreationOptional<string | null>
  declare name: string
  declare slug: string
  declare description: CreationOptional<string | null>
  declare status: CreationOptional<'ACTIVE' | 'INACTIVE'>
  declare createdAt: CreationOptional<Date>
  declare updatedAt: CreationOptional<Date>
}

export class AuthorModel extends Model<
  InferAttributes<AuthorModel>,
  InferCreationAttributes<AuthorModel>
> {
  declare id: CreationOptional<string>
  declare name: string
  declare bio: CreationOptional<string | null>
  declare createdAt: CreationOptional<Date>
  declare updatedAt: CreationOptional<Date>
}

export class ProductModel extends Model<
  InferAttributes<ProductModel>,
  InferCreationAttributes<ProductModel>
> {
  declare id: CreationOptional<string>
  declare categoryId: string
  declare title: string
  declare slug: string
  declare description: CreationOptional<string | null>
  declare publisher: CreationOptional<string | null>
  declare publicationYear: CreationOptional<number | null>
  declare edition: CreationOptional<string | null>
  declare language: CreationOptional<string | null>
  declare status: CreationOptional<'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED'>
  declare createdAt: CreationOptional<Date>
  declare updatedAt: CreationOptional<Date>
  declare archivedAt: CreationOptional<Date | null>

  declare category?: NonAttribute<CategoryModel>
  declare productAuthors?: NonAttribute<ProductAuthorModel[]>
  declare variants?: NonAttribute<ProductVariantModel[]>
}

export class ProductAuthorModel extends Model<
  InferAttributes<ProductAuthorModel>,
  InferCreationAttributes<ProductAuthorModel>
> {
  declare productId: string
  declare authorId: string
  declare role: string
  declare authorOrder: number

  declare author?: NonAttribute<AuthorModel>
}

export class ProductVariantModel extends Model<
  InferAttributes<ProductVariantModel>,
  InferCreationAttributes<ProductVariantModel>
> {
  declare id: CreationOptional<string>
  declare productId: string
  declare sku: string
  declare variantType: 'PHYSICAL' | 'DIGITAL'
  declare format: string
  declare isbn: CreationOptional<string | null>
  declare price: string | number
  declare weightGrams: CreationOptional<number | null>
  declare pageCount: CreationOptional<number | null>
  declare status: CreationOptional<'ACTIVE' | 'INACTIVE'>
  declare createdAt: CreationOptional<Date>
  declare updatedAt: CreationOptional<Date>
}

export function createDatabase(url: string, ssl = false) {
  const sequelize = new Sequelize(url, {
    logging: false,
    schema: DATABASE_SCHEMA,
    dialectOptions: ssl
      ? { ssl: { require: true, rejectUnauthorized: true } }
      : {},
    pool: { min: 0, max: 5, acquire: 10000, idle: 10000 },
    retry: { max: 0 },
    define: { underscored: true, schema: DATABASE_SCHEMA },
  })

  class Category extends CategoryModel {}
  Category.init(
    {
      id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
      parentId: { type: DataTypes.BIGINT, allowNull: true, field: 'parent_id' },
      name: { type: DataTypes.STRING(255), allowNull: false },
      slug: { type: DataTypes.STRING(255), allowNull: false, unique: true },
      description: { type: DataTypes.TEXT, allowNull: true },
      status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'ACTIVE',
      },
      createdAt: {
        type: DataTypes.DATE,
        allowNull: false,
        field: 'created_at',
      },
      updatedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        field: 'updated_at',
      },
    },
    { sequelize, modelName: 'Category', tableName: 'categories' },
  )

  class Author extends AuthorModel {}
  Author.init(
    {
      id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
      name: { type: DataTypes.STRING(255), allowNull: false },
      bio: { type: DataTypes.TEXT, allowNull: true },
      createdAt: {
        type: DataTypes.DATE,
        allowNull: false,
        field: 'created_at',
      },
      updatedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        field: 'updated_at',
      },
    },
    { sequelize, modelName: 'Author', tableName: 'authors' },
  )

  class Product extends ProductModel {}
  Product.init(
    {
      id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
      categoryId: {
        type: DataTypes.BIGINT,
        allowNull: false,
        field: 'category_id',
      },
      title: { type: DataTypes.STRING(255), allowNull: false },
      slug: { type: DataTypes.STRING(255), allowNull: false, unique: true },
      description: { type: DataTypes.TEXT, allowNull: true },
      publisher: { type: DataTypes.STRING(255), allowNull: true },
      publicationYear: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'publication_year',
      },
      edition: { type: DataTypes.STRING(100), allowNull: true },
      language: { type: DataTypes.STRING(20), allowNull: true },
      status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'DRAFT',
      },
      createdAt: {
        type: DataTypes.DATE,
        allowNull: false,
        field: 'created_at',
      },
      updatedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        field: 'updated_at',
      },
      archivedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'archived_at',
      },
    },
    { sequelize, modelName: 'Product', tableName: 'products' },
  )

  class ProductAuthor extends ProductAuthorModel {}
  ProductAuthor.init(
    {
      productId: {
        type: DataTypes.BIGINT,
        primaryKey: true,
        allowNull: false,
        field: 'product_id',
      },
      authorId: {
        type: DataTypes.BIGINT,
        primaryKey: true,
        allowNull: false,
        field: 'author_id',
      },
      role: { type: DataTypes.STRING(30), primaryKey: true, allowNull: false },
      authorOrder: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'author_order',
      },
    },
    {
      sequelize,
      modelName: 'ProductAuthor',
      tableName: 'product_authors',
      timestamps: false,
    },
  )

  class ProductVariant extends ProductVariantModel {}
  ProductVariant.init(
    {
      id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
      productId: {
        type: DataTypes.BIGINT,
        allowNull: false,
        field: 'product_id',
      },
      sku: { type: DataTypes.STRING(50), allowNull: false, unique: true },
      variantType: {
        type: DataTypes.STRING(20),
        allowNull: false,
        field: 'variant_type',
      },
      format: { type: DataTypes.STRING(30), allowNull: false },
      isbn: { type: DataTypes.STRING(20), allowNull: true },
      price: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
      weightGrams: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'weight_grams',
      },
      pageCount: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'page_count',
      },
      status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'ACTIVE',
      },
      createdAt: {
        type: DataTypes.DATE,
        allowNull: false,
        field: 'created_at',
      },
      updatedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        field: 'updated_at',
      },
    },
    { sequelize, modelName: 'ProductVariant', tableName: 'product_variants' },
  )

  Category.hasMany(Product, { foreignKey: 'categoryId', as: 'products' })
  Product.belongsTo(Category, { foreignKey: 'categoryId', as: 'category' })

  Product.hasMany(ProductAuthor, {
    foreignKey: 'productId',
    as: 'productAuthors',
  })
  ProductAuthor.belongsTo(Product, { foreignKey: 'productId', as: 'product' })

  Author.hasMany(ProductAuthor, {
    foreignKey: 'authorId',
    as: 'productAuthors',
  })
  ProductAuthor.belongsTo(Author, { foreignKey: 'authorId', as: 'author' })

  Product.hasMany(ProductVariant, { foreignKey: 'productId', as: 'variants' })
  ProductVariant.belongsTo(Product, { foreignKey: 'productId', as: 'product' })

  return {
    sequelize,
    Category,
    Author,
    Product,
    ProductAuthor,
    ProductVariant,
  }
}

export type Database = ReturnType<typeof createDatabase>
