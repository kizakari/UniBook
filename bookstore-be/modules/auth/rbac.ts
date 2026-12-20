// Phân quyền đa phạm vi tổng quát (Unified Scoped RBAC).
// Hỗ trợ phạm vi GLOBAL, WAREHOUSE và sẵn sàng mở rộng cho BRANCH, STORE, REGISTER (Thu ngân...).
import { HttpError } from '../../config/lib/errors.js'
import type { AuthUser } from './service.js'

export type RoleCode =
  | 'SYSTEM_ADMIN'
  | 'INVENTORY_MANAGER'
  | 'WAREHOUSE_STAFF'
  | 'PRODUCT_MANAGER'
  | 'CASHIER'
  | 'BRANCH_MANAGER'
  | 'ORDER_STAFF'

export type ScopeType = 'GLOBAL' | 'WAREHOUSE' | 'BRANCH' | 'STORE' | 'REGISTER'

export interface RoleAssignment {
  role: RoleCode
  scope_type: ScopeType
  scope_id: string | null
  scope_code: string | null
  scope_name: string | null
  is_default: boolean
}

export const WAREHOUSE_VIEW_ROLES: RoleCode[] = [
  'SYSTEM_ADMIN',
  'INVENTORY_MANAGER',
  'WAREHOUSE_STAFF',
]

export const WAREHOUSE_OPERATE_ROLES: RoleCode[] = [
  'SYSTEM_ADMIN',
  'INVENTORY_MANAGER',
  'WAREHOUSE_STAFF',
]

export const WAREHOUSE_APPROVE_ROLES: RoleCode[] = [
  'SYSTEM_ADMIN',
  'INVENTORY_MANAGER',
]

/**
 * Tài khoản có vai trò SYSTEM_ADMIN mức GLOBAL (hoặc user test chưa gán assignment trong bộ nhớ)
 * có toàn quyền truy cập mọi phạm vi.
 */
export function hasGlobalBypass(user: AuthUser): boolean {
  const assignments = user.assignments ?? []
  if (assignments.length === 0) return true
  return assignments.some(
    (a) => a.role === 'SYSTEM_ADMIN' && a.scope_type === 'GLOBAL',
  )
}

/**
 * Trả về 'ALL' nếu user có quyền toàn cục, hoặc danh sách scope_id hợp lệ cho scopeType tương ứng.
 */
export function allowedScopeIds(
  user: AuthUser,
  scopeType: ScopeType,
  allowedRoles?: RoleCode[],
): 'ALL' | string[] {
  if (hasGlobalBypass(user)) return 'ALL'
  const assignments = user.assignments ?? []
  const matchesRole = (r: RoleCode) => !allowedRoles || allowedRoles.includes(r)

  if (assignments.some((a) => a.scope_type === 'GLOBAL' && matchesRole(a.role)))
    return 'ALL'

  const ids = new Set<string>()
  for (const a of assignments) {
    if (a.scope_type === scopeType && a.scope_id && matchesRole(a.role)) {
      ids.add(a.scope_id)
    }
  }
  return [...ids]
}

/** Kiểm tra user có quyền trên đúng (scopeType, scopeId) với danh sách vai trò cho phép hay không. */
export function assertScopeAccess(
  user: AuthUser,
  scopeType: ScopeType,
  scopeId: string,
  allowedRoles?: RoleCode[],
  message = 'Bạn không có quyền thao tác trên kho hoặc phạm vi dữ liệu này.',
): void {
  const allowed = allowedScopeIds(user, scopeType, allowedRoles)
  if (allowed === 'ALL') return
  if (!allowed.includes(String(scopeId))) {
    throw new HttpError(403, message, 'FORBIDDEN')
  }
}

/** Kiểm tra user có ít nhất 1 phạm vi hợp lệ trong các scopeId ứng viên (ví dụ 2 đầu kho chuyển kho). */
export function assertAnyScopeAccess(
  user: AuthUser,
  scopeType: ScopeType,
  scopeIds: (string | null | undefined)[],
  allowedRoles?: RoleCode[],
  message = 'Bạn không có quyền truy cập chứng từ ngoài phạm vi kho được phân công.',
): void {
  const allowed = allowedScopeIds(user, scopeType, allowedRoles)
  if (allowed === 'ALL') return
  const ok = scopeIds.some((id) => id && allowed.includes(String(id)))
  if (!ok) {
    throw new HttpError(403, message, 'FORBIDDEN')
  }
}
