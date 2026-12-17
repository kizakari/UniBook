import { createFileRoute } from '@tanstack/react-router'
import { LoginForm } from '../modules/auth/login-form'

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => ({
    redirect: typeof search.redirect === 'string' ? search.redirect : undefined,
  }),
  head: () => ({ meta: [{ title: 'Đăng nhập — UniBook' }] }),
  component: Login,
})

function Login() {
  const { redirect } = Route.useSearch()
  return (
    <main className="login-page">
      <section className="login-card">
        <p className="text-blue-700 font-semibold text-sm">UNIBOOK</p>
        <h1 className="login-title">Đăng nhập hệ thống</h1>
        <p className="text-slate-500 mb-6">
          Quản lý sản phẩm, kho, nhập kho và xuất kho.
        </p>
        <LoginForm redirect={redirect} />
      </section>
    </main>
  )
}
