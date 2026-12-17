import { createFileRoute, Outlet } from '@tanstack/react-router'
import { AdminLayout } from '../../modules/admin/admin-layout'

export const Route = createFileRoute('/admin')({
  // Khu quản trị cần đăng nhập, không cần SSR; render trên trình duyệt để style theme admin của
  // Ant Design có ngay từ đầu (CSS tĩnh cho SSR chỉ có theme mặc định).
  ssr: false,
  head: () => ({
    links: [
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap',
      },
    ],
  }),
  component: () => (
    <AdminLayout>
      <Outlet />
    </AdminLayout>
  ),
})
