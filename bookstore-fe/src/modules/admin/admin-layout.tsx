import { useState, type ReactNode } from 'react'
import { Link, useMatches, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { App, ConfigProvider, Dropdown, Tooltip, type ThemeConfig } from 'antd'
import {
  BookOutlined,
  DownOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
} from '@ant-design/icons'
import { useLogout } from '../auth/api'
import {
  pendingSummaryQuery,
  usePendingApprovalStream,
} from '../notification/queries'
import { NAV_GROUPS, type NavItem } from './nav'
import {
  initials,
  permissions,
  roleSummary,
  useCurrentUser,
  type CurrentUser,
} from './current-user'

declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    /** Breadcrumb trên header admin, ví dụ ['Quản lý kho', 'Danh sách kho']. */
    crumbs?: string[]
  }
}

// Màu lấy từ thiết kế Stitch.
export const adminTheme: ThemeConfig = {
  token: {
    colorPrimary: '#1E293B',
    colorLink: '#006A63',
    colorSuccess: '#10B981',
    colorError: '#EF4444',
    colorText: '#0F172A',
    colorTextSecondary: '#475569',
    colorBorder: '#E2E8F0',
    colorBorderSecondary: '#E2E8F0',
    colorBgLayout: '#F8F9FF',
    borderRadius: 8,
    fontFamily:
      "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  },
  components: {
    Table: { headerBg: '#F8FAFC', headerColor: '#475569' },
  },
}

const CRUMB_LINKS = new Map<string, string>(
  NAV_GROUPS.flatMap((g) =>
    g.items
      .filter((item): item is typeof item & { to: string } => Boolean(item.to))
      .map((item) => [item.label, item.to] as const),
  ),
)

function canSeeNavItem(user: CurrentUser, to?: NavItem['to']): boolean {
  switch (to) {
    case '/admin/categories':
    case '/admin/authors':
    case '/admin/products':
      return permissions.viewProducts(user)
    case '/admin/warehouses':
      return permissions.viewWarehouses(user)
    case '/admin/inventory':
      return permissions.viewInventory(user)
    case '/admin/stocktakes':
      return permissions.viewStocktakes(user)
    case '/admin/stock-adjustments':
      return permissions.viewStockAdjustments(user)
    case '/admin/stock-movements':
      return permissions.viewStockMovements(user)
    case '/admin/suppliers':
      return permissions.viewSuppliers(user)
    case '/admin/stock-receipts':
      return permissions.viewStockReceipts(user)
    case '/admin/stock-issues':
      return permissions.viewStockIssues(user)
    case '/admin/users':
      return permissions.manageUsers(user)
    case '/admin/audit-logs':
      return permissions.viewAuditLogs(user)
    default:
      return true
  }
}

export function AdminLayout({ children }: { children: ReactNode }) {
  const user = useCurrentUser()
  const [collapsed, setCollapsed] = useState(false)
  const isApprover = permissions.manageWarehouses(user)
  usePendingApprovalStream(isApprover)
  const pendingSummary = useQuery(pendingSummaryQuery(isApprover))

  const badgeFor = (to?: NavItem['to']): number => {
    if (!isApprover || !pendingSummary.data) return 0
    if (to === '/admin/stock-receipts')
      return pendingSummary.data.stock_receipts
    if (to === '/admin/stock-issues') return pendingSummary.data.stock_issues
    if (to === '/admin/stocktakes') return pendingSummary.data.stocktakes
    if (to === '/admin/stock-adjustments')
      return pendingSummary.data.stock_adjustments
    return 0
  }

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => canSeeNavItem(user, item.to)),
  })).filter((group) => group.items.length > 0)
  const crumbs =
    useMatches({
      select: (matches) =>
        [...matches].reverse().find((m) => m.staticData.crumbs)?.staticData
          .crumbs,
    }) ?? []

  return (
    <ConfigProvider theme={adminTheme}>
      <div className="admin-shell flex min-h-screen">
        <aside
          className={`${collapsed ? 'w-20' : 'w-64'} sticky top-0 flex h-screen shrink-0 select-none flex-col bg-[#1E293B] text-slate-200 transition-[width] duration-200`}
        >
          <div
            className={`flex h-16 shrink-0 items-center border-b border-slate-700/60 ${collapsed ? 'justify-center' : 'justify-between px-4'}`}
          >
            {!collapsed && (
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#006A63] text-lg text-white">
                  <BookOutlined />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-white">
                    UniBook
                  </div>
                  <div className="truncate text-[11px] text-slate-400">
                    Admin Portal
                  </div>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              className="flex h-8 w-8 items-center justify-center rounded-md text-lg text-slate-400 hover:bg-slate-700/60 hover:text-white"
              aria-label="Thu gọn hoặc mở rộng menu"
              title="Thu gọn / Mở rộng menu"
            >
              {collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            </button>
          </div>

          <nav
            className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
            aria-label="Menu điều hướng chính"
          >
            {visibleGroups.map((group) => (
              <div key={group.title}>
                {!collapsed && (
                  <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {group.title}
                  </div>
                )}
                <ul className="space-y-1">
                  {group.items.map((item) => {
                    const badge = badgeFor(item.to)
                    const hasBadge = badge > 0
                    const badgeText = badge > 99 ? '99+' : String(badge)
                    const badgeBorder = hasBadge
                      ? 'border-r-[3px] border-red-500 ring-1 ring-inset ring-red-500/70'
                      : ''
                    const base = `relative flex h-10 items-center gap-3 rounded-lg text-sm transition-colors ${collapsed ? 'justify-center' : 'px-3'} ${badgeBorder}`
                    const content = (
                      <>
                        <span className="relative shrink-0 text-base">
                          {item.icon}
                          {collapsed && hasBadge && (
                            <span className="absolute -right-2 -top-1.5 inline-flex min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-4 text-white tabular-nums">
                              {badgeText}
                            </span>
                          )}
                        </span>
                        {!collapsed && (
                          <span className="min-w-0 flex-1 truncate">
                            {item.label}
                          </span>
                        )}
                        {!collapsed && hasBadge && (
                          <span
                            className="ml-auto inline-flex min-w-[20px] shrink-0 items-center justify-center rounded-full bg-red-500 px-1.5 py-0.5 text-[11px] font-bold leading-none text-white tabular-nums"
                            aria-label={`${badge} yêu cầu chờ duyệt chưa xem`}
                          >
                            {badgeText}
                          </span>
                        )}
                      </>
                    )
                    return (
                      <li key={item.label}>
                        <Tooltip
                          title={
                            item.to
                              ? collapsed
                                ? hasBadge
                                  ? `${item.label} (${badge} chờ duyệt chưa xem)`
                                  : item.label
                                : hasBadge
                                  ? `${badge} yêu cầu chờ duyệt chưa xem`
                                  : false
                              : `${item.label} (chưa làm)`
                          }
                          placement="right"
                        >
                          {item.to ? (
                            <Link
                              to={item.to}
                              className={`${base} text-slate-300 hover:bg-slate-700/50 hover:text-white`}
                              activeProps={{
                                className: `${base} bg-[#2B6B60] font-semibold text-white`,
                              }}
                            >
                              {content}
                            </Link>
                          ) : (
                            <span
                              className={`${base} cursor-not-allowed text-slate-500`}
                              aria-disabled="true"
                            >
                              {content}
                            </span>
                          )}
                        </Tooltip>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="admin-header flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#E2E8F0] bg-white px-6">
            <div className="flex min-w-0 items-center gap-3">
              <Link
                to="/admin/warehouses"
                className="shrink-0 rounded bg-slate-100 px-2 py-0.5 text-xs font-bold text-[#1E293B] transition-colors hover:bg-slate-200"
              >
                UniBook
              </Link>
              <nav
                aria-label="Breadcrumb"
                className="flex min-w-0 items-center gap-2 text-sm text-[#475569]"
              >
                {crumbs.map((crumb, i) => {
                  const isLast = i === crumbs.length - 1
                  const href = !isLast ? CRUMB_LINKS.get(crumb) : undefined
                  return (
                    <span
                      key={crumb}
                      className="flex min-w-0 items-center gap-2"
                    >
                      <span className="text-slate-300">/</span>
                      {href ? (
                        <Link
                          to={href}
                          className="truncate text-[#475569] transition-colors hover:text-[#0F172A] hover:underline"
                        >
                          {crumb}
                        </Link>
                      ) : (
                        <span
                          className={`truncate ${isLast ? 'font-semibold text-[#0F172A]' : ''}`}
                        >
                          {crumb}
                        </span>
                      )}
                    </span>
                  )
                })}
              </nav>
            </div>
            <UserMenu />
          </header>
          <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-6 p-6">
            {children}
          </div>
        </div>
      </div>
    </ConfigProvider>
  )
}

function UserMenu() {
  const user = useCurrentUser()
  const logout = useLogout()
  const navigate = useNavigate()
  const { message } = App.useApp()

  async function signOut() {
    try {
      await logout.mutateAsync()
    } catch {
      // Phiên có thể đã hết hạn sẵn: vẫn đưa về trang đăng nhập.
    }
    message.success('Đã đăng xuất.')
    navigate({ to: '/login' })
  }

  return (
    <Dropdown
      trigger={['click']}
      placement="bottomRight"
      menu={{
        items: [
          {
            key: 'logout',
            icon: <LogoutOutlined />,
            label: 'Đăng xuất',
            danger: true,
            disabled: logout.isPending,
          },
        ],
        onClick: ({ key }) => key === 'logout' && void signOut(),
      }}
    >
      <button
        type="button"
        className="flex shrink-0 items-center gap-3 rounded-lg px-2 py-1 hover:bg-slate-50"
        aria-label="Tài khoản"
      >
        <div className="hidden text-right sm:block">
          <div className="text-sm font-semibold leading-tight text-[#0F172A]">
            {user.display_name}
          </div>
          <div className="text-xs text-[#475569]">{roleSummary(user)}</div>
        </div>
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1E293B] text-xs font-bold text-white">
          {initials(user.display_name)}
        </div>
        <DownOutlined className="text-xs text-slate-400" />
      </button>
    </Dropdown>
  )
}
