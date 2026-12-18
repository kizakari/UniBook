import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Button, Skeleton } from 'antd'
import { ArrowLeftOutlined } from '@ant-design/icons'
import { QueryErrorState } from '../../../modules/admin/states'
import { AdjustmentEditor } from '../../../modules/stock-adjustment/components/adjustment-editor'
import { stocktakeDetailQuery } from '../../../modules/stocktake/queries'

// ?stocktake_id=: lập đề xuất từ phiếu kiểm kê đã duyệt (nút "Tạo đề xuất điều chỉnh" ở màn kiểm kê).
export const Route = createFileRoute('/admin/stock-adjustments/new')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { stocktake_id?: number } => {
    const id = Number(search.stocktake_id)
    return { stocktake_id: Number.isInteger(id) && id > 0 ? id : undefined }
  },
  staticData: {
    crumbs: ['Quản lý kho', 'Điều chỉnh tồn kho', 'Tạo đề xuất'],
  },
  head: () => ({ meta: [{ title: 'Tạo đề xuất điều chỉnh | UniBook' }] }),
  component: NewAdjustmentPage,
})

function NewAdjustmentPage() {
  const { stocktake_id } = Route.useSearch()
  const source = useQuery({
    ...stocktakeDetailQuery(String(stocktake_id ?? '')),
    enabled: Boolean(stocktake_id),
  })
  if (!stocktake_id) return <AdjustmentEditor key="new" doc={null} />
  if (source.isPending)
    return (
      <div className="mx-auto w-full max-w-7xl rounded-xl border border-[#E2E8F0] bg-white p-5">
        <Skeleton active paragraph={{ rows: 6 }} />
      </div>
    )
  if (source.isError)
    return (
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <Link to="/admin/stocktakes">
          <Button icon={<ArrowLeftOutlined />}>
            Quay lại danh sách phiếu kiểm kê
          </Button>
        </Link>
        <QueryErrorState
          error={source.error}
          subject="phiếu kiểm kê"
          onRetry={() => source.refetch()}
        />
      </div>
    )
  return (
    <AdjustmentEditor
      key={`stocktake-${stocktake_id}`}
      doc={null}
      source={source.data}
    />
  )
}
