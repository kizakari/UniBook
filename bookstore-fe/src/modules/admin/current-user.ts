// Người dùng hiện tại lấy từ phiên đăng nhập (GET /api/v1/auth/me).
// Route /admin đã nạp sẵn dữ liệu này trong beforeLoad, nên useSuspenseQuery không phải chờ.
import { useSuspenseQuery } from '@tanstack/react-query'
import { meQuery, type SessionUser } from '../auth/api'

export type Role =
  'SYSTEM_ADMIN' | 'INVENTORY_MANAGER' | 'WAREHOUSE_STAFF' | 'PRODUCT_MANAGER'

export const ROLE_LABELS: Record<Role, string> = {
  SYSTEM_ADMIN: 'Quản trị hệ thống',
  INVENTORY_MANAGER: 'Quản lý kho',
  WAREHOUSE_STAFF: 'Nhân viên kho',
  PRODUCT_MANAGER: 'Quản lý sản phẩm',
}

export type CurrentUser = SessionUser

export function useCurrentUser(): CurrentUser {
  return useSuspenseQuery(meQuery).data
}

/**
 * Backend chưa chia vai trò: mọi tài khoản đã đăng nhập được dùng mọi chức năng.
 * Khi có bảng user_roles và /auth/me trả roles, đổi thành true để áp ma trận bên dưới.
 */
export const ROLES_ENABLED = false

const hasAnyRole = (u: CurrentUser, roles: Role[]) =>
  !ROLES_ENABLED || u.roles.some((r) => roles.includes(r as Role))

/** Ma trận phân quyền SRS §2.3.2. Server vẫn phải kiểm tra lại; đây chỉ để ẩn/hiện nút. */
export const permissions = {
  viewWarehouses: (u: CurrentUser) =>
    hasAnyRole(u, ['SYSTEM_ADMIN', 'INVENTORY_MANAGER', 'WAREHOUSE_STAFF']),
  manageWarehouses: (u: CurrentUser) => hasAnyRole(u, ['INVENTORY_MANAGER']),
  viewSuppliers: (u: CurrentUser) =>
    hasAnyRole(u, ['SYSTEM_ADMIN', 'INVENTORY_MANAGER', 'WAREHOUSE_STAFF']),
  manageSuppliers: (u: CurrentUser) => hasAnyRole(u, ['INVENTORY_MANAGER']),
  viewStockReceipts: (u: CurrentUser) =>
    hasAnyRole(u, ['SYSTEM_ADMIN', 'INVENTORY_MANAGER', 'WAREHOUSE_STAFF']),
  manageStockReceipts: (u: CurrentUser) =>
    hasAnyRole(u, ['INVENTORY_MANAGER', 'WAREHOUSE_STAFF']),
  viewStockIssues: (u: CurrentUser) =>
    hasAnyRole(u, ['SYSTEM_ADMIN', 'INVENTORY_MANAGER', 'WAREHOUSE_STAFF']),
  manageStockIssues: (u: CurrentUser) =>
    hasAnyRole(u, ['INVENTORY_MANAGER', 'WAREHOUSE_STAFF']),
}

export function roleSummary(u: CurrentUser) {
  if (!ROLES_ENABLED || u.roles.length === 0) return '@' + u.username
  return u.roles.map((r) => ROLE_LABELS[r as Role] ?? r).join(', ')
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
