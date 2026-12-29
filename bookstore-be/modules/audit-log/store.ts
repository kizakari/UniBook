// Truy vấn nhật ký kiểm toán (audit_logs) chỉ đọc dành cho Quản trị viên hệ thống.
import { QueryTypes } from 'sequelize'
import { DATABASE_SCHEMA, type Database } from '../../config/database.js'

export interface AuditLogItem {
  id: string
  actor_id: string
  actor_username: string | null
  actor_name: string
  entity_type: string
  entity_id: string
  action: string
  old_values: Record<string, unknown> | null
  new_values: Record<string, unknown> | null
  created_at: string
}

export interface AuditLogListQuery {
  keyword?: string
  entity_type?: string
  action?: string
  from?: string
  to?: string
  page: number
  limit: number
}

export interface AuditLogStore {
  list(query: AuditLogListQuery): Promise<{ rows: AuditLogItem[]; total: number }>
}

const S = DATABASE_SCHEMA
const ISO = (col: string) =>
  `to_char(${col} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`

export function createAuditLogStore(db: Database): AuditLogStore {
  return {
    async list(q) {
      const where: string[] = ['TRUE']
      const replacements: Record<string, unknown> = {
        limit: q.limit,
        offset: (q.page - 1) * q.limit,
      }

      if (q.keyword?.trim()) {
        const escaped = q.keyword.trim().replace(/[\\%_]/g, (c) => `\\${c}`)
        replacements.kw = `%${escaped}%`
        where.push(`(
          a.entity_id ILIKE :kw ESCAPE '\\'
          OR a.entity_type ILIKE :kw ESCAPE '\\'
          OR a.action ILIKE :kw ESCAPE '\\'
          OR COALESCE(u.display_name, '') ILIKE :kw ESCAPE '\\'
          OR COALESCE(u.username, '') ILIKE :kw ESCAPE '\\'
          OR COALESCE(a.new_values::text, '') ILIKE :kw ESCAPE '\\'
        )`)
      }
      if (q.entity_type) {
        replacements.entity_type = q.entity_type
        where.push('a.entity_type = :entity_type')
      }
      if (q.action) {
        replacements.action = q.action
        where.push('a.action = :action')
      }
      if (q.from) {
        replacements.from = q.from
        where.push("a.created_at >= (:from::date AT TIME ZONE 'Asia/Ho_Chi_Minh')")
      }
      if (q.to) {
        replacements.to = q.to
        where.push(
          "a.created_at < ((:to::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Ho_Chi_Minh')",
        )
      }

      const whereSql = where.join(' AND ')

      const [countRow] = await db.sequelize.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total
         FROM ${S}.audit_logs a
         LEFT JOIN ${S}.users u ON u.id = a.actor_id
         WHERE ${whereSql}`,
        { replacements, type: QueryTypes.SELECT },
      )

      const rows = await db.sequelize.query<AuditLogItem>(
        `SELECT
           a.id::text AS id,
           a.actor_id::text AS actor_id,
           u.username AS actor_username,
           COALESCE(u.display_name, u.username, 'Hệ thống') AS actor_name,
           a.entity_type,
           a.entity_id,
           a.action,
           a.old_values,
           a.new_values,
           ${ISO('a.created_at')} AS created_at
         FROM ${S}.audit_logs a
         LEFT JOIN ${S}.users u ON u.id = a.actor_id
         WHERE ${whereSql}
         ORDER BY a.created_at DESC, a.id DESC
         LIMIT :limit OFFSET :offset`,
        { replacements, type: QueryTypes.SELECT },
      )

      return { rows, total: Number(countRow?.total ?? 0) }
    },
  }
}
