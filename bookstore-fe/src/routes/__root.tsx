import {
  createRootRouteWithContext,
  Outlet,
  HeadContent,
  Scripts,
  useRouterState,
} from '@tanstack/react-router'
import type { QueryClient } from '@tanstack/react-query'
import { StyleProvider } from '@ant-design/cssinjs'
import { App, ConfigProvider } from 'antd'
import viVN from 'antd/locale/vi_VN'
import { StorefrontShell } from '../modules/storefront/storefront-shell'
import '../generated/antd.css'
import '../styles.css'

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
  {
    head: () => ({
      meta: [
        { charSet: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { title: 'UniBook — Nền tảng Giáo trình & Ấn phẩm Đại học' },
      ],
      links: [
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        {
          rel: 'preconnect',
          href: 'https://fonts.gstatic.com',
          crossOrigin: 'anonymous',
        },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@300;400;500;600;700&display=swap',
        },
      ],
    }),
    component: Root,
  },
)

const CSS_LAYER_ORDER =
  '@layer antd-reset, theme, base, antd, components, utilities;'

function Root() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  // Trang chủ, trang đăng nhập và khu quản trị tự có layout riêng, không dùng header/footer chung.
  const bare =
    pathname === '/' || pathname === '/login' || pathname.startsWith('/admin')
  return (
    <html lang="vi">
      <head>
        {/* Phải đứng đầu <head>: thứ tự layer được chốt ở lần khai báo đầu tiên, trước cả style Ant Design chèn lúc chạy. */}
        <style>{CSS_LAYER_ORDER}</style>
        <HeadContent />
      </head>
      <body>
        {/* layer: style Ant Design nằm trong @layer antd để class Tailwind ghi đè được. */}
        <StyleProvider layer>
          <ConfigProvider locale={viVN}>
            <App>
              {bare ? (
                <Outlet />
              ) : (
                <StorefrontShell>
                  <Outlet />
                </StorefrontShell>
              )}
            </App>
          </ConfigProvider>
        </StyleProvider>
        <Scripts />
      </body>
    </html>
  )
}
