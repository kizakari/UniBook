import {
  createRootRouteWithContext,
  Outlet,
  HeadContent,
  Scripts,
  Link,
  useRouterState,
} from '@tanstack/react-router'
import type { QueryClient } from '@tanstack/react-query'
import { App, ConfigProvider } from 'antd'
import viVN from 'antd/locale/vi_VN'
import '../generated/antd.css'
import 'antd/dist/reset.css'
import '../styles.css'
export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
  {
    head: () => ({
      meta: [
        { charSet: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { title: 'Bookstore — Bộ khởi tạo' },
      ],
    }),
    component: Root,
  },
)
function Root() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const bare = pathname === '/login'
  return (
    <html lang="vi">
      <head>
        <HeadContent />
      </head>
      <body>
        <ConfigProvider locale={viVN}>
          <App>
            {!bare && (
              <header>
                <Link to="/" className="brand">
                  Bookstore
                </Link>
                <nav>
                  <Link to="/products">Ấn phẩm</Link>
                  <Link to="/login">Đăng nhập</Link>
                </nav>
              </header>
            )}
            <Outlet />
            {!bare && <footer>Bộ khởi tạo · Dữ liệu minh họa</footer>}
          </App>
        </ConfigProvider>
        <Scripts />
      </body>
    </html>
  )
}
