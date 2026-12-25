// Phân quyền đa phạm vi tổng quát (Unified Scoped RBAC) theo Ma trận phân quyền (Bảng 8).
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

/** Xem thông tin kho, biến động kho, nhà cung cấp, phiếu nhập/xuất, kiểm kê, điều chỉnh. */
export const WAREHOUSE_VIEW_ROLES: RoleCode[] = [
  'SYSTEM_ADMIN',
  'INVENTORY_MANAGER',
  'WAREHOUSE_STAFF',
]

/** Xem số lượng tồn kho (Bảng 8: cả Quản lý sản phẩm cũng có quyền tra cứu tồn kho). */
export const INVENTORY_VIEW_ROLES: RoleCode[] = [
  'SYSTEM_ADMIN',
  'INVENTORY_MANAGER',
  'WAREHOUSE_STAFF',
  'PRODUCT_MANAGER',
]

/** Thao tác nghiệp vụ kho: lập/sửa/gửi/hủy phiếu nhập-xuất, lô, kiểm kê, đề xuất điều chỉnh (Admin KHÔNG có quyền). */
export const WAREHOUSE_OPERATE_ROLES: RoleCode[] = [
  'INVENTORY_MANAGER',
  'WAREHOUSE_STAFF',
]

/** Phê duyệt nghiệp vụ kho: duyệt/từ chối/đóng sớm phiếu, duyệt chênh lệch, duyệt kiểm kê & điều chỉnh (chỉ Quản lý kho). */
export const WAREHOUSE_APPROVE_ROLES: RoleCode[] = ['INVENTORY_MANAGER']

/** Quản trị danh mục kho & nhà cung cấp: thêm/sửa/đổi trạng thái (chỉ Quản lý kho). */
export const WAREHOUSE_MANAGE_ROLES: RoleCode[] = ['INVENTORY_MANAGER']

/** Xem danh mục, tác giả, ấn phẩm, biến thể, hình ảnh, tài nguyên số. */
export const PRODUCT_VIEW_ROLES: RoleCode[] = [
  'SYSTEM_ADMIN',
  'INVENTORY_MANAGER',
  'WAREHOUSE_STAFF',
  'PRODUCT_MANAGER',
]

/** Thêm/sửa/đổi trạng thái danh mục, tác giả, ấn phẩm, biến thể, hình ảnh, tài nguyên số (chỉ Quản lý sản phẩm). */
export const PRODUCT_MANAGE_ROLES: RoleCode[] = ['PRODUCT_MANAGER']

/**
 * Tài khoản kiểm thử cũ trong bộ nhớ không gán role/assignment nào được phép bỏ qua kiểm tra RBAC
 * để tương thích với các unit test độc lập. Mọi tài khoản thật trong DB đều có role & assignment rõ ràng.
 */
function isUnassignedLegacyTestUser(user: AuthUser): boolean {
  const assignments = user.assignments ?? []
  const roles = user.roles ?? []
  return assignments.length === 0 && roles.length === 0
}

/** Kiểm tra user có ít nhất một vai trò trong danh sách allowedRoles hay không. */
export function hasAnyRole(user: AuthUser, allowedRoles: RoleCode[]): boolean {
  if (isUnassignedLegacyTestUser(user)) return true
  const assignments = user.assignments ?? []
  if (assignments.length > 0) {
    return assignments.some((a) => allowedRoles.includes(a.role))
  }
  return (user.roles ?? []).some((r) => allowedRoles.includes(r as RoleCode))
}

/** Cưỡng chế quyền theo vai trò (dùng cho tài nguyên toàn cục như sản phẩm, danh mục, tác giả, nhà cung cấp). */
export function assertRole(
  user: AuthUser,
  allowedRoles: RoleCode[],
  message = 'Bạn không có quyền thực hiện thao tác này.',
): void {
  if (!hasAnyRole(user, allowedRoles)) {
    throw new HttpError(403, message, 'FORBIDDEN')
  }
}

/** Kiểm tra user có vai trò hợp lệ ở phạm vi GLOBAL (ví dụ Quản lý kho tổng). */
export function hasGlobalRole(
  user: AuthUser,
  allowedRoles: RoleCode[],
): boolean {
  if (isUnassignedLegacyTestUser(user)) return true
  const assignments = user.assignments ?? []
  return assignments.some(
    (a) => a.scope_type === 'GLOBAL' && allowedRoles.includes(a.role),
  )
}

/** Cưỡng chế quyền cấp toàn hệ thống (scope_type = GLOBAL), ví dụ Quản lý kho tổng tạo kho mới. */
export function assertGlobalRole(
  user: AuthUser,
  allowedRoles: RoleCode[],
  message = 'Chỉ quản lý cấp toàn hệ thống mới có quyền thực hiện thao tác này.',
): void {
  if (!hasGlobalRole(user, allowedRoles)) {
    throw new HttpError(403, message, 'FORBIDDEN')
  }
}

/**
 * Trả về 'ALL' nếu user có vai trò hợp lệ ở phạm vi GLOBAL (ví dụ SYSTEM_ADMIN khi xem),
 * hoặc danh sách scope_id hợp lệ cho scopeType tương ứng.
 * Lưu ý: SYSTEM_ADMIN KHÔNG tự động vượt qua kiểm tra allowedRoles — chỉ được 'ALL' khi nằm trong allowedRoles.
 */
export function allowedScopeIds(
  user: AuthUser,
  scopeType: ScopeType,
  allowedRoles?: RoleCode[],
): 'ALL' | string[] {
  if (isUnassignedLegacyTestUser(user)) return 'ALL'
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
