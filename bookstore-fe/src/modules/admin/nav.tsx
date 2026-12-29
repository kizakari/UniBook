import type { ReactNode } from 'react'

import {
  AppstoreOutlined,
  AuditOutlined,
  BookOutlined,
  CarOutlined,
  ExportOutlined,
  FileSearchOutlined,
  HistoryOutlined,
  HomeOutlined,
  ImportOutlined,
  InboxOutlined,
  SlidersOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons'

// ========================================
// 1. Navigation item
// ========================================

export interface NavItem {
  label: string
  icon: ReactNode

  /** Đường dẫn đã có màn hình. Bỏ trống = chưa làm, hiện mờ. */
  to?:
    | '/admin/warehouses'
    | '/admin/categories'
    | '/admin/authors'
    | '/admin/products'
    | '/admin/inventory'
    | '/admin/stocktakes'
    | '/admin/stock-adjustments'
    | '/admin/stock-movements'
    | '/admin/suppliers'
    | '/admin/stock-receipts'
    | '/admin/stock-issues'
    | '/admin/users'
    | '/admin/audit-logs'
}

// ========================================
// 2. Navigation group
// ========================================

export interface NavGroup {
  title: string
  items: NavItem[]
}

// ========================================
// 3. Admin navigation
// ========================================

export const NAV_GROUPS: NavGroup[] = [
  // ----------------------------------------
  // Product Management
  // ----------------------------------------

  {
    title: 'Quản lý sản phẩm',
    items: [
      {
        label: 'Danh mục ấn phẩm',
        icon: <AppstoreOutlined />,
        to: '/admin/categories',
      },
      {
        label: 'Tác giả',
        to: '/admin/authors',
        icon: <UserOutlined />,
      },
      {
        label: 'Ấn phẩm',
        to: '/admin/products',
        icon: <BookOutlined />,
      },
    ],
  },

  // ----------------------------------------
  // Warehouse Management
  // ----------------------------------------

  {
    title: 'Quản lý kho',
    items: [
      {
        label: 'Danh sách kho',
        icon: <HomeOutlined />,
        to: '/admin/warehouses',
      },
      { label: 'Tồn kho', icon: <InboxOutlined />, to: '/admin/inventory' },
      { label: 'Kiểm kê', icon: <AuditOutlined />, to: '/admin/stocktakes' },
      {
        label: 'Điều chỉnh tồn kho',
        icon: <SlidersOutlined />,
        to: '/admin/stock-adjustments',
      },
      {
        label: 'Lịch sử biến động kho',
        icon: <HistoryOutlined />,
        to: '/admin/stock-movements',
      },
    ],
  },

  // ----------------------------------------
  // Stock Receipt Management
  // ----------------------------------------

  {
    title: 'Quản lý nhập kho',
    items: [
      {
        label: 'Nhà cung cấp',
        icon: <CarOutlined />,
        to: '/admin/suppliers',
      },
      {
        label: 'Yêu cầu nhập kho',
        icon: <ImportOutlined />,
        to: '/admin/stock-receipts',
      },
    ],
  },

  // ----------------------------------------
  // Stock Issue Management
  // ----------------------------------------

  {
    title: 'Quản lý xuất kho',
    items: [
      {
        label: 'Yêu cầu xuất kho',
        icon: <ExportOutlined />,
        to: '/admin/stock-issues',
      },
    ],
  },

  // ----------------------------------------
  // System Administration (Admin only)
  // ----------------------------------------

  {
    title: 'Quản trị hệ thống',
    items: [
      {
        label: 'Quản trị tài khoản',
        icon: <TeamOutlined />,
        to: '/admin/users',
      },
      {
        label: 'Nhật ký kiểm toán',
        icon: <FileSearchOutlined />,
        to: '/admin/audit-logs',
      },
    ],
  },
]
