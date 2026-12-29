import { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  Button,
  Empty,
  Skeleton,
  Table,
  Tabs,
  Timeline,
  Tooltip,
  type TableProps,
} from 'antd'
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  HistoryOutlined,
  InboxOutlined,
  LockOutlined,
  PlusOutlined,
  SendOutlined,
  StopOutlined,
  SwapOutlined,
} from '@ant-design/icons'
import { formatDate } from '../../../lib/format'
import {
  canOperateWarehouse,
  permissions,
  useCurrentUser,
} from '../../../modules/admin/current-user'
import { QueryErrorState } from '../../../modules/admin/states'
import {
  ApproveReceiptModal,
  CancelReceiptModal,
  CloseRemainingModal,
  CompleteBatchModal,
  CreateBatchModal,
  RejectReceiptModal,
  StopTransferModal,
  SubmitReceiptModal,
} from '../../../modules/stock-receipt/components/receipt-action-modals'
import {
  BatchStatusTag,
  ReceiptStatusTag,
} from '../../../modules/stock-receipt/components/receipt-status-tag'
import { stockReceiptDetailQuery } from '../../../modules/stock-receipt/queries'
import {
  FORMAT_LABELS,
  RECEIPT_TYPE_LABELS,
  type StockReceiptBatch,
  type StockReceiptDetail,
  type StockReceiptItem,
  type StockReceiptMovement,
} from '../../../modules/stock-receipt/types'

export const Route = createFileRoute('/admin/stock-receipts/$receiptId')({
  staticData: {
    crumbs: ['Quản lý nhập kho', 'Yêu cầu nhập kho', 'Chi tiết'],
  },
  head: () => ({ meta: [{ title: 'Chi tiết yêu cầu nhập kho | UniBook' }] }),
  component: StockReceiptDetailPage,
})

function StockReceiptDetailPage() {
  const { receiptId } = Route.useParams()
  const query = useQuery(stockReceiptDetailQuery(receiptId))

  if (query.isPending)
    return (
      <div className="mx-auto w-full max-w-[1440px] space-y-6">
        <Skeleton active paragraph={{ rows: 1 }} />
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
          <Skeleton active paragraph={{ rows: 4 }} />
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
      </div>
    )

  if (query.isError)
    return (
      <div className="mx-auto w-full max-w-[1440px] space-y-6">
        <Link to="/admin/stock-receipts">
          <Button icon={<ArrowLeftOutlined />}>Quay lại danh sách</Button>
        </Link>
        <QueryErrorState
          error={query.error}
          subject="chi tiết yêu cầu nhập kho"
          onRetry={() => query.refetch()}
        />
      </div>
    )

  return <ReceiptDetailView receipt={query.data} />
}

