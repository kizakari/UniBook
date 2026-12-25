import { createFileRoute, redirect } from '@tanstack/react-router'
import { permissions } from '../../modules/admin/current-user'
import { meQuery } from '../../modules/auth/api'

export const Route = createFileRoute('/admin/')({
  beforeLoad: async ({ context }) => {
    const user = await context.queryClient.ensureQueryData(meQuery)
    if (!permissions.viewWarehouses(user) && permissions.viewProducts(user)) {
      throw redirect({ to: '/admin/products' })
    }
    throw redirect({ to: '/admin/warehouses' })
  },
})
