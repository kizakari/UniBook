// Người dùng hiện tại. Chưa có API đăng nhập nên tạm dùng tài khoản giả là Quản lý kho.
// Khi có API phiên đăng nhập, thay `useCurrentUser` bằng query lấy phiên từ backend.

export type Role =
  'SYSTEM_ADMIN' | 'INVENTORY_MANAGER' | 'WAREHOUSE_STAFF' | 'PRODUCT_MANAGER'

export const ROLE_LABELS: Record<Role, string> = {
  SYSTEM_ADMIN: 'Quản trị hệ thống',
  INVENTORY_MANAGER: 'Quản lý kho',
  WAREHOUSE_STAFF: 'Nhân viên kho',
  PRODUCT_MANAGER: 'Quản lý sản phẩm',
}

export interface CurrentUser {
  id: string
  display_name: string
  roles: Role[]
}

const MOCK_USER: CurrentUser = {
  id: '1',
  display_name: 'Nguyễn Minh Khoa',
  roles: ['INVENTORY_MANAGER'],
}

export function useCurrentUser(): CurrentUser {
  return MOCK_USER
}

/** Ma trận phân quyền SRS §2.3.2. Server vẫn phải kiểm tra lại; đây chỉ để ẩn/hiện nút. */
export const permissions = {
  viewWarehouses: (u: CurrentUser) =>
    u.roles.some((r) =>
      ['SYSTEM_ADMIN', 'INVENTORY_MANAGER', 'WAREHOUSE_STAFF'].includes(r),
    ),
  manageWarehouses: (u: CurrentUser) => u.roles.includes('INVENTORY_MANAGER'),
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
