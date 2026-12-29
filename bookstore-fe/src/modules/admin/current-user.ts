// Người dùng hiện tại lấy từ phiên đăng nhập (GET /api/v1/auth/me).
// Route /admin đã nạp sẵn dữ liệu này trong beforeLoad, nên useSuspenseQuery không phải chờ.
import { useSuspenseQuery } from '@tanstack/react-query'
import { meQuery, type ScopeType, type SessionUser } from '../auth/api'

export type Role =
  | 'SYSTEM_ADMIN'
  | 'INVENTORY_MANAGER'
  | 'WAREHOUSE_STAFF'
  | 'PRODUCT_MANAGER'
  | 'CASHIER'
  | 'BRANCH_MANAGER'
  | 'ORDER_STAFF'

export const ROLE_LABELS: Record<Role, string> = {
  SYSTEM_ADMIN: 'Quản trị hệ thống',
  INVENTORY_MANAGER: 'Quản lý kho',
  WAREHOUSE_STAFF: 'Nhân viên kho',
  PRODUCT_MANAGER: 'Quản lý sản phẩm',
  CASHIER: 'Thu ngân',
  BRANCH_MANAGER: 'Quản lý chi nhánh',
  ORDER_STAFF: 'Nhân viên đơn hàng',
}

export type CurrentUser = SessionUser

export function useCurrentUser(): CurrentUser {
  return useSuspenseQuery(meQuery).data
}

/** Bật phân quyền theo vai trò & phạm vi đa cấp (Unified Scoped RBAC). */
export const ROLES_ENABLED = true

function isUnassignedLegacy(u: CurrentUser): boolean {
  const list = u.assignments ?? []
  return !ROLES_ENABLED || (list.length === 0 && u.roles.length === 0)
}

const hasAnyRole = (u: CurrentUser, roles: Role[]) => {
  if (isUnassignedLegacy(u)) return true
  const list = u.assignments ?? []
  if (list.length > 0) {
    return list.some((a) => roles.includes(a.role as Role))
  }
  return u.roles.some((r) => roles.includes(r as Role))
}

const hasGlobalRole = (u: CurrentUser, roles: Role[]) => {
  if (isUnassignedLegacy(u)) return true
  return (u.assignments ?? []).some(
    (a) => a.scope_type === 'GLOBAL' && roles.includes(a.role as Role),
  )
}

/** Trả về 'ALL' nếu user có vai trò hợp lệ ở phạm vi GLOBAL, hoặc danh sách scope_id được phân công cho scopeType. */
export function allowedScopeIds(
  u: CurrentUser,
  scopeType: ScopeType,
  roles?: Role[],
): 'ALL' | string[] {
  if (isUnassignedLegacy(u)) return 'ALL'
  const list = u.assignments ?? []
  const matches = (r: string) => !roles || roles.includes(r as Role)
  if (list.some((a) => a.scope_type === 'GLOBAL' && matches(a.role)))
    return 'ALL'
  const ids = new Set<string>()
  for (const a of list) {
    if (a.scope_type === scopeType && a.scope_id && matches(a.role)) {
      ids.add(a.scope_id)
    }
  }
  return [...ids]
}

/** Danh sách kho mà user được phép xem (Admin = ALL, QL kho & NV kho = kho được phân công). */
export function assignedWarehouseIds(u: CurrentUser): 'ALL' | string[] {
  return allowedScopeIds(u, 'WAREHOUSE', [
    'SYSTEM_ADMIN',
    'INVENTORY_MANAGER',
    'WAREHOUSE_STAFF',
  ])
}

/** Danh sách kho mà user được phép thao tác nghiệp vụ (chỉ QL kho & NV kho; Admin chỉ xem). */
export function operableWarehouseIds(u: CurrentUser): 'ALL' | string[] {
  return allowedScopeIds(u, 'WAREHOUSE', [
    'INVENTORY_MANAGER',
    'WAREHOUSE_STAFF',
  ])
}

export function defaultWarehouseId(u: CurrentUser): string | undefined {
  const list = (u.assignments ?? []).filter(
    (a) => a.scope_type === 'WAREHOUSE' && a.scope_id,
  )
  const def = list.find((a) => a.is_default) ?? list[0]
  return def?.scope_id ?? undefined
}

export function canOperateWarehouse(
  u: CurrentUser,
  warehouseId: string,
): boolean {
  const allowed = operableWarehouseIds(u)
  return allowed === 'ALL' || allowed.includes(String(warehouseId))
}

export function canApproveWarehouse(
  u: CurrentUser,
  warehouseId: string,
): boolean {
  const allowed = allowedScopeIds(u, 'WAREHOUSE', ['INVENTORY_MANAGER'])
  return allowed === 'ALL' || allowed.includes(String(warehouseId))
}

