import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'
import { isAccessError } from '../../lib/api/client'
import { meQuery } from '../../modules/auth/api'
import { AdminLayout } from '../../modules/admin/admin-layout'

export const Route = createFileRoute('/admin')({
  // Khu quản trị cần đăng nhập, không cần SSR; render trên trình duyệt để style theme admin của
  // Ant Design có ngay từ đầu (CSS tĩnh cho SSR chỉ có theme mặc định).
  ssr: false,
  // Chưa đăng nhập (hoặc phiên hết hạn) thì chuyển sang /login, kèm đường dẫn để quay lại.
  beforeLoad: async ({ context, location }) => {
    try {
      await context.queryClient.ensureQueryData(meQuery)
    } catch (error) {
      if (isAccessError(error))
        throw redirect({ to: '/login', search: { redirect: location.href } })
      throw error
    }
  },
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
