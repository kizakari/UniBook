// Màn WH-07 (Stitch 10-check-compare): đối chiếu số thực đếm với tồn snapshot và phê duyệt / từ chối.
// Phiếu đã gửi duyệt trở đi chỉ xem; duyệt không đổi tồn kho. Sau khi duyệt, chênh lệch được xử lý
// bằng đề xuất điều chỉnh tồn kho lập từ phiếu này.
import { useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import {
  Alert,
  App,
  Button,
  Checkbox,
  Table,
  Tabs,
  Tooltip,
  type TableProps,
} from 'antd'
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  CheckOutlined,
  CloseCircleOutlined,
  FallOutlined,
  InboxOutlined,
  RiseOutlined,
  SlidersOutlined,
} from '@ant-design/icons'
import { formatDateTime } from '../../../lib/format'
import {
  canOperateWarehouse,
  permissions,
  useCurrentUser,
} from '../../admin/current-user'
import { CoverPlaceholder } from '../../inventory/components/stock-level-tag'
import { formatLabel } from '../../inventory/types'
import {
  ActionModal,
  type ActionModalConfig,
} from '../../stock-adjustment/components/action-modal'
import { AdjustmentStatusTag } from '../../stock-adjustment/components/adjustment-status-tag'
import { ADJUSTMENT_STATUS_LABELS } from '../../stock-adjustment/types'
import { stocktakeApi } from '../api'
import { useStocktakeMutation } from '../queries'
import {
  activeAdjustment,
  canCancelStocktake,
  canReviewStocktake,
  isOwnStocktake,
  SCOPE_LABELS,
  type StocktakeDetail,
  type StocktakeItem,
} from '../types'
import {
  Card,
  Discrepancy,
  qty,
  ResultBox,
  Stat,
  StocktakeTimeline,
} from './parts'

export type ReviewTab = 'compare' | 'history'