function ReceiptDetailView({ receipt }: { receipt: StockReceiptDetail }) {
  const user = useCurrentUser()
  const canManage = permissions.manageStockReceipts(user)

  const [submitOpen, setSubmitOpen] = useState(false)
  const [approveOpen, setApproveOpen] = useState(false)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [closeOpen, setCloseOpen] = useState(false)
  const [stopTransferOpen, setStopTransferOpen] = useState(false)
  const [createBatchOpen, setCreateBatchOpen] = useState(false)
  const [completingBatch, setCompletingBatch] =
    useState<StockReceiptBatch | null>(null)

  const { summary } = receipt
  const showApprovedMetrics = [
    'APPROVED',
    'PARTIAL',
    'COMPLETED',
    'CLOSED',
  ].includes(receipt.status)

  const progressPct =
    summary.total_approved > 0
      ? Math.min(
          100,
          Math.round((summary.total_received / summary.total_approved) * 100),
        )
      : 0

  const inTransitQty = summary.in_transit ?? 0
  const hasInTransit =
    receipt.receipt_type === 'INTERNAL_TRANSFER' && inTransitQty > 0
  const inTransitLockTip = `Đang có ${inTransitQty} đơn vị hàng trên đường vận chuyển từ kho nguồn. Vui lòng hoàn tất nhập lô đang vận chuyển trước.`

  const canOperate =
    canManage && canOperateWarehouse(user, receipt.warehouse_id)
  const canSubmit = canOperate && receipt.status === 'DRAFT'
  const canReview =
    permissions.approveStockReceipts(user, receipt.warehouse_id) &&
    receipt.status === 'PENDING_APPROVAL' &&
    user.id !== receipt.created_by &&
    user.id !== receipt.submitted_by
  const canCancel =
    canOperate &&
    ['DRAFT', 'PENDING_APPROVAL', 'APPROVED'].includes(receipt.status) &&
    receipt.batches.length === 0
  const hasOpenBatches = receipt.batches.some((b) =>
    ['DRAFT', 'PENDING_REVIEW', 'APPROVED'].includes(b.status),
  )
  const canCreateBatch =
    canOperate &&
    (receipt.status === 'APPROVED' || receipt.status === 'PARTIAL') &&
    receipt.items.some((i) => i.remaining_qty - i.in_progress_qty > 0)
  const canCloseRemaining =
    canOperate &&
    receipt.status === 'PARTIAL' &&
    !hasOpenBatches &&
    summary.total_remaining > 0
  const sourceUnissuedQty = summary.source_unissued ?? 0
  const canStopTransfer =
    canOperate &&
    receipt.receipt_type === 'INTERNAL_TRANSFER' &&
    (receipt.status === 'APPROVED' || receipt.status === 'PARTIAL') &&
    sourceUnissuedQty > 0

  const skuColumns: TableProps<StockReceiptItem>['columns'] = [
    {
      title: 'SKU & Ấn phẩm',
      key: 'sku',
      width: 280,
      render: (_, r) => (
        <div>
          <Link
            to="/products/$slug"
            params={{ slug: r.product_slug }}
            className="font-semibold text-[#006A63] hover:underline"
          >
            {r.product_title}
          </Link>
          <div className="mono text-xs text-[#475569]">{r.sku}</div>
        </div>
      ),
    },
    {
      title: 'Định dạng',
      dataIndex: 'format',
      width: 105,
      render: (f: string) => (
        <span className="text-xs text-[#475569]">{FORMAT_LABELS[f] ?? f}</span>
      ),
    },
    {
      title: 'Yêu cầu',
      dataIndex: 'requested_qty',
      align: 'right',
      width: 95,
      render: (v: number) => (
        <span className="font-semibold text-[#0F172A] tabular-nums">{v}</span>
      ),
    },
    {
      title: 'Đơn giá nhập',
      dataIndex: 'unit_cost',
      align: 'right',
      width: 120,
      render: (v: number | null) => (
        <span className="text-xs text-[#475569] tabular-nums">
          {v === null ? '—' : `${v.toLocaleString('vi-VN')}đ`}
        </span>
      ),
    },
    {
      title: 'Được duyệt',
      dataIndex: 'approved_qty',
      align: 'right',
      width: 105,
      render: (v: number | null) => (
        <span className="font-semibold text-[#0F172A] tabular-nums">
          {v === null ? '—' : v}
        </span>
      ),
    },
    {
      title: 'Đã nhập',
      dataIndex: 'received_qty',
      align: 'right',
      width: 95,
      render: (v: number) => (
        <span className="font-semibold text-[#006A63] tabular-nums">{v}</span>
      ),
    },
    {
      title: 'Đang xử lý',
      dataIndex: 'in_progress_qty',
      align: 'right',
      width: 105,
      render: (v: number) => (
        <span className="text-xs text-[#475569] tabular-nums">{v}</span>
      ),
    },
    {
      title: 'Đã đóng',
      dataIndex: 'closed_qty',
      align: 'right',
      width: 90,
      render: (v: number) => (
        <span className="text-xs text-[#475569] tabular-nums">{v}</span>
      ),
    },
    {
      title: 'Còn lại',
      dataIndex: 'remaining_qty',
      align: 'right',
      width: 90,
      render: (v: number) => (
        <span
          className={`font-semibold tabular-nums ${v > 0 ? 'text-orange-600' : 'text-[#475569]'}`}
        >
          {v}
        </span>
      ),
    },
    {
      title: 'Ghi chú',
      dataIndex: 'note',
      render: (note: string | null) => (
        <span className="text-xs text-[#475569]">{note || '—'}</span>
      ),
    },
  ]

  const batchColumns: TableProps<StockReceiptBatch>['columns'] = [
    {
      title: 'Mã lô nhập',
      dataIndex: 'batch_code',
      width: 160,
      render: (code: string, b) => (
        <Link
          to="/admin/stock-receipts/$receiptId/batches/$batchId"
          params={{ receiptId: receipt.id, batchId: b.id }}
          className="mono font-semibold text-[#006A63] hover:underline"
        >
          {code}
        </Link>
      ),
    },
    {
      title: 'Đợt',
      dataIndex: 'batch_no',
      width: 75,
      render: (no: number) => <span className="text-xs">Đợt {no}</span>,
    },
    {
      title: 'Kế hoạch',
      dataIndex: 'total_planned_qty',
      align: 'right',
      width: 100,
      render: (v: number) => (
        <span className="font-medium tabular-nums">{v}</span>
      ),
    },
    {
      title: 'Thực nhận',
      dataIndex: 'total_actual_qty',
      align: 'right',
      width: 105,
      render: (v: number, b) => (
        <span className="font-semibold text-[#006A63] tabular-nums">
          {b.status === 'COMPLETED' ? v : '—'}
        </span>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 145,
      render: (st: StockReceiptBatch['status']) => (
        <BatchStatusTag status={st} />
      ),
    },
    {
      title: 'Người lập / Hoàn tất',
      key: 'actor',
      width: 180,
      render: (_, b) => (
        <div className="text-xs text-[#475569]">
          <div>{b.completed_by_name ?? b.created_by_name}</div>
          <div className="text-[11px] tabular-nums">
            {formatDate(b.completed_at ?? b.created_at)}
          </div>
        </div>
      ),
    },
    {
      title: 'Ghi chú',
      dataIndex: 'note',
      render: (n: string | null) => (
        <span className="text-xs text-[#475569]">{n || '—'}</span>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      align: 'right',
      width: 220,
      render: (_, b) => (
        <div className="flex items-center justify-end gap-1.5">
          <Link
            to="/admin/stock-receipts/$receiptId/batches/$batchId"
            params={{ receiptId: receipt.id, batchId: b.id }}
          >
            <Button size="small">Chi tiết</Button>
          </Link>
          {canManage && (b.status === 'DRAFT' || b.status === 'APPROVED') && (
            <Button
              size="small"
              type="primary"
              icon={<InboxOutlined />}
              className="!bg-[#006A63] hover:!bg-[#00554f]"
              onClick={() => setCompletingBatch(b)}
            >
              Hoàn tất
            </Button>
          )}
        </div>
      ),
    },
  ]

  const movementColumns: TableProps<StockReceiptMovement>['columns'] = [
    {
      title: 'Thời gian',
      dataIndex: 'created_at',
      width: 150,
      render: (iso: string) => (
        <span className="whitespace-nowrap text-xs text-[#475569] tabular-nums">
          {formatDate(iso)}
        </span>
      ),
    },
    {
      title: 'Mã lô nhập',
      dataIndex: 'batch_code',
      width: 155,
      render: (code: string, m) => (
        <Link
          to="/admin/stock-receipts/$receiptId/batches/$batchId"
          params={{ receiptId: receipt.id, batchId: m.batch_id }}
          className="mono whitespace-nowrap text-xs font-semibold text-[#006A63] hover:underline"
        >
          {code}
        </Link>
      ),
    },
    {
      title: 'SKU & Ấn phẩm',
      key: 'sku',
      width: 260,
      render: (_, m) => (
        <div>
          <Link
            to="/admin/inventory/$warehouseId/$variantId"
            params={{
              warehouseId: receipt.warehouse_id,
              variantId: m.variant_id,
            }}
            className="text-xs font-semibold text-[#006A63] hover:underline"
          >
            {m.product_title}
          </Link>
          <div className="mono text-[11px] text-[#475569]">{m.sku}</div>
        </div>
      ),
    },
    {
      title: 'Tồn trước',
      dataIndex: 'quantity_before',
      align: 'right',
      width: 105,
      render: (v: number) => (
        <span className="text-xs text-[#475569] tabular-nums">{v}</span>
      ),
    },
    {
      title: 'Số lượng nhập',
      dataIndex: 'quantity_change',
      align: 'right',
      width: 120,
      render: (v: number) => (
        <span className="text-xs font-semibold text-emerald-700 tabular-nums">
          +{v}
        </span>
      ),
    },
    {
      title: 'Tồn sau',
      dataIndex: 'quantity_after',
      align: 'right',
      width: 105,
      render: (v: number) => (
        <span className="text-xs font-bold text-[#0F172A] tabular-nums">
          {v}
        </span>
      ),
    },
    {
      title: 'Người thực hiện',
      dataIndex: 'created_by_name',
      width: 150,
      render: (name: string) => (
        <span className="whitespace-nowrap text-xs text-[#0F172A]">{name}</span>
      ),
    },
  ]

  const timelineItems = [
    {
      color: 'gray',
      children: (
        <div>
          <div className="text-sm font-semibold text-[#0F172A]">
            Tạo yêu cầu nhập kho
          </div>
          <div className="text-xs text-[#475569]">
            {receipt.created_by_name} • {formatDate(receipt.created_at)}
          </div>
        </div>
      ),
    },
    ...(receipt.submitted_at
      ? [
          {
            color: 'orange',
            children: (
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">
                  Gửi duyệt yêu cầu
                </div>
                <div className="text-xs text-[#475569]">
                  {receipt.submitted_by_name} •{' '}
                  {formatDate(receipt.submitted_at)}
                </div>
              </div>
            ),
          },
        ]
      : []),
    ...(receipt.reviewed_at
      ? [
          {
            color: receipt.review_decision === 'APPROVED' ? 'green' : 'red',
            children: (
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">
                  {receipt.review_decision === 'APPROVED'
                    ? 'Phê duyệt yêu cầu'
                    : 'Từ chối yêu cầu'}
                </div>
                <div className="text-xs text-[#475569]">
                  {receipt.reviewed_by_name} • {formatDate(receipt.reviewed_at)}
                </div>
                {receipt.review_note && (
                  <div className="mt-1 text-xs text-[#334155]">
                    Ghi chú: {receipt.review_note}
                  </div>
                )}
              </div>
            ),
          },
        ]
      : []),
    ...(receipt.completed_at
      ? [
          {
            color: 'green',
            children: (
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">
                  Hoàn thành nhập kho
                </div>
                <div className="text-xs text-[#475569]">
                  {formatDate(receipt.completed_at)}
                </div>
              </div>
            ),
          },
        ]
      : []),
    ...(receipt.closed_at
      ? [
          {
            color: 'gray',
            children: (
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">
                  Đóng phần còn lại
                </div>
                <div className="text-xs text-[#475569]">
                  {receipt.closed_by_name} • {formatDate(receipt.closed_at)}
                </div>
                {receipt.closure_reason && (
                  <div className="mt-1 text-xs text-[#334155]">
                    Lý do: {receipt.closure_reason}
                  </div>
                )}
              </div>
            ),
          },
        ]
      : []),
    ...(receipt.cancelled_at
      ? [
          {
            color: 'red',
            children: (
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">
                  Hủy yêu cầu nhập kho
                </div>
                <div className="text-xs text-[#475569]">
                  {receipt.cancelled_by_name} •{' '}
                  {formatDate(receipt.cancelled_at)}
                </div>
                {receipt.cancellation_reason && (
                  <div className="mt-1 text-xs text-[#334155]">
                    Lý do: {receipt.cancellation_reason}
                  </div>
                )}
              </div>
            ),
          },
        ]
      : []),
  ]

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6">
      {/* Page Header & Action Bar */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="flex min-w-0 items-start gap-3">
          <Link to="/admin/stock-receipts">
            <Button
              icon={<ArrowLeftOutlined />}
              aria-label="Quay lại danh sách yêu cầu nhập kho"
              className="mt-0.5 shrink-0"
            />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                Chi tiết yêu cầu nhập kho
              </h1>
              <span className="mono inline-flex items-center rounded-md border border-[#E2E8F0] bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-[#1E293B]">
                {receipt.receipt_code}
              </span>
              <ReceiptStatusTag status={receipt.status} />
            </div>
            <p className="mt-1 text-sm text-[#475569]">
              Theo dõi thông tin yêu cầu, tiến độ nhập theo SKU, danh sách lô
              nhập và biến động kho.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/admin/stock-receipts">
            <Button icon={<ArrowLeftOutlined />}>Quay lại danh sách</Button>
          </Link>
          {receipt.receipt_type === 'INTERNAL_TRANSFER' &&
            receipt.source_issue_id && (
              <Link
                to="/admin/stock-issues/$issueId/tracking"
                params={{ issueId: receipt.source_issue_id }}
              >
                <Button icon={<SwapOutlined />}>Theo dõi chuyển kho</Button>
              </Link>
            )}
          {canCancel && (
            <Tooltip title={hasInTransit ? inTransitLockTip : undefined}>
              <Button
                danger
                icon={<StopOutlined />}
                disabled={hasInTransit}
                onClick={() => setCancelOpen(true)}
              >
                Hủy yêu cầu
              </Button>
            </Tooltip>
          )}
          {canSubmit && (
            <Button
              type="primary"
              icon={<SendOutlined />}
              onClick={() => setSubmitOpen(true)}
            >
              Gửi duyệt
            </Button>
          )}
          {canReview && (
            <>
              <Tooltip title={hasInTransit ? inTransitLockTip : undefined}>
                <Button
                  danger
                  icon={<CloseCircleOutlined />}
                  disabled={hasInTransit}
                  onClick={() => setRejectOpen(true)}
                >
                  Từ chối
                </Button>
              </Tooltip>
              <Button
                type="primary"
                icon={<CheckCircleOutlined />}
                className="!bg-[#006A63] hover:!bg-[#00554f]"
                onClick={() => setApproveOpen(true)}
              >
                Phê duyệt
              </Button>
            </>
          )}
          {canStopTransfer && (
            <Tooltip
              title={`Khóa ${sourceUnissuedQty} đơn vị chưa xuất tại kho nguồn để không tạo thêm lô xuất mới`}
            >
              <Button
                danger
                icon={<StopOutlined />}
                onClick={() => setStopTransferOpen(true)}
              >
                Ngừng nhận thêm
              </Button>
            </Tooltip>
          )}
          {canCloseRemaining && (
            <Tooltip title={hasInTransit ? inTransitLockTip : undefined}>
              <Button
                icon={<LockOutlined />}
                disabled={hasInTransit}
                onClick={() => setCloseOpen(true)}
              >
                Đóng phần còn lại
              </Button>
            </Tooltip>
          )}
          {canCreateBatch && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              className="!bg-[#006A63] hover:!bg-[#00554f]"
              onClick={() => setCreateBatchOpen(true)}
            >
              Tạo lô nhập
            </Button>
          )}
        </div>
      </div>

      {/* Status Notice Banners */}
      {receipt.status === 'REJECTED' && receipt.review_note && (
        <Alert
          type="error"
          showIcon
          message="Yêu cầu đã bị từ chối"
          description={receipt.review_note}
        />
      )}
      {receipt.status === 'CANCELLED' && receipt.cancellation_reason && (
        <Alert
          type="warning"
          showIcon
          message="Yêu cầu đã bị hủy"
          description={receipt.cancellation_reason}
        />
      )}
      {receipt.status === 'CLOSED' && receipt.closure_reason && (
        <Alert
          type="info"
          showIcon
          message="Đã đóng phần số lượng còn lại"
          description={receipt.closure_reason}
        />
      )}

      {/* General Information Card */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
        <div className="mb-4 border-b border-[#E2E8F0] pb-3">
          <h2 className="text-base font-bold text-[#0F172A]">
            Thông tin chung
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="text-xs text-[#475569]">Mã yêu cầu</div>
            <div className="mono mt-1 font-semibold text-[#0F172A]">
              {receipt.receipt_code}
            </div>
          </div>

          <div>
            <div className="text-xs text-[#475569]">Loại nhập kho</div>
            <div className="mt-1 font-semibold text-[#0F172A]">
              {RECEIPT_TYPE_LABELS[receipt.receipt_type]}
            </div>
          </div>

          <div>
            <div className="text-xs text-[#475569]">Kho nhập</div>
            <Link
              to="/admin/warehouses/$warehouseId"
              params={{ warehouseId: receipt.warehouse_id }}
              className="mt-1 block font-semibold text-[#006A63] hover:underline"
            >
              {receipt.warehouse_code} – {receipt.warehouse_name}
            </Link>
          </div>

          <div>
            <div className="text-xs text-[#475569]">
              {receipt.receipt_type === 'INTERNAL_TRANSFER'
                ? 'Nguồn chuyển kho'
                : 'Nhà cung cấp'}
            </div>
            {receipt.receipt_type === 'INTERNAL_TRANSFER' &&
            receipt.source_issue_id ? (
              <div className="mt-1">
                <Link
                  to="/admin/stock-issues/$issueId"
                  params={{ issueId: receipt.source_issue_id }}
                  className="mono font-semibold text-[#006A63] hover:underline"
                >
                  {receipt.source_issue_code}
                </Link>
                {receipt.source_warehouse_code && (
                  <div className="text-xs text-[#475569]">
                    Từ kho: {receipt.source_warehouse_code} –{' '}
                    {receipt.source_warehouse_name}
                  </div>
                )}
                {receipt.summary.in_transit !== undefined && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-[#334155] tabular-nums">
                      Kho nguồn đã xuất: {receipt.summary.source_issued ?? 0}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 font-semibold tabular-nums ${
                        receipt.summary.in_transit > 0
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      Đang vận chuyển: {receipt.summary.in_transit} cuốn
                    </span>
                  </div>
                )}
              </div>
            ) : receipt.supplier_id && receipt.supplier_name ? (
              <Link
                to="/admin/suppliers/$supplierId"
                params={{ supplierId: receipt.supplier_id }}
                className="mt-1 block font-semibold text-[#006A63] hover:underline"
              >
                {receipt.supplier_name} ({receipt.supplier_code})
              </Link>
            ) : (
              <div className="mt-1 text-[#475569]">—</div>
            )}
          </div>

          <div>
            <div className="text-xs text-[#475569]">Người lập</div>
            <div className="mt-1 font-semibold text-[#0F172A]">
              {receipt.created_by_name}
            </div>
          </div>

          <div>
            <div className="text-xs text-[#475569]">Ngày tạo</div>
            <div className="mt-1 font-semibold text-[#0F172A] tabular-nums">
              {formatDate(receipt.created_at)}
            </div>
          </div>

          <div>
            <div className="text-xs text-[#475569]">Cập nhật lần cuối</div>
            <div className="mt-1 font-semibold text-[#0F172A] tabular-nums">
              {formatDate(receipt.updated_at)}
            </div>
          </div>

          <div>
            <div className="text-xs text-[#475569]">Ghi chú</div>
            <div className="mt-1 text-[#334155]">{receipt.note || '—'}</div>
          </div>
        </div>
      </section>

      {/* 4 KPI Summary Cards + Progress Bar */}
      <section className="space-y-3">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
            <div className="text-xs text-[#475569]">
              {showApprovedMetrics
                ? 'Tổng số lượng được duyệt'
                : 'Tổng số lượng yêu cầu'}
            </div>
            <div className="mt-1.5 text-2xl font-bold text-[#0F172A] tabular-nums">
              {showApprovedMetrics
                ? summary.total_approved
                : summary.total_requested}
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
            <div className="text-xs text-[#475569]">Tổng số lượng đã nhập</div>
            <div className="mt-1.5 text-2xl font-bold text-[#006A63] tabular-nums">
              {summary.total_received}
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
            <div className="text-xs text-[#475569]">Tổng số lượng còn lại</div>
            <div className="mt-1.5 text-2xl font-bold text-orange-600 tabular-nums">
              {summary.total_remaining}
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
            <div className="text-xs text-[#475569]">Tổng số lượng đã đóng</div>
            <div className="mt-1.5 text-2xl font-bold text-[#475569] tabular-nums">
              {summary.total_closed}
            </div>
          </div>
        </div>

        {showApprovedMetrics && summary.total_approved > 0 && (
          <div className="rounded-xl border border-[#E2E8F0] bg-white px-5 py-3.5 shadow-sm">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-[#0F172A]">
                Tiến độ nhập kho
              </span>
              <span className="font-semibold text-[#006A63] tabular-nums">
                {summary.total_received} / {summary.total_approved} (
                {progressPct}%)
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-[#006A63] transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
      </section>

      {/* 4 Tabs Card */}
      <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white px-5 pb-5 pt-2 shadow-sm">
        <Tabs
          defaultActiveKey="sku"
          items={[
            {
              key: 'sku',
              label: 'Chi tiết SKU',
              children: (
                <div className="space-y-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#0F172A]">
                      Danh sách SKU yêu cầu nhập
                    </h3>
                    <p className="mt-0.5 text-xs text-[#475569]">
                      Theo dõi số lượng yêu cầu, được duyệt, đã nhập và phần còn
                      lại theo từng SKU.
                    </p>
                  </div>
                  <Table<StockReceiptItem>
                    rowKey="id"
                    columns={skuColumns}
                    dataSource={receipt.items}
                    pagination={false}
                    scroll={{ x: 1120 }}
                  />
                </div>
              ),
            },
            {
              key: 'batches',
              label: `Danh sách lô nhập (${receipt.batches.length})`,
              children: (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#0F172A]">
                        Danh sách lô nhập thuộc yêu cầu
                      </h3>
                      <p className="mt-0.5 text-xs text-[#475569]">
                        Tạo lô nhập cho từng đợt giao hàng và xác nhận hoàn tất
                        để cộng tồn kho.
                      </p>
                    </div>
                    {canCreateBatch && (
                      <Button
                        type="primary"
                        size="small"
                        icon={<PlusOutlined />}
                        className="!bg-[#006A63] hover:!bg-[#00554f]"
                        onClick={() => setCreateBatchOpen(true)}
                      >
                        Tạo lô nhập
                      </Button>
                    )}
                  </div>
                  <Table<StockReceiptBatch>
                    rowKey="id"
                    columns={batchColumns}
                    dataSource={receipt.batches}
                    pagination={false}
                    scroll={{ x: 960 }}
                    locale={{
                      emptyText: (
                        <Empty description="Chưa có lô nhập nào được tạo cho yêu cầu này." />
                      ),
                    }}
                  />
                </div>
              ),
            },
            {
              key: 'approval',
              label: 'Lịch sử xét duyệt',
              children: (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-[#0F172A]">
                      Lịch sử xét duyệt
                    </h3>
                    <p className="mt-0.5 text-xs text-[#475569]">
                      Ghi nhận các mốc lập phiếu, gửi duyệt và kết quả xét duyệt
                      thực tế.
                    </p>
                  </div>
                  <Timeline items={timelineItems} className="pt-2" />
                </div>
              ),
            },
            {
              key: 'movements',
              label: `Biến động kho (${receipt.movements.length})`,
              children: (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#0F172A]">
                        Biến động kho phát sinh
                      </h3>
                      <p className="mt-0.5 text-xs text-[#475569]">
                        Chỉ hiển thị biến động tồn kho được ghi nhận từ các lô
                        nhập đã hoàn thành.
                      </p>
                    </div>
                    <Link
                      to="/admin/stock-movements"
                      search={{
                        warehouse_id: Number(receipt.warehouse_id),
                        movement_type: 'RECEIPT',
                      }}
                    >
                      <Button size="small" icon={<HistoryOutlined />}>
                        Xem toàn bộ biến động kho
                      </Button>
                    </Link>
                  </div>
                  <Table<StockReceiptMovement>
                    rowKey="id"
                    columns={movementColumns}
                    dataSource={receipt.movements}
                    pagination={false}
                    scroll={{ x: 880 }}
                    locale={{
                      emptyText: (
                        <Empty description="Chưa có biến động kho phát sinh từ yêu cầu này." />
                      ),
                    }}
                  />
                </div>
              ),
            },
          ]}
        />
      </section>

      {/* Modals */}
      <SubmitReceiptModal
        receipt={receipt}
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
      />
      <ApproveReceiptModal
        receipt={receipt}
        open={approveOpen}
        onClose={() => setApproveOpen(false)}
      />
      <RejectReceiptModal
        receipt={receipt}
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
      />
      <CancelReceiptModal
        receipt={receipt}
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
      />
      <CloseRemainingModal
        receipt={receipt}
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
      />
      <StopTransferModal
        receipt={receipt}
        open={stopTransferOpen}
        onClose={() => setStopTransferOpen(false)}
      />
      <CreateBatchModal
        receipt={receipt}
        open={createBatchOpen}
        onClose={() => setCreateBatchOpen(false)}
      />
      <CompleteBatchModal
        receiptId={receipt.id}
        batch={completingBatch}
        open={Boolean(completingBatch)}
        onClose={() => setCompletingBatch(null)}
      />
    </div>
  )
}
