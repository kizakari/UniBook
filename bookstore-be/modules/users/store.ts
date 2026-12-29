// Quản trị tài khoản nội bộ & Luân chuyển kho cho Quản trị viên hệ thống (SYSTEM_ADMIN).
import { QueryTypes, type Transaction } from 'sequelize'
import { DATABASE_SCHEMA, type Database } from '../../config/database.js'
import { HttpError } from '../../config/lib/errors.js'
import { hashPassword } from '../auth/service.js'
import type { RoleCode, ScopeType } from '../auth/rbac.js'

export type ManagedRoleCode =
  | 'SYSTEM_ADMIN'
  | 'PRODUCT_MANAGER'
  | 'INVENTORY_MANAGER'
  | 'WAREHOUSE_STAFF'

export interface ManagedUser {
  id: string
  username: string
  display_name: string
  status: 'ACTIVE' | 'INACTIVE'
  role: ManagedRoleCode | null
  scope_type: ScopeType | null
  warehouse_id: string | null
  warehouse_code: string | null
  warehouse_name: string | null
  last_login_at: string | null
  created_at: string
  updated_at: string
}

export interface UserListQuery {
  keyword?: string
  role?: ManagedRoleCode
  warehouse_id?: string
  status?: 'ACTIVE' | 'INACTIVE'
  page: number
  limit: number
}

export interface CreateManagedUserInput {
  username: string
  display_name: string
  password: string
  role: ManagedRoleCode
  scope_type: 'GLOBAL' | 'WAREHOUSE'
  warehouse_id: string | null
}

export interface UpdateManagedUserInput {
  display_name: string
  role: ManagedRoleCode
  scope_type: 'GLOBAL' | 'WAREHOUSE'
  warehouse_id: string | null
}

export interface TransferWarehouseInput {
  warehouse_id: string
  reason: string
}

export interface UserAdminStore {
  list(query: UserListQuery): Promise<{ rows: ManagedUser[]; total: number }>
  create(input: CreateManagedUserInput, actorId: string): Promise<ManagedUser>
  update(
    userId: string,
    input: UpdateManagedUserInput,
    actorId: string,
  ): Promise<ManagedUser>
  transferWarehouse(
    userId: string,
    input: TransferWarehouseInput,
    actorId: string,
  ): Promise<ManagedUser>
  setStatus(
    userId: string,
    status: 'ACTIVE' | 'INACTIVE',
    actorId: string,
  ): Promise<ManagedUser>
  resetPassword(
    userId: string,
    password: string,
    actorId: string,
  ): Promise<void>
}

const S = DATABASE_SCHEMA
const ISO = (col: string) =>
  `to_char(${col} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`
const ISO_OPT = (col: string) =>
  `CASE WHEN ${col} IS NULL THEN NULL ELSE ${ISO(col)} END`

function validateRoleScope(
  role: ManagedRoleCode,
  scopeType: 'GLOBAL' | 'WAREHOUSE',
  warehouseId: string | null,
) {
  if (role === 'SYSTEM_ADMIN' || role === 'PRODUCT_MANAGER') {
    if (scopeType !== 'GLOBAL' || warehouseId !== null) {
      throw new HttpError(
        422,
        'Vai trò Quản trị viên và Quản lý sản phẩm bắt buộc thuộc phạm vi toàn hệ thống (GLOBAL).',
        'VALIDATION_ERROR',
      )
    }
  } else if (role === 'WAREHOUSE_STAFF') {
    if (scopeType !== 'WAREHOUSE' || !warehouseId) {
      throw new HttpError(
        422,
        'Nhân viên kho bắt buộc phải gắn với đúng 1 kho lưu trữ.',
        'VALIDATION_ERROR',
      )
    }
  } else if (role === 'INVENTORY_MANAGER') {
    if (scopeType === 'WAREHOUSE' && !warehouseId) {
      throw new HttpError(
        422,
        'Vui lòng chọn kho phụ trách cho Quản lý kho cơ sở.',
        'VALIDATION_ERROR',
      )
    }
    if (scopeType === 'GLOBAL' && warehouseId !== null) {
      throw new HttpError(
        422,
        'Quản lý kho tổng (GLOBAL) không gắn với một kho đơn lẻ.',
        'VALIDATION_ERROR',
      )
    }
  }
}