export function StocktakeReview({
  doc,
  tab = 'compare',
  onTabChange,
}: {
  doc: StocktakeDetail
  tab?: ReviewTab
  onTabChange?: (tab: ReviewTab) => void
}) {
  const { message } = App.useApp()
  const user = useCurrentUser()
  const own = isOwnStocktake(doc, user.id)
  const [onlyDiff, setOnlyDiff] = useState(false)
  const [modal, setModal] = useState<ActionModalConfig | null>(null)

  const reviewMutation = useStocktakeMutation(
    (input: Parameters<typeof stocktakeApi.review>[1]) =>
      stocktakeApi.review(doc.id, input),
  )
  const cancelMutation = useStocktakeMutation(
    (input: Parameters<typeof stocktakeApi.cancel>[1]) =>
      stocktakeApi.cancel(doc.id, input),
  )

  const matched = doc.counted_count - doc.discrepancy_count
  const rows = onlyDiff
    ? doc.items.filter((i) => (i.discrepancy_qty ?? 0) !== 0)
    : doc.items
  const linked = activeAdjustment(doc)

  function openApprove() {
    setModal({
      title: 'Phê duyệt phiếu kiểm kê',
      okText: 'Xác nhận phê duyệt',
      okKind: 'success',
      body: (
        <>
          <p>
            Xác nhận kết quả kiểm kê <b>{doc.stocktake_code}</b> tại{' '}
            {doc.warehouse_code}: {matched} SKU khớp, {doc.shortage_count} SKU
            thiếu, {doc.surplus_count} SKU thừa.
          </p>
          <Alert
            type="info"
            showIcon
            message="Phê duyệt không thay đổi tồn kho. Sau khi duyệt, lập đề xuất điều chỉnh từ phiếu này để xử lý chênh lệch."
          />
        </>
      ),
      note: { label: 'Ghi chú phê duyệt (không bắt buộc)' },
      onConfirm: async (note) => {
        const result = await reviewMutation.mutateAsync({
          version: doc.version,
          decision: 'APPROVED',
          review_note: note || undefined,
        })
        message.success(`Đã phê duyệt phiếu kiểm kê ${result.stocktake_code}.`)
      },
    })
  }

  function openReject() {
    setModal({
      title: 'Từ chối phiếu kiểm kê',
      okText: 'Xác nhận từ chối',
      okKind: 'danger',
      body: (
        <p>
          Phiếu sẽ chuyển sang trạng thái <b>Từ chối (REJECTED)</b>. Người lập
          có thể hủy phiếu và lập phiếu kiểm kê mới.
        </p>
      ),
      note: {
        label: 'Lý do từ chối',
        required: true,
        requiredMessage: 'Vui lòng nhập lý do từ chối.',
      },
      onConfirm: async (note) => {
        const result = await reviewMutation.mutateAsync({
          version: doc.version,
          decision: 'REJECTED',
          review_note: note,
        })
        message.warning(`Đã từ chối phiếu kiểm kê ${result.stocktake_code}.`)
      },
    })
  }

  function openCancel() {
    setModal({
      title: 'Hủy phiếu kiểm kê',
      okText: 'Xác nhận hủy phiếu',
      okKind: 'danger',
      body: (
        <p>
          Phiếu sẽ chuyển sang trạng thái <b>Đã hủy (CANCELLED)</b>. Tồn kho
          không thay đổi.
        </p>
      ),
      note: {
        label: 'Lý do hủy phiếu',
        required: true,
        requiredMessage: 'Vui lòng nhập lý do hủy phiếu.',
      },
      onConfirm: async (note) => {
        const result = await cancelMutation.mutateAsync({
          version: doc.version,
          reason: note,
        })
        message.warning(`Đã hủy phiếu ${result.stocktake_code}.`)
      },
    })
  }

  const canApprove = permissions.approveStocktakes(user, doc.warehouse_id)
  const canOperate = canOperateWarehouse(user, doc.warehouse_id)

  let actions: ReactNode = null
  if (canReviewStocktake(doc.status) && canApprove)
    actions = own ? (
      <Tooltip title="Người lập hoặc người gửi duyệt không được tự duyệt phiếu.">
        <Button disabled icon={<CheckCircleOutlined />}>
          Phê duyệt
        </Button>
      </Tooltip>
    ) : (
      <>
        <Button danger icon={<CloseCircleOutlined />} onClick={openReject}>
          Từ chối
        </Button>
        <Button
          type="primary"
          icon={<CheckCircleOutlined />}
          style={{ background: '#006A63' }}
          onClick={openApprove}
        >
          Phê duyệt
        </Button>
      </>
    )
  else if (doc.status === 'APPROVED' && doc.discrepancy_count > 0)
    actions = linked ? (
      <Link
        to="/admin/stock-adjustments/$adjustmentId"
        params={{ adjustmentId: linked.id }}
      >
        <Button icon={<SlidersOutlined />}>
          Xem đề xuất {linked.adjustment_code}
        </Button>
      </Link>
    ) : canOperate ? (
      <Link
        to="/admin/stock-adjustments/new"
        search={{ stocktake_id: Number(doc.id) }}
      >
        <Button
          type="primary"
          icon={<SlidersOutlined />}
          style={{ background: '#006A63' }}
        >
          Tạo đề xuất điều chỉnh
        </Button>
      </Link>
    ) : null
  else if (canCancelStocktake(doc.status) && canOperate)
    actions = (
      <Button danger icon={<CloseCircleOutlined />} onClick={openCancel}>
        Hủy phiếu
      </Button>
    )

  const columns: TableProps<StocktakeItem>['columns'] = [
    {
      title: 'Mã SKU và tên ấn phẩm',
      key: 'sku',
      render: (_, r) => (
        <div className="flex items-center gap-3">
          <CoverPlaceholder />
          <div className="min-w-0">
            <div className="max-w-[300px] text-sm font-semibold leading-snug text-[#0F172A]">
              {r.title}
            </div>
            <div className="text-[11px] text-[#475569]">
              <span className="mono font-semibold text-[#1E293B]">{r.sku}</span>{' '}
              · {formatLabel(r.format)}
            </div>
          </div>
        </div>
      ),
    },
    {
      title: 'Tồn snapshot',
      dataIndex: 'snapshot_qty',
      align: 'right',
      width: 110,
      render: (n: number) => (
        <span className="font-semibold tabular-nums">{qty(n)}</span>
      ),
    },
    {
      title: <span className="whitespace-normal">Số lượng thực đếm</span>,
      dataIndex: 'counted_qty',
      align: 'right',
      width: 110,
      render: (n: number | null) =>
        n === null ? (
          <span className="text-[#475569]">Chưa đếm</span>
        ) : (
          <span className="font-semibold tabular-nums">{qty(n)}</span>
        ),
    },
    {
      title: 'Chênh lệch',
      dataIndex: 'discrepancy_qty',
      align: 'right',
      width: 100,
      render: (n: number | null) => <Discrepancy value={n} />,
    },
    {
      title: 'Ghi chú',
      dataIndex: 'note',
      width: 220,
      render: (note: string | null) => (
        <span className="text-xs text-[#475569]">{note || '—'}</span>
      ),
    },
    {
      title: 'Người kiểm đếm',
      dataIndex: 'counted_by_name',
      width: 140,
      render: (name: string | null) => (
        <span className="whitespace-nowrap text-xs font-medium">
          {name ?? '—'}
        </span>
      ),
    },
    {
      title: 'Thời điểm kiểm đếm',
      dataIndex: 'counted_at',
      width: 140,
      render: (iso: string | null) => (
        <span className="whitespace-nowrap text-xs tabular-nums text-[#475569]">
          {iso ? formatDateTime(iso) : '—'}
        </span>
      ),
    },
  ]

  const info: [string, ReactNode][] = [
    ['Kho kiểm kê', `${doc.warehouse_code} – ${doc.warehouse_name}`],
    ['Phạm vi kiểm kê', `${SCOPE_LABELS[doc.scope]} (${doc.scope})`],
    [
      'Người lập & Thời gian lập',
      `${doc.created_by_name} · ${formatDateTime(doc.created_at)}`,
    ],
    [
      'Thời điểm snapshot',
      doc.snapshot_at ? formatDateTime(doc.snapshot_at) : '—',
    ],
    [
      'Người gửi duyệt & Thời gian gửi',
      doc.submitted_at
        ? `${doc.submitted_by_name} · ${formatDateTime(doc.submitted_at)}`
        : '—',
    ],
    ['Ghi chú phiếu kiểm kê', doc.note || '—'],
  ]

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
        <div className="flex items-start gap-3">
          <Link
            to="/admin/stocktakes"
            aria-label="Quay lại danh sách phiếu kiểm kê"
          >
            <Button icon={<ArrowLeftOutlined />} />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                {canReviewStocktake(doc.status)
                  ? 'Đối chiếu và duyệt kiểm kê'
                  : 'Kết quả kiểm kê'}
              </h1>
              <span className="mono rounded-md border border-[#E2E8F0] bg-slate-50 px-2 py-0.5 text-xs font-semibold text-[#1E293B]">
                {doc.stocktake_code}
              </span>
              <AdjustmentStatusTag status={doc.status} />
            </div>
            <p className="mt-1 text-sm text-[#475569]">
              Đối chiếu số liệu thực đếm với tồn snapshot tại kho
              {canReviewStocktake(doc.status) &&
                ' và thực hiện phê duyệt hoặc từ chối phiếu kiểm kê'}
              .
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Link to="/admin/stocktakes">
            <Button icon={<ArrowLeftOutlined />}>Quay lại danh sách</Button>
          </Link>
          {actions}
        </div>
      </div>

      {canReviewStocktake(doc.status) && own && (
        <Alert
          type="info"
          showIcon
          message="Bạn là người lập hoặc người gửi duyệt phiếu này nên không thể tự duyệt. Cần một người khác xét duyệt."
        />
      )}
      <ResultBox doc={doc} />
      {doc.status === 'APPROVED' && doc.adjustments.length > 0 && (
        <Alert
          type="info"
          showIcon
          message={
            <span>
              Đề xuất điều chỉnh lập từ phiếu này:{' '}
              {doc.adjustments.map((a, i) => (
                <span key={a.id}>
                  {i > 0 && ', '}
                  <Link
                    to="/admin/stock-adjustments/$adjustmentId"
                    params={{ adjustmentId: a.id }}
                    className="mono font-semibold text-[#006A63] hover:underline"
                  >
                    {a.adjustment_code}
                  </Link>{' '}
                  ({ADJUSTMENT_STATUS_LABELS[a.status]})
                </span>
              ))}
            </span>
          }
        />
      )}

      <Card>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
          {info.map(([k, v]) => (
            <div
              key={k}
              className={k === 'Ghi chú phiếu kiểm kê' ? 'lg:col-span-2' : ''}
            >
              <dt className="text-xs text-[#475569]">{k}</dt>
              <dd className="mt-0.5 text-sm font-semibold text-[#0F172A]">
                {v}
              </dd>
            </div>
          ))}
        </dl>
      </Card>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat
          label="Tổng số SKU"
          value={doc.item_count}
          icon={<InboxOutlined />}
        />
        <Stat
          label="Số SKU khớp"
          value={matched}
          tone="success"
          icon={<CheckOutlined />}
        />
        <Stat
          label="Số SKU thiếu"
          value={doc.shortage_count}
          tone="danger"
          icon={<FallOutlined />}
        />
        <Stat
          label="Số SKU thừa"
          value={doc.surplus_count}
          tone="primary"
          icon={<RiseOutlined />}
        />
      </div>

      <Card bodyClass="px-5 pb-5">
        <Tabs
          activeKey={tab}
          onChange={(k) => onTabChange?.(k as ReviewTab)}
          tabBarExtraContent={
            <span className="hidden text-xs text-[#475569] sm:inline">
              Số liệu đối chiếu ở chế độ chỉ xem
            </span>
          }
          items={[
            {
              key: 'compare',
              label: 'Đối chiếu chênh lệch',
              children: (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Checkbox
                      checked={onlyDiff}
                      onChange={(e) => setOnlyDiff(e.target.checked)}
                    >
                      Chỉ hiển thị SKU có chênh lệch
                    </Checkbox>
                    <span className="text-xs text-[#475569]">
                      Hiển thị {rows.length} / {doc.items.length} dòng SKU
                    </span>
                  </div>
                  <Table<StocktakeItem>
                    rowKey="id"
                    size="small"
                    columns={columns}
                    dataSource={rows}
                    scroll={{ x: 1000 }}
                    rowClassName={(r) =>
                      (r.discrepancy_qty ?? 0) < 0
                        ? 'bg-red-50/40'
                        : (r.discrepancy_qty ?? 0) > 0
                          ? 'bg-emerald-50/40'
                          : ''
                    }
                    pagination={
                      rows.length > 50
                        ? { pageSize: 50, showSizeChanger: false }
                        : false
                    }
                    locale={{
                      emptyText: (
                        <div className="py-8 text-sm text-[#475569]">
                          {onlyDiff
                            ? 'Không có SKU nào chênh lệch: số thực đếm khớp tồn snapshot.'
                            : 'Phiếu không có SKU nào.'}
                        </div>
                      ),
                    }}
                  />
                </div>
              ),
            },
            {
              key: 'history',
              label: 'Lịch sử xử lý',
              children: <StocktakeTimeline doc={doc} />,
            },
          ]}
        />
      </Card>
      <ActionModal config={modal} onClose={() => setModal(null)} />
    </div>
  )
}
