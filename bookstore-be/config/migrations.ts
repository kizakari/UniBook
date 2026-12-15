import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Database } from './database.js'
import { DATABASE_SCHEMA } from './database.js'

const MIGRATION_LOCK_KEY = 742910384
export const BASELINE_VERSION = '000_database.sql'

const defaultBaselineFile = fileURLToPath(
  new URL('../database.sql', import.meta.url),
)
const defaultMigrationsDir = fileURLToPath(
  new URL('../migrations', import.meta.url),
)

export interface MigrationFile {
  version: string
  filePath: string
}

export interface MigrationSummary {
  applied: string[]
  baselined: boolean
  skipped: string[]
}

export function sha256(content: string): string {
  return createHash('sha256').update(content, 'utf8').digest('hex')
}

export async function listMigrationFiles(
  migrationsDir = defaultMigrationsDir,
): Promise<MigrationFile[]> {
  let entries: string[]
  try {
    entries = await readdir(migrationsDir)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }

  return entries
    .filter((name) => name.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b))
    .map((version) => ({
      version,
      filePath: join(migrationsDir, version),
    }))
}

async function ensureMigrationsTable(db: Database) {
  await db.sequelize.query(`
    CREATE TABLE IF NOT EXISTS public.schema_migrations (
      version VARCHAR(255) PRIMARY KEY,
      checksum CHAR(64) NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)
}

async function schemaExists(db: Database, schema: string): Promise<boolean> {
  const [rows] = await db.sequelize.query(
    `SELECT EXISTS (
      SELECT 1
      FROM information_schema.schemata
      WHERE schema_name = :schema
    ) AS exists`,
    { replacements: { schema } },
  )
  return Boolean((rows as Array<{ exists: boolean }>)[0]?.exists)
}

async function tableExists(
  db: Database,
  schema: string,
  table: string,
): Promise<boolean> {
  const [rows] = await db.sequelize.query(
    `SELECT EXISTS (
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = :schema AND table_name = :table
    ) AS exists`,
    { replacements: { schema, table } },
  )
  return Boolean((rows as Array<{ exists: boolean }>)[0]?.exists)
}

export async function resetDatabase(db: Database): Promise<void> {
  await db.sequelize.query(
    `DROP SCHEMA IF EXISTS ${DATABASE_SCHEMA} CASCADE; DROP TABLE IF EXISTS public.schema_migrations;`,
  )
}

export async function runMigrations(
  db: Database,
  options?: {
    baselineFile?: string
    migrationsDir?: string
  },
): Promise<MigrationSummary> {
  const baselineFile = options?.baselineFile ?? defaultBaselineFile
  const migrationsDir = options?.migrationsDir ?? defaultMigrationsDir

  await db.sequelize.query('SELECT pg_advisory_lock(:lockKey)', {
    replacements: { lockKey: MIGRATION_LOCK_KEY },
  })

  try {
    await ensureMigrationsTable(db)

    const [appliedRows] = await db.sequelize.query(
      'SELECT version, checksum FROM public.schema_migrations ORDER BY version ASC',
    )
    const appliedMap = new Map(
      (appliedRows as Array<{ version: string; checksum: string }>).map(
        (row) => [row.version, row.checksum],
      ),
    )

    const applied: string[] = []
    const skipped: string[] = []
    let baselined = false

    const baselineSql = await readFile(baselineFile, 'utf8')
    const baselineChecksum = sha256(baselineSql)

    if (!appliedMap.has(BASELINE_VERSION)) {
      const hasSchema = await schemaExists(db, DATABASE_SCHEMA)
      if (!hasSchema) {
        // database.sql manages its own BEGIN/COMMIT transaction and search_path.
        await db.sequelize.query(baselineSql)
        applied.push(BASELINE_VERSION)
      } else {
        const hasProducts = await tableExists(db, DATABASE_SCHEMA, 'products')
        if (!hasProducts) {
          throw new Error(
            `Schema "${DATABASE_SCHEMA}" already exists without expected tables. Run "pnpm db:reset" to rebuild local database.`,
          )
        }
        baselined = true
      }

      await db.sequelize.query(
        `INSERT INTO public.schema_migrations (version, checksum)
         VALUES (:version, :checksum)`,
        {
          replacements: {
            version: BASELINE_VERSION,
            checksum: baselineChecksum,
          },
        },
      )
      appliedMap.set(BASELINE_VERSION, baselineChecksum)
    } else {
      skipped.push(BASELINE_VERSION)
    }

    const migrationFiles = await listMigrationFiles(migrationsDir)

    for (const file of migrationFiles) {
      const sql = await readFile(file.filePath, 'utf8')
      const checksum = sha256(sql)
      const existingChecksum = appliedMap.get(file.version)

      if (existingChecksum) {
        if (existingChecksum !== checksum) {
          throw new Error(
            `Migration "${file.version}" was modified after being applied. Create a new migration file instead, or run "pnpm db:reset" for a clean local rebuild.`,
          )
        }
        skipped.push(file.version)
        continue
      }

      await db.sequelize.transaction(async (transaction) => {
        await db.sequelize.query(
          `SET LOCAL search_path TO ${DATABASE_SCHEMA}, pg_catalog`,
          { transaction },
        )
        await db.sequelize.query(sql, { transaction })
        await db.sequelize.query(
          `INSERT INTO public.schema_migrations (version, checksum)
           VALUES (:version, :checksum)`,
          {
            replacements: { version: file.version, checksum },
            transaction,
          },
        )
      })
      applied.push(file.version)
    }

    return { applied, baselined, skipped }
  } finally {
    await db.sequelize
      .query('SELECT pg_advisory_unlock(:lockKey)', {
        replacements: { lockKey: MIGRATION_LOCK_KEY },
      })
      .catch(() => {})
  }
}
