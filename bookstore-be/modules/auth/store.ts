// Truy cập bảng users và user_sessions (migration 001). Tách thành interface để
// service kiểm thử được bằng store trong bộ nhớ, không cần PostgreSQL.
import { QueryTypes } from 'sequelize'
import type { Database } from '../../config/database.js'
import { DATABASE_SCHEMA } from '../../config/database.js'
import type { RoleAssignment } from './rbac.js'

export type UserStatus = 'ACTIVE' | 'INACTIVE'

export interface UserRecord {
  id: string
  username: string
  display_name: string
  status: UserStatus
  password_hash: string | null
}

export interface SessionRecord {
  id: string
  user_id: string
  expires_at: Date
  last_seen_at: Date
}

export interface NewSession {
  id: string
  user_id: string
  expires_at: Date
  user_agent: string | null
  ip_address: string | null
}

export interface NewUser {
  username: string
  display_name: string
  password_hash: string
}

export interface UserStore {
  findUserByUsername(username: string): Promise<UserRecord | null>
  findUserById(id: string): Promise<UserRecord | null>
  listUserAssignments(userId: string): Promise<RoleAssignment[]>
  createUser(input: NewUser): Promise<UserRecord>
  setPassword(id: string, passwordHash: string): Promise<void>
  recordLogin(userId: string, at: Date): Promise<void>
  createSession(session: NewSession): Promise<void>
  findSession(id: string): Promise<SessionRecord | null>
  touchSession(id: string, at: Date): Promise<void>
  deleteSession(id: string): Promise<void>
  deleteUserSessions(userId: string): Promise<void>
  deleteExpiredSessions(userId: string, now: Date): Promise<void>
}

const S = DATABASE_SCHEMA
const USER_COLUMNS =
  'id::text AS id, username, display_name, status, password_hash'

export function createUserStore(db: Database): UserStore {
  const select = async <T extends object>(
    sql: string,
    replacements: Record<string, unknown>,
  ) => db.sequelize.query<T>(sql, { replacements, type: QueryTypes.SELECT })
  const exec = (sql: string, replacements: Record<string, unknown>) =>
    db.sequelize.query(sql, { replacements })

  return {
    async findUserByUsername(username) {
      const [row] = await select<UserRecord>(
        `SELECT ${USER_COLUMNS} FROM ${S}.users WHERE username = :username`,
        { username },
      )
      return row ?? null
    },
    async findUserById(id) {
      const [row] = await select<UserRecord>(
        `SELECT ${USER_COLUMNS} FROM ${S}.users WHERE id = :id`,
        { id },
      )
      return row ?? null
    },
    async listUserAssignments(userId) {
      try {
        return await select<RoleAssignment>(
          `SELECT
             ura.role_code AS role,
             ura.scope_type,
             ura.scope_id::text AS scope_id,
             CASE WHEN ura.scope_type = 'WAREHOUSE' THEN w.code ELSE NULL END AS scope_code,
             CASE WHEN ura.scope_type = 'WAREHOUSE' THEN w.name ELSE NULL END AS scope_name,
             ura.is_default
           FROM ${S}.user_role_assignments ura
           LEFT JOIN ${S}.warehouses w
             ON ura.scope_type = 'WAREHOUSE' AND w.id = ura.scope_id
           WHERE ura.user_id = :userId
           ORDER BY ura.is_default DESC, ura.id ASC`,
          { userId },
        )
      } catch {
        // Nếu DB chưa chạy migration 012, trả rỗng để vẫn đăng nhập được.
        return []
      }
    },
    async createUser({ username, display_name, password_hash }) {
      const [row] = await select<UserRecord>(
        `INSERT INTO ${S}.users (external_subject, display_name, username, password_hash)
         VALUES (:subject, :display_name, :username, :password_hash)
         RETURNING ${USER_COLUMNS}`,
        {
          subject: 'local:' + username,
          display_name,
          username,
          password_hash,
        },
      )
      if (!row) throw new Error('User insert returned no row.')
      return row
    },
    async setPassword(id, passwordHash) {
      await exec(
        `UPDATE ${S}.users SET password_hash = :passwordHash WHERE id = :id`,
        { id, passwordHash },
      )
    },
    async recordLogin(userId, at) {
      await exec(
        `UPDATE ${S}.users SET last_login_at = :at WHERE id = :userId`,
        { userId, at },
      )
    },
    async createSession(s) {
      await exec(
        `INSERT INTO ${S}.user_sessions (id, user_id, expires_at, user_agent, ip_address)
         VALUES (:id, :user_id, :expires_at, :user_agent, :ip_address)`,
        { ...s },
      )
    },
    async findSession(id) {
      const [row] = await select<SessionRecord>(
        `SELECT id, user_id::text AS user_id, expires_at, last_seen_at
         FROM ${S}.user_sessions WHERE id = :id`,
        { id },
      )
      return row ?? null
    },
    async touchSession(id, at) {
      await exec(
        `UPDATE ${S}.user_sessions SET last_seen_at = :at WHERE id = :id`,
        { id, at },
      )
    },
    async deleteSession(id) {
      await exec(`DELETE FROM ${S}.user_sessions WHERE id = :id`, { id })
    },
    async deleteUserSessions(userId) {
      await exec(`DELETE FROM ${S}.user_sessions WHERE user_id = :userId`, {
        userId,
      })
    },
    async deleteExpiredSessions(userId, now) {
      await exec(
        `DELETE FROM ${S}.user_sessions WHERE user_id = :userId AND expires_at <= :now`,
        { userId, now },
      )
    },
  }
}
