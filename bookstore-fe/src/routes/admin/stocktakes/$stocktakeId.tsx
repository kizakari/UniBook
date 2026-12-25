import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Button, Skeleton } from 'antd'
import { ArrowLeftOutlined } from '@ant-design/icons'
import {
  canOperateWarehouse,
  useCurrentUser,
} from '../../../modules/admin/current-user'
import { QueryErrorState } from '../../../modules/admin/states'
import { StocktakeEditor } from '../../../modules/stocktake/components/stocktake-editor'
import { StocktakeReview } from '../../../modules/stocktake/components/stocktake-review'
import { stocktakeDetailQuery } from '../../../modules/stocktake/queries'
import { canEditStocktake } from '../../../modules/stocktake/types'

export const Route = createFileRoute('/admin/stocktakes/$stocktakeId')({
  validateSearch: (search: Record<string, unknown>): { tab?: 'history' } => ({
    tab: search.tab === 'history' ? 'history' : undefined,
  }),
  staticData: { crumbs: ['Quản lý kho', 'Kiểm kê', 'Chi tiết phiếu kiểm kê'] },
  head: () => ({ meta: [{ title: 'Chi tiết phiếu kiểm kê | UniBook' }] }),
  component: StocktakeDetailPage,
})

function StocktakeDetailPage() {
  const { stocktakeId } = Route.useParams()
  const { tab } = Route.useSearch()
  const navigate = Route.useNavigate()
  const user = useCurrentUser()
  const query = useQuery(stocktakeDetailQuery(stocktakeId))

  if (query.isPending)
    return (
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <Skeleton active paragraph={{ rows: 2 }} />
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
      </div>
    )

  if (query.isError)
    return (
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <Link to="/admin/stocktakes">
          <Button icon={<ArrowLeftOutlined />}>
            Quay lại danh sách phiếu kiểm kê
          </Button>
        </Link>
        <QueryErrorState
          error={query.error}
          subject="phiếu kiểm kê"
          onRetry={() => query.refetch()}
        />
      </div>
    )

  // Bản nháp của kho được phân công: màn ghi nhận (WH-06). Ngược lại: màn đối chiếu (WH-07), chỉ xem.
  return canEditStocktake(query.data.status) &&
    canOperateWarehouse(user, query.data.warehouse_id) ? (
    <StocktakeEditor doc={query.data} />
  ) : (
    <StocktakeReview
      doc={query.data}
      tab={tab === 'history' ? 'history' : 'compare'}
      onTabChange={(next) =>
        navigate({
          search: { tab: next === 'history' ? 'history' : undefined },
          replace: true,
        })
      }
    />
  )
}
