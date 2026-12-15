import { readEnv } from '../config/env.js'
import { createDatabase, DATABASE_SCHEMA } from '../config/database.js'
import { resetDatabase, runMigrations } from '../config/migrations.js'

const shouldReset = process.argv.includes('--reset')
const config = readEnv()
const db = createDatabase(config.DATABASE_URL, config.DATABASE_SSL)

try {
  try {
    await db.sequelize.authenticate()
  } catch (error) {
    console.error(
      'Cannot connect to PostgreSQL. Make sure Docker is running (pnpm infra:up) and DATABASE_URL in .env is correct.',
    )
    throw error
  }

  if (shouldReset) {
    await resetDatabase(db)
    console.info(`Reset schema "${DATABASE_SCHEMA}" and migration history.`)
  }

  const summary = await runMigrations(db)

  if (summary.applied.length > 0) {
    console.info(
      `Applied ${summary.applied.length} migration(s): ${summary.applied.join(', ')}`,
    )
  } else if (summary.baselined) {
    console.info(
      `Recorded existing "${DATABASE_SCHEMA}" schema as baseline. Database is up to date.`,
    )
  } else {
    console.info(`Database (${DATABASE_SCHEMA}) is up to date.`)
  }
} finally {
  await db.sequelize.close()
}