/** Ma trận phân quyền (Bảng 8). Server cưỡng chế tuyệt đối; đây chỉ để ẩn/hiện nút & khóa phạm vi UI. */
export const permissions = {
  // 1. Phân hệ Quản lý kho
  viewWarehouses: (u: CurrentUser) =>
    hasAnyRole(u, ['SYSTEM_ADMIN', 'INVENTORY_MANAGER', 'WAREHOUSE_STAFF']),
  createWarehouses: (u: CurrentUser) =>
    hasGlobalRole(u, ['INVENTORY_MANAGER']),
  manageWarehouses: (u: CurrentUser) => hasAnyRole(u, ['INVENTORY_MANAGER']),
  manageWarehouse: (u: CurrentUser, warehouseId: string) =>
    canApproveWarehouse(u, warehouseId),
  viewInventory: (u: CurrentUser) =>
    hasAnyRole(u, [
      'SYSTEM_ADMIN',
      'INVENTORY_MANAGER',
      'WAREHOUSE_STAFF',
      'PRODUCT_MANAGER',
    ]),
  viewStockMovements: (u: CurrentUser) =>
    hasAnyRole(u, ['SYSTEM_ADMIN', 'INVENTORY_MANAGER', 'WAREHOUSE_STAFF']),
  viewStocktakes: (u: CurrentUser) =>
    hasAnyRole(u, ['SYSTEM_ADMIN', 'INVENTORY_MANAGER', 'WAREHOUSE_STAFF']),
  manageStocktakes: (u: CurrentUser) =>
    hasAnyRole(u, ['INVENTORY_MANAGER', 'WAREHOUSE_STAFF']),
  approveStocktakes: (u: CurrentUser, warehouseId: string) =>
    canApproveWarehouse(u, warehouseId),
  viewStockAdjustments: (u: CurrentUser) =>
    hasAnyRole(u, ['SYSTEM_ADMIN', 'INVENTORY_MANAGER', 'WAREHOUSE_STAFF']),
  manageStockAdjustments: (u: CurrentUser) =>
    hasAnyRole(u, ['INVENTORY_MANAGER', 'WAREHOUSE_STAFF']),
  approveStockAdjustments: (u: CurrentUser, warehouseId: string) =>
    canApproveWarehouse(u, warehouseId),

  // 2. Phân hệ Quản lý nhập kho & xuất kho
  viewSuppliers: (u: CurrentUser) =>
    hasAnyRole(u, ['SYSTEM_ADMIN', 'INVENTORY_MANAGER', 'WAREHOUSE_STAFF']),
  manageSuppliers: (u: CurrentUser) => hasAnyRole(u, ['INVENTORY_MANAGER']),
  viewStockReceipts: (u: CurrentUser) =>
    hasAnyRole(u, ['SYSTEM_ADMIN', 'INVENTORY_MANAGER', 'WAREHOUSE_STAFF']),
  manageStockReceipts: (u: CurrentUser) =>
    hasAnyRole(u, ['INVENTORY_MANAGER', 'WAREHOUSE_STAFF']),
  approveStockReceipts: (u: CurrentUser, warehouseId: string) =>
    canApproveWarehouse(u, warehouseId),
  viewStockIssues: (u: CurrentUser) =>
    hasAnyRole(u, ['SYSTEM_ADMIN', 'INVENTORY_MANAGER', 'WAREHOUSE_STAFF']),
  manageStockIssues: (u: CurrentUser) =>
    hasAnyRole(u, ['INVENTORY_MANAGER', 'WAREHOUSE_STAFF']),
  approveStockIssues: (u: CurrentUser, warehouseId: string) =>
    canApproveWarehouse(u, warehouseId),

  // 3. Phân hệ Quản lý sản phẩm
  viewProducts: (u: CurrentUser) =>
    hasAnyRole(u, [
      'SYSTEM_ADMIN',
      'INVENTORY_MANAGER',
      'WAREHOUSE_STAFF',
      'PRODUCT_MANAGER',
    ]),
  manageProducts: (u: CurrentUser) => hasAnyRole(u, ['PRODUCT_MANAGER']),

  // 4. Quản trị hệ thống (chỉ SYSTEM_ADMIN)
  manageUsers: (u: CurrentUser) => hasAnyRole(u, ['SYSTEM_ADMIN']),
  viewAuditLogs: (u: CurrentUser) => hasAnyRole(u, ['SYSTEM_ADMIN']),
}

export function roleSummary(u: CurrentUser) {
  if (!ROLES_ENABLED || u.roles.length === 0) return '@' + u.username
  const isGlobalInventoryManager = (u.assignments ?? []).some(
    (a) => a.role === 'INVENTORY_MANAGER' && a.scope_type === 'GLOBAL',
  )
  const roleLabel = u.roles
    .map((r) =>
      r === 'INVENTORY_MANAGER' && isGlobalInventoryManager
        ? 'Quản lý kho tổng'
        : (ROLE_LABELS[r as Role] ?? r),
    )
    .join(', ')
  const whCodes = [
    ...new Set(
      (u.assignments ?? [])
        .filter((a) => a.scope_type === 'WAREHOUSE' && a.scope_code)
        .map((a) => a.scope_code!),
    ),
  ]
  if (whCodes.length > 0) return `${roleLabel} · ${whCodes.join(', ')}`
  return roleLabel
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
