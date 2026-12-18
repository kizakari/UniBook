import { createFileRoute } from '@tanstack/react-router'
import { StocktakeEditor } from '../../../modules/stocktake/components/stocktake-editor'
import type { StocktakeScope } from '../../../modules/stocktake/types'

export const Route = createFileRoute('/admin/stocktakes/new')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { scope?: StocktakeScope } => ({
    scope: search.scope === 'FULL' ? 'FULL' : undefined,
  }),
  staticData: { crumbs: ['Quản lý kho', 'Kiểm kê', 'Tạo phiếu kiểm kê'] },
  head: () => ({ meta: [{ title: 'Tạo phiếu kiểm kê | UniBook' }] }),
  component: NewStocktakePage,
})

function NewStocktakePage() {
  const { scope } = Route.useSearch()
  // key: đổi giữa "Kiểm kê theo SKU" và "Kiểm kê toàn kho" thì làm mới biểu mẫu.
  return (
    <StocktakeEditor
      key={scope ?? 'PARTIAL'}
      doc={null}
      initialScope={scope ?? 'PARTIAL'}
    />
  )
}
