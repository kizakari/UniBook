import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Button, Skeleton } from 'antd'
import { ArrowLeftOutlined } from '@ant-design/icons'
import { QueryErrorState } from '../../../modules/admin/states'
import {
  AdjustmentEditor,
  type EditorTab,
} from '../../../modules/stock-adjustment/components/adjustment-editor'
import { adjustmentDetailQuery } from '../../../modules/stock-adjustment/queries'

const TABS: EditorTab[] = ['detail', 'history', 'movements']

export const Route = createFileRoute('/admin/stock-adjustments/$adjustmentId')({
  validateSearch: (search: Record<string, unknown>): { tab?: EditorTab } => ({
    tab:
      TABS.includes(search.tab as EditorTab) && search.tab !== 'detail'
        ? (search.tab as EditorTab)
        : undefined,
  }),
  staticData: {
    crumbs: ['Quản lý kho', 'Điều chỉnh tồn kho', 'Chi tiết đề xuất'],
  },
  head: () => ({ meta: [{ title: 'Chi tiết đề xuất điều chỉnh | UniBook' }] }),
  component: AdjustmentDetailPage,
})

function AdjustmentDetailPage() {
  const { adjustmentId } = Route.useParams()
  const { tab } = Route.useSearch()
  const navigate = Route.useNavigate()
  const query = useQuery(adjustmentDetailQuery(adjustmentId))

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
        <Link to="/admin/stock-adjustments">
          <Button icon={<ArrowLeftOutlined />}>
            Quay lại danh sách đề xuất điều chỉnh
          </Button>
        </Link>
        <QueryErrorState
          error={query.error}
          subject="đề xuất điều chỉnh"
          onRetry={() => query.refetch()}
        />
      </div>
    )

  return (
    <AdjustmentEditor
      doc={query.data}
      tab={tab ?? 'detail'}
      onTabChange={(next) =>
        navigate({
          search: { tab: next === 'detail' ? undefined : next },
          replace: true,
        })
      }
    />
  )
}