export function createUserAdminStore(db: Database): UserAdminStore {
  const { sequelize } = db

  async function select<T extends object>(
    sql: string,
    replacements: Record<string, unknown>,
    transaction?: Transaction,
  ): Promise<T[]> {
    return sequelize.query<T>(sql, {
      replacements,
      type: QueryTypes.SELECT,
      transaction,
    })
  }

  async function exec(
    sql: string,
    replacements: Record<string, unknown>,
    transaction: Transaction,
  ) {
    await sequelize.query(sql, { replacements, transaction })
  }

  async function audit(
    t: Transaction,
    actorId: string,
    userId: string,
    action: string,
    oldVal: unknown,
    newVal: unknown,
  ) {
    await exec(
      `INSERT INTO ${S}.audit_logs (actor_id, entity_type, entity_id, action, old_values, new_values)
       VALUES (:actorId, 'USER', :userId, :action, CAST(:oldVal AS jsonb), CAST(:newVal AS jsonb))`,
      {
        actorId,
        userId,
        action,
        oldVal: oldVal ? JSON.stringify(oldVal) : null,
        newVal: newVal ? JSON.stringify(newVal) : null,
      },
      t,
    )
  }

  async function loadUser(
    userId: string,
    t?: Transaction,
  ): Promise<ManagedUser | null> {
    const [row] = await select<ManagedUser>(
      `SELECT
         u.id::text AS id,
         u.username,
         u.display_name,
         u.status,
         a.role_code AS role,
         a.scope_type,
         CASE WHEN a.scope_type = 'WAREHOUSE' THEN a.scope_id::text ELSE NULL END AS warehouse_id,
         w.code AS warehouse_code,
         w.name AS warehouse_name,
         ${ISO_OPT('u.last_login_at')} AS last_login_at,
         ${ISO('u.created_at')} AS created_at,
         ${ISO('u.updated_at')} AS updated_at
       FROM ${S}.users u
       LEFT JOIN LATERAL (
         SELECT role_code, scope_type, scope_id
         FROM ${S}.user_role_assignments
         WHERE user_id = u.id
         ORDER BY is_default DESC, id ASC
         LIMIT 1
       ) a ON TRUE
       LEFT JOIN ${S}.warehouses w
         ON a.scope_type = 'WAREHOUSE' AND w.id = a.scope_id
       WHERE u.id = :userId`,
      { userId },
      t,
    )
    return row ?? null
  }

  async function assertActiveWarehouse(t: Transaction, warehouseId: string) {
    const [wh] = await select<{
      id: string
      code: string
      name: string
      status: string
    }>(
      `SELECT id::text AS id, code, name, status
       FROM ${S}.warehouses
       WHERE id = :warehouseId`,
      { warehouseId },
      t,
    )
    if (!wh) {
      throw new HttpError(422, 'Kho lưu trữ không tồn tại.', 'VALIDATION_ERROR')
    }
    if (wh.status !== 'ACTIVE') {
      throw new HttpError(
        422,
        'Chỉ có thể phân công nhân sự vào kho đang hoạt động.',
        'VALIDATION_ERROR',
      )
    }
    return wh
  }

  async function assertNotLastActiveAdmin(t: Transaction, userId: string) {
    const [row] = await select<{ count: number }>(
      `SELECT COUNT(DISTINCT u.id)::int AS count
       FROM ${S}.users u
       JOIN ${S}.user_role_assignments a ON a.user_id = u.id
       WHERE u.status = 'ACTIVE'
         AND a.role_code = 'SYSTEM_ADMIN'
         AND u.id <> :userId`,
      { userId },
      t,
    )
    if ((row?.count ?? 0) === 0) {
      throw new HttpError(
        409,
        'Không thể khóa hoặc hạ quyền Quản trị viên hệ thống đang hoạt động cuối cùng.',
        'INVALID_STATE',
      )
    }
  }

  async function revokeSessions(t: Transaction, userId: string) {
    await exec(
      `DELETE FROM ${S}.user_sessions WHERE user_id = :userId`,
      { userId },
      t,
    )
  }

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
        where.push(
          `(u.username ILIKE :kw ESCAPE '\\' OR u.display_name ILIKE :kw ESCAPE '\\')`,
        )
      }
      if (q.status) {
        replacements.status = q.status
        where.push('u.status = :status')
      }
      if (q.role) {
        replacements.role = q.role
        where.push('a.role_code = :role')
      }
      if (q.warehouse_id) {
        replacements.warehouseId = q.warehouse_id
        where.push(
          `a.scope_type = 'WAREHOUSE' AND a.scope_id::text = :warehouseId`,
        )
      }

      const fromSql = `
        FROM ${S}.users u
        LEFT JOIN LATERAL (
          SELECT role_code, scope_type, scope_id
          FROM ${S}.user_role_assignments
          WHERE user_id = u.id
          ORDER BY is_default DESC, id ASC
          LIMIT 1
        ) a ON TRUE
        LEFT JOIN ${S}.warehouses w
          ON a.scope_type = 'WAREHOUSE' AND w.id = a.scope_id
        WHERE ${where.join(' AND ')}
      `

      const [countRow] = await select<{ total: string }>(
        `SELECT COUNT(*)::text AS total ${fromSql}`,
        replacements,
      )
      const rows = await select<ManagedUser>(
        `SELECT
           u.id::text AS id,
           u.username,
           u.display_name,
           u.status,
           a.role_code AS role,
           a.scope_type,
           CASE WHEN a.scope_type = 'WAREHOUSE' THEN a.scope_id::text ELSE NULL END AS warehouse_id,
           w.code AS warehouse_code,
           w.name AS warehouse_name,
           ${ISO_OPT('u.last_login_at')} AS last_login_at,
           ${ISO('u.created_at')} AS created_at,
           ${ISO('u.updated_at')} AS updated_at
         ${fromSql}
         ORDER BY u.created_at DESC, u.id DESC
         LIMIT :limit OFFSET :offset`,
        replacements,
      )

      return { rows, total: Number(countRow?.total ?? 0) }
    },

    async create(input, actorId) {
      validateRoleScope(input.role, input.scope_type, input.warehouse_id)
      const passwordHash = await hashPassword(input.password)
      const username = input.username.trim().toLowerCase()

      return sequelize.transaction(async (t) => {
        const [dup] = await select<{ id: string }>(
          `SELECT id::text AS id FROM ${S}.users WHERE username = :username`,
          { username },
          t,
        )
        if (dup) {
          throw new HttpError(
            409,
            `Tên đăng nhập "${username}" đã tồn tại.`,
            'DUPLICATE',
          )
        }

        let whInfo: { code: string; name: string } | null = null
        if (input.scope_type === 'WAREHOUSE' && input.warehouse_id) {
          whInfo = await assertActiveWarehouse(t, input.warehouse_id)
        }

        const [created] = await select<{ id: string }>(
          `INSERT INTO ${S}.users (external_subject, display_name, username, password_hash, status)
           VALUES (:subject, :displayName, :username, :passwordHash, 'ACTIVE')
           RETURNING id::text AS id`,
          {
            subject: `local:${username}`,
            displayName: input.display_name.trim(),
            username,
            passwordHash,
          },
          t,
        )
        const userId = created!.id

        await exec(
          `INSERT INTO ${S}.user_role_assignments (user_id, role_code, scope_type, scope_id, is_default)
           VALUES (:userId, :role, :scopeType, :scopeId, TRUE)`,
          {
            userId,
            role: input.role,
            scopeType: input.scope_type,
            scopeId: input.scope_type === 'WAREHOUSE' ? input.warehouse_id : null,
          },
          t,
        )

        await audit(t, actorId, userId, 'CREATE_USER', null, {
          username,
          display_name: input.display_name.trim(),
          role: input.role,
          scope_type: input.scope_type,
          warehouse: whInfo?.code ?? null,
        })

        return (await loadUser(userId, t))!
      })
    },

    async update(userId, input, actorId) {
      validateRoleScope(input.role, input.scope_type, input.warehouse_id)

      return sequelize.transaction(async (t) => {
        const current = await loadUser(userId, t)
        if (!current) {
          throw new HttpError(404, 'Không tìm thấy tài khoản.', 'NOT_FOUND')
        }

        const demotingAdmin =
          current.role === 'SYSTEM_ADMIN' && input.role !== 'SYSTEM_ADMIN'
        if (demotingAdmin) {
          if (userId === actorId) {
            throw new HttpError(
              409,
              'Bạn không thể tự thay đổi vai trò Quản trị viên của chính mình.',
              'INVALID_STATE',
            )
          }
          await assertNotLastActiveAdmin(t, userId)
        }

        let whInfo: { code: string; name: string } | null = null
        if (input.scope_type === 'WAREHOUSE' && input.warehouse_id) {
          whInfo = await assertActiveWarehouse(t, input.warehouse_id)
        }

        await exec(
          `UPDATE ${S}.users
           SET display_name = :displayName, updated_at = NOW()
           WHERE id = :userId`,
          { userId, displayName: input.display_name.trim() },
          t,
        )

        const roleOrScopeChanged =
          current.role !== input.role ||
          current.scope_type !== input.scope_type ||
          (current.warehouse_id ?? null) !==
            (input.scope_type === 'WAREHOUSE' ? input.warehouse_id : null)

        if (roleOrScopeChanged) {
          await exec(
            `DELETE FROM ${S}.user_role_assignments WHERE user_id = :userId`,
            { userId },
            t,
          )
          await exec(
            `INSERT INTO ${S}.user_role_assignments (user_id, role_code, scope_type, scope_id, is_default)
             VALUES (:userId, :role, :scopeType, :scopeId, TRUE)`,
            {
              userId,
              role: input.role as RoleCode,
              scopeType: input.scope_type,
              scopeId:
                input.scope_type === 'WAREHOUSE' ? input.warehouse_id : null,
            },
            t,
          )
          await revokeSessions(t, userId)
        }

        await audit(
          t,
          actorId,
          userId,
          'UPDATE_USER',
          {
            display_name: current.display_name,
            role: current.role,
            scope_type: current.scope_type,
            warehouse: current.warehouse_code,
          },
          {
            display_name: input.display_name.trim(),
            role: input.role,
            scope_type: input.scope_type,
            warehouse: whInfo?.code ?? null,
          },
        )

        return (await loadUser(userId, t))!
      })
    },

    async transferWarehouse(userId, input, actorId) {
      return sequelize.transaction(async (t) => {
        const current = await loadUser(userId, t)
        if (!current) {
          throw new HttpError(404, 'Không tìm thấy tài khoản.', 'NOT_FOUND')
        }
        if (
          current.scope_type !== 'WAREHOUSE' ||
          !current.warehouse_id ||
          (current.role !== 'INVENTORY_MANAGER' &&
            current.role !== 'WAREHOUSE_STAFF')
        ) {
          throw new HttpError(
            409,
            'Chỉ có thể luân chuyển kho cho Nhân viên kho hoặc Quản lý kho cơ sở.',
            'INVALID_STATE',
          )
        }
        if (current.warehouse_id === input.warehouse_id) {
          throw new HttpError(
            422,
            'Kho đích phải khác kho hiện tại của nhân sự.',
            'VALIDATION_ERROR',
          )
        }

        const targetWh = await assertActiveWarehouse(t, input.warehouse_id)

        await exec(
          `UPDATE ${S}.user_role_assignments
           SET scope_id = :warehouseId
           WHERE user_id = :userId AND scope_type = 'WAREHOUSE'`,
          { userId, warehouseId: input.warehouse_id },
          t,
        )
        await revokeSessions(t, userId)

        await audit(
          t,
          actorId,
          userId,
          'TRANSFER_WH',
          {
            warehouse_id: current.warehouse_id,
            warehouse_code: current.warehouse_code,
          },
          {
            warehouse_id: targetWh.id,
            warehouse_code: targetWh.code,
            reason: input.reason.trim(),
          },
        )

        return (await loadUser(userId, t))!
      })
    },

    async setStatus(userId, status, actorId) {
      return sequelize.transaction(async (t) => {
        const current = await loadUser(userId, t)
        if (!current) {
          throw new HttpError(404, 'Không tìm thấy tài khoản.', 'NOT_FOUND')
        }
        if (current.status === status) return current

        if (status === 'INACTIVE') {
          if (userId === actorId) {
            throw new HttpError(
              409,
              'Bạn không thể tự khóa tài khoản của chính mình.',
              'INVALID_STATE',
            )
          }
          if (current.role === 'SYSTEM_ADMIN') {
            await assertNotLastActiveAdmin(t, userId)
          }
        }

        await exec(
          `UPDATE ${S}.users
           SET status = :status, updated_at = NOW()
           WHERE id = :userId`,
          { userId, status },
          t,
        )
        if (status === 'INACTIVE') {
          await revokeSessions(t, userId)
        }

        await audit(
          t,
          actorId,
          userId,
          'CHANGE_STATUS',
          { status: current.status },
          { status },
        )

        return (await loadUser(userId, t))!
      })
    },

    async resetPassword(userId, password, actorId) {
      const passwordHash = await hashPassword(password)
      await sequelize.transaction(async (t) => {
        const current = await loadUser(userId, t)
        if (!current) {
          throw new HttpError(404, 'Không tìm thấy tài khoản.', 'NOT_FOUND')
        }
        await exec(
          `UPDATE ${S}.users
           SET password_hash = :passwordHash, updated_at = NOW()
           WHERE id = :userId`,
          { userId, passwordHash },
          t,
        )
        await revokeSessions(t, userId)
        await audit(t, actorId, userId, 'RESET_PASSWORD', null, {
          username: current.username,
          sessions_revoked: true,
        })
      })
    },
  }
}
