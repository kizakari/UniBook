import { useEffect, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  App,
  Button,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Radio,
  Skeleton,
  Table,
  Tabs,
  Timeline,
  type TableProps,
} from 'antd'
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  HistoryOutlined,
  SaveOutlined,
  StopOutlined,
} from '@ant-design/icons'
import { isApiError } from '../../../lib/api/client'
import { formatDate } from '../../../lib/format'
import {
  canOperateWarehouse,
  permissions,
  useCurrentUser,
} from '../../../modules/admin/current-user'
import { QueryErrorState } from '../../../modules/admin/states'
import {
  BatchStatusTag,
  ReceiptStatusTag,
} from '../../../modules/stock-receipt/components/receipt-status-tag'
import {
  receiptBatchDetailQuery,
  useCancelReceiptBatch,
  useCompleteReceiptBatch,
  useReviewDiscrepancy,
  useSaveBatchCounts,
  useSubmitDiscrepancy,
} from '../../../modules/stock-receipt/queries'
import {
  FORMAT_LABELS,
  RECEIPT_TYPE_LABELS,
  type BatchDetailItem,
  type BatchDiscrepancyItem,
  type StockReceiptBatchDetail,
  type StockReceiptMovement,
} from '../../../modules/stock-receipt/types'

export const Route = createFileRoute(
  '/admin/stock-receipts/$receiptId_/batches/$batchId',
)({
  staticData: {
    crumbs: ['Quản lý nhập kho', 'Yêu cầu nhập kho', 'Chi tiết lô nhập'],
  },
  head: () => ({ meta: [{ title: 'Chi tiết lô nhập | UniBook' }] }),
  component: ReceiptBatchDetailPage,
})

function ReceiptBatchDetailPage() {
  const { receiptId, batchId } = Route.useParams()
  const query = useQuery(receiptBatchDetailQuery(receiptId, batchId))

  if (query.isPending)
    return (
      <div className="mx-auto w-full max-w-[1440px] space-y-6">
        <Skeleton active paragraph={{ rows: 1 }} />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 xl:col-span-6">
            <Skeleton active paragraph={{ rows: 4 }} />
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 xl:col-span-6">
            <Skeleton active paragraph={{ rows: 4 }} />
          </div>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
      </div>
    )

  if (query.isError)
    return (
      <div className="mx-auto w-full max-w-[1440px] space-y-6">
        <Link to="/admin/stock-receipts/$receiptId" params={{ receiptId }}>
          <Button icon={<ArrowLeftOutlined />}>
            Quay lại yêu cầu nhập kho
          </Button>
        </Link>
        <QueryErrorState
          error={query.error}
          subject="chi tiết lô nhập"
          onRetry={() => query.refetch()}
        />
      </div>
    )

  return <BatchDetailView batch={query.data} />
}

function DiffBadge({
  planned,
  actual,
}: {
  planned: number
  actual: number | null
}) {
  if (actual === null)
    return (
      <span className="inline-flex rounded-full border border-[#E2E8F0] bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-[#475569]">
        Chưa ghi nhận
      </span>
    )
  const diff = actual - planned
  if (diff === 0)
    return (
      <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
        Khớp (0)
      </span>
    )
  if (diff < 0)
    return (
      <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
        Thiếu ({diff})
      </span>
    )
  return (
    <span className="inline-flex rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
      Dư (+{diff})
    </span>
  )
}

function BatchDetailView({ batch }: { batch: StockReceiptBatchDetail }) {
  const { message } = App.useApp()
  const user = useCurrentUser()
  const canManage =
    permissions.manageStockReceipts(user) &&
    canOperateWarehouse(user, batch.receipt.warehouse_id)
  const canApprove = permissions.approveStockReceipts(
    user,
    batch.receipt.warehouse_id,
  )
  const receiptId = batch.receipt.id

  const receiptReady =
    batch.receipt.status === 'APPROVED' || batch.receipt.status === 'PARTIAL'

  const editableCounts =
    canManage &&
    receiptReady &&
    (batch.status === 'DRAFT' || batch.status === 'REJECTED')

  const [draftCounts, setDraftCounts] = useState<
    Record<string, { actual_qty: number | null; note: string }>
  >({})
  const [countsDirty, setCountsDirty] = useState(false)

  useEffect(() => {
    const next: Record<string, { actual_qty: number | null; note: string }> = {}
    for (const item of batch.items) {
      next[item.id] = { actual_qty: item.actual_qty, note: item.note ?? '' }
    }
    setDraftCounts(next)
    setCountsDirty(false)
  }, [batch.id, batch.version, batch.items])

  const saveCounts = useSaveBatchCounts(receiptId, batch.id)
  const submitDisc = useSubmitDiscrepancy(receiptId, batch.id)
  const reviewDisc = useReviewDiscrepancy(receiptId, batch.id)
  const completeBatch = useCompleteReceiptBatch(receiptId)
  const cancelBatch = useCancelReceiptBatch(receiptId, batch.id)

  const [discModalOpen, setDiscModalOpen] = useState(false)
  const [reviewModalOpen, setReviewModalOpen] = useState(false)
  const [completeModalOpen, setCompleteModalOpen] = useState(false)
  const [cancelModalOpen, setCancelModalOpen] = useState(false)

  const [discForm] = Form.useForm<{ reason: string }>()
  const [reviewForm] = Form.useForm<{
    decision: 'APPROVED' | 'REJECTED'
    note?: string
  }>()
  const [cancelForm] = Form.useForm<{ reason: string }>()

  const allCounted =
    batch.summary.total_lines > 0 &&
    batch.summary.counted_lines === batch.summary.total_lines
  const hasDiscrepancy = batch.summary.discrepancy_lines > 0

  const canCancel =
    canManage &&
    receiptReady &&
    batch.status !== 'COMPLETED' &&
    batch.status !== 'CANCELLED'
  const canSubmitDiscrepancy =
    canManage &&
    receiptReady &&
    batch.status === 'DRAFT' &&
    allCounted &&
    hasDiscrepancy &&
    !countsDirty
  const canReviewDiscrepancy =
    canApprove &&
    receiptReady &&
    batch.status === 'PENDING_REVIEW' &&
    Boolean(batch.discrepancy)
  const isSelfApprover =
    Boolean(batch.discrepancy) && batch.discrepancy?.submitted_by === user.id
  const canComplete =
    canManage &&
    receiptReady &&
    !countsDirty &&
    ((batch.status === 'DRAFT' && allCounted && !hasDiscrepancy) ||
      batch.status === 'APPROVED')

  async function handleSaveCounts() {
    try {
      await saveCounts.mutateAsync({
        version: batch.version,
        items: batch.items.map((item) => ({
          batch_item_id: item.id,
          actual_qty: draftCounts[item.id]?.actual_qty ?? null,
          note: draftCounts[item.id]?.note?.trim() || null,
        })),
      })
      message.success('Đã lưu số lượng thực nhận (chưa thay đổi tồn kho).')
      setCountsDirty(false)
    } catch (error) {
      message.error(
        isApiError(error) ? error.message : 'Không thể lưu số lượng thực nhận.',
      )
    }
  }

  async function handleSubmitDiscrepancy() {
    const { reason } = await discForm.validateFields()
    try {
      await submitDisc.mutateAsync({
        version: batch.version,
        reason: reason.trim(),
      })
      message.success('Đã gửi hồ sơ xử lý chênh lệch để xét duyệt.')
      discForm.resetFields()
      setDiscModalOpen(false)
    } catch {
      // shown in Alert
    }
  }

  async function handleReviewDiscrepancy() {
    const { decision, note } = await reviewForm.validateFields()
    try {
      await reviewDisc.mutateAsync({
        version: batch.version,
        decision,
        note: note?.trim() || null,
      })
      message.success(
        decision === 'APPROVED'
          ? 'Đã duyệt chênh lệch lô nhập.'
          : 'Đã từ chối hồ sơ chênh lệch.',
      )
      reviewForm.resetFields()
      setReviewModalOpen(false)
    } catch {
      // shown in Alert
    }
  }

  async function handleCompleteBatch() {
    try {
      await completeBatch.mutateAsync({
        batchId: batch.id,
        version: batch.version,
        note: batch.note,
        items: batch.items.map((item) => ({
          batch_item_id: item.id,
          actual_qty: item.actual_qty ?? item.planned_qty,
          note: item.note,
        })),
      })
      message.success(
        `Đã hoàn thành lô ${batch.batch_code} và cộng tồn kho thành công.`,
      )
      setCompleteModalOpen(false)
    } catch {
      // shown in Alert
    }
  }

  async function handleCancelBatch() {
    const { reason } = await cancelForm.validateFields()
    try {
      await cancelBatch.mutateAsync({
        version: batch.version,
        reason: reason.trim(),
      })
      message.success(`Đã hủy lô nhập ${batch.batch_code}.`)
      cancelForm.resetFields()
      setCancelModalOpen(false)
    } catch {
      // shown in Alert
    }
  }

  const planColumns: TableProps<BatchDetailItem>['columns'] = [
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
      title: 'Được duyệt',
      dataIndex: 'approved_qty',
      align: 'right',
      width: 105,
      render: (v: number) => (
        <span className="font-semibold text-[#0F172A] tabular-nums">{v}</span>
      ),
    },
    {
      title: 'Đã nhập',
      dataIndex: 'receipt_received_qty',
      align: 'right',
      width: 95,
      render: (v: number) => (
        <span className="font-semibold text-[#006A63] tabular-nums">{v}</span>
      ),
    },
    {
      title: 'Còn lại',
      dataIndex: 'receipt_remaining_qty',
      align: 'right',
      width: 90,
      render: (v: number) => (
        <span className="font-medium text-[#0F172A] tabular-nums">{v}</span>
      ),
    },
    {
      title: 'Khả dụng',
      dataIndex: 'available_qty',
      align: 'right',
      width: 95,
      render: (v: number) => (
        <span className="font-semibold text-[#006A63] tabular-nums">{v}</span>
      ),
    },
    {
      title: 'SL kế hoạch',
      dataIndex: 'planned_qty',
      align: 'right',
      width: 110,
      render: (v: number) => (
        <span className="font-bold text-[#0F172A] tabular-nums">{v}</span>
      ),
    },
    {
      title: 'Ghi chú',
      dataIndex: 'plan_note',
      render: (note: string | null) => (
        <span className="text-xs text-[#475569]">{note || '—'}</span>
      ),
    },
  ]

  const countColumns: TableProps<BatchDetailItem>['columns'] = [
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
          <div className="text-xs text-[#475569]">
            <span className="mono">{r.sku}</span> ·{' '}
            {FORMAT_LABELS[r.format] ?? r.format}
          </div>
        </div>
      ),
    },
    {
      title: 'SL kế hoạch',
      dataIndex: 'planned_qty',
      align: 'right',
      width: 110,
      render: (v: number) => (
        <span className="font-semibold text-[#0F172A] tabular-nums">{v}</span>
      ),
    },
    {
      title: 'SL thực nhận',
      key: 'actual_qty',
      align: 'right',
      width: 140,
      render: (_, r) =>
        editableCounts ? (
          <InputNumber
            min={0}
            max={r.planned_qty}
            precision={0}
            placeholder="Trống"
            value={draftCounts[r.id]?.actual_qty ?? null}
            onChange={(val) => {
              setDraftCounts((prev) => ({
                ...prev,
                [r.id]: {
                  actual_qty: val === null ? null : Number(val),
                  note: prev[r.id]?.note ?? '',
                },
              }))
              setCountsDirty(true)
            }}
            className="w-28"
          />
        ) : (
          <span className="font-bold text-[#0F172A] tabular-nums">
            {r.actual_qty === null ? '—' : r.actual_qty}
          </span>
        ),
    },
    {
      title: 'Chênh lệch',
      key: 'diff',
      align: 'center',
      width: 135,
      render: (_, r) => (
        <DiffBadge
          planned={r.planned_qty}
          actual={
            editableCounts
              ? (draftCounts[r.id]?.actual_qty ?? null)
              : r.actual_qty
          }
        />
      ),
    },
    {
      title: 'Ghi chú',
      key: 'note',
      render: (_, r) =>
        editableCounts ? (
          <Input
            value={draftCounts[r.id]?.note ?? ''}
            onChange={(e) => {
              setDraftCounts((prev) => ({
                ...prev,
                [r.id]: {
                  actual_qty: prev[r.id]?.actual_qty ?? null,
                  note: e.target.value,
                },
              }))
              setCountsDirty(true)
            }}
            placeholder="Ghi chú kiểm đếm..."
            maxLength={500}
          />
        ) : (
          <span className="text-xs text-[#475569]">{r.note || '—'}</span>
        ),
    },
    {
      title: 'Người ghi nhận',
      dataIndex: 'counted_by_name',
      width: 145,
      render: (name: string | null) => (
        <span className="text-xs text-[#334155]">{name || '—'}</span>
      ),
    },
    {
      title: 'Thời điểm ghi nhận',
      dataIndex: 'counted_at',
      width: 150,
      render: (iso: string | null) => (
        <span className="text-xs text-[#475569] tabular-nums">
          {iso ? formatDate(iso) : '—'}
        </span>
      ),
    },
  ]

  const movementColumns: TableProps<StockReceiptMovement>['columns'] = [
    {
      title: 'Mã biến động',
      dataIndex: 'id',
      width: 125,
      render: (id: string) => (
        <Link
          to="/admin/stock-movements"
          search={{
            warehouse_id: Number(batch.receipt.warehouse_id),
            movement_type: 'RECEIPT',
          }}
          className="mono whitespace-nowrap text-xs font-semibold text-[#006A63] hover:underline"
        >
          BDK-{id.padStart(4, '0')}
        </Link>
      ),
    },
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
      title: 'SKU & Tên ấn phẩm',
      key: 'sku',
      width: 260,
      render: (_, m) => (
        <div>
          <Link
            to="/admin/inventory/$warehouseId/$variantId"
            params={{
              warehouseId: batch.receipt.warehouse_id,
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
      title: 'Kho nhập',
      key: 'warehouse',
      width: 210,
      render: () => (
        <span className="text-xs text-[#0F172A]">
          {batch.receipt.warehouse_code} – {batch.receipt.warehouse_name}
        </span>
      ),
    },
    {
      title: 'Tồn trước',
      dataIndex: 'quantity_before',
      align: 'right',
      width: 100,
      render: (v: number) => (
        <span className="text-xs text-[#475569] tabular-nums">{v}</span>
      ),
    },
    {
      title: 'SL nhập',
      dataIndex: 'quantity_change',
      align: 'right',
      width: 95,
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
      width: 100,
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
            Tạo lô nhập {batch.batch_code}
          </div>
          <div className="text-xs text-[#475569]">
            {batch.created_by_name} • {formatDate(batch.created_at)}
          </div>
        </div>
      ),
    },
    ...(batch.received_at
      ? [
          {
            color: 'blue',
            children: (
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">
                  Ghi nhận số lượng thực nhận
                </div>
                <div className="text-xs text-[#475569]">
                  {batch.received_by_name} • {formatDate(batch.received_at)}
                </div>
              </div>
            ),
          },
        ]
      : []),
    ...(batch.discrepancy
      ? [
          {
            color: 'orange',
            children: (
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">
                  Gửi xử lý chênh lệch
                </div>
                <div className="text-xs text-[#475569]">
                  {batch.discrepancy.submitted_by_name} •{' '}
                  {formatDate(batch.discrepancy.submitted_at)}
                </div>
                <div className="mt-1 text-xs text-[#334155]">
                  Lý do: {batch.discrepancy.submission_reason}
                </div>
              </div>
            ),
          },
        ]
      : []),
    ...(batch.discrepancy?.reviewed_at
      ? [
          {
            color:
              batch.discrepancy.review_decision === 'APPROVED'
                ? 'green'
                : 'red',
            children: (
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">
                  {batch.discrepancy.review_decision === 'APPROVED'
                    ? 'Duyệt chênh lệch lô nhập'
                    : 'Từ chối chênh lệch lô nhập'}
                </div>
                <div className="text-xs text-[#475569]">
                  {batch.discrepancy.reviewed_by_name} •{' '}
                  {formatDate(batch.discrepancy.reviewed_at)}
                </div>
                {batch.discrepancy.review_note && (
                  <div className="mt-1 text-xs text-[#334155]">
                    Ghi chú: {batch.discrepancy.review_note}
                  </div>
                )}
              </div>
            ),
          },
        ]
      : []),
    ...(batch.completed_at
      ? [
          {
            color: 'green',
            children: (
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">
                  Hoàn thành lô nhập & cộng tồn kho
                </div>
                <div className="text-xs text-[#475569]">
                  {batch.completed_by_name} • {formatDate(batch.completed_at)}
                </div>
              </div>
            ),
          },
        ]
      : []),
    ...(batch.cancelled_at
      ? [
          {
            color: 'red',
            children: (
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">
                  Hủy lô nhập
                </div>
                <div className="text-xs text-[#475569]">
                  {batch.cancelled_by_name} • {formatDate(batch.cancelled_at)}
                </div>
                {batch.cancellation_reason && (
                  <div className="mt-1 text-xs text-[#334155]">
                    Lý do: {batch.cancellation_reason}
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
      {/* Header & Action Bar */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="flex min-w-0 items-start gap-3">
          <Link to="/admin/stock-receipts/$receiptId" params={{ receiptId }}>
            <Button
              icon={<ArrowLeftOutlined />}
              aria-label="Quay lại yêu cầu nhập kho"
              className="mt-0.5 shrink-0"
            />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                Chi tiết lô nhập
              </h1>
              <span className="mono inline-flex items-center rounded-md border border-[#E2E8F0] bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-[#1E293B]">
                {batch.batch_code}
              </span>
              <span className="inline-flex items-center rounded-md border border-[#E2E8F0] bg-slate-50 px-2 py-0.5 text-xs font-medium text-[#475569]">
                Lô #{batch.batch_no}
              </span>
              <BatchStatusTag status={batch.status} />
            </div>
            <p className="mt-1 text-sm text-[#475569]">
              Theo dõi kế hoạch lô nhập, ghi nhận số lượng thực nhận, xử lý
              chênh lệch và kết quả biến động kho.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/admin/stock-receipts/$receiptId" params={{ receiptId }}>
            <Button icon={<ArrowLeftOutlined />}>
              Quay lại yêu cầu nhập kho
            </Button>
          </Link>
          {canCancel && (
            <Button
              danger
              icon={<StopOutlined />}
              onClick={() => setCancelModalOpen(true)}
            >
              Hủy lô nhập
            </Button>
          )}
          {canSubmitDiscrepancy && (
            <Button
              icon={<ExclamationCircleOutlined />}
              className="!border-amber-300 !bg-amber-50 !text-amber-800 hover:!bg-amber-100"
              onClick={() => setDiscModalOpen(true)}
            >
              Gửi xử lý chênh lệch
            </Button>
          )}
          {canReviewDiscrepancy && (
            <Button
              type="primary"
              icon={<CheckCircleOutlined />}
              className="!bg-[#006A63] hover:!bg-[#00554f]"
              onClick={() => setReviewModalOpen(true)}
            >
              Xét duyệt chênh lệch
            </Button>
          )}
          {canComplete && (
            <Button
              type="primary"
              icon={<CheckCircleOutlined />}
              className="!bg-[#006A63] hover:!bg-[#00554f]"
              onClick={() => setCompleteModalOpen(true)}
            >
              Hoàn thành & cộng tồn kho
            </Button>
          )}
        </div>
      </div>

      {/* Pending parent approval banner */}
      {batch.receipt.status === 'PENDING_APPROVAL' && (
        <Alert
          type="info"
          showIcon
          message="Yêu cầu nhập kho đang chờ phê duyệt"
          description="Lô nhập này đã được tạo sẵn theo phiếu xuất chuyển kho. Vui lòng phê duyệt yêu cầu nhập kho trước khi ghi nhận số lượng thực nhận và hoàn tất lô nhập."
        />
      )}

      {/* Source warehouse not yet dispatched banner */}
      {batch.receipt.receipt_type === 'INTERNAL_TRANSFER' &&
        batch.receipt.source_issue_id &&
        batch.status !== 'COMPLETED' &&
        batch.status !== 'CANCELLED' &&
        (batch.receipt.source_total_issued ?? 0) <
          batch.summary.total_planned && (
          <Alert
            type="warning"
            showIcon
            message={`Kho nguồn (${batch.receipt.source_warehouse_code ?? '—'}) chưa hoàn tất xuất kho (${batch.receipt.source_total_issued ?? 0}/${batch.summary.total_planned} cuốn)`}
            description={
              <span>
                Để đảm bảo bảo toàn tồn kho, cần hoàn tất lô xuất (trừ tồn kho
                nguồn) tại phiếu{' '}
                <Link
                  to="/admin/stock-issues/$issueId"
                  params={{ issueId: batch.receipt.source_issue_id }}
                  className="mono font-semibold text-[#006A63] hover:underline"
                >
                  {batch.receipt.source_issue_code}
                </Link>{' '}
                trước khi bấm Hoàn thành &amp; cộng tồn kho đích.
              </span>
            }
          />
        )}

      {/* Parent Request + Batch Info (2 Columns) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm xl:col-span-6">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <h2 className="text-sm font-bold text-[#0F172A]">
              Thông tin yêu cầu nhập gốc
            </h2>
            <ReceiptStatusTag status={batch.receipt.status} />
          </div>
          <div className="grid grid-cols-1 gap-x-5 gap-y-3 pt-4 text-sm sm:grid-cols-2">
            <div>
              <div className="text-xs text-[#475569]">Mã yêu cầu nhập</div>
              <Link
                to="/admin/stock-receipts/$receiptId"
                params={{ receiptId }}
                className="mono mt-0.5 block font-semibold text-[#006A63] hover:underline"
              >
                {batch.receipt.receipt_code}
              </Link>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Loại nhập kho</div>
              <div className="mt-0.5 font-semibold text-[#0F172A]">
                {RECEIPT_TYPE_LABELS[batch.receipt.receipt_type]}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Kho nhập</div>
              <Link
                to="/admin/warehouses/$warehouseId"
                params={{ warehouseId: batch.receipt.warehouse_id }}
                className="mt-0.5 block font-semibold text-[#006A63] hover:underline"
              >
                {batch.receipt.warehouse_code} – {batch.receipt.warehouse_name}
              </Link>
            </div>
            <div>
              <div className="text-xs text-[#475569]">
                {batch.receipt.receipt_type === 'INTERNAL_TRANSFER'
                  ? 'Nguồn chuyển kho'
                  : 'Nhà cung cấp'}
              </div>
              {batch.receipt.receipt_type === 'INTERNAL_TRANSFER' &&
              batch.receipt.source_issue_id ? (
                <div className="mt-0.5 leading-snug">
                  <Link
                    to="/admin/stock-issues/$issueId"
                    params={{ issueId: batch.receipt.source_issue_id }}
                    className="mono block font-semibold text-[#006A63] hover:underline"
                  >
                    Từ {batch.receipt.source_issue_code}
                  </Link>
                  <div className="text-xs text-[#475569]">
                    Kho xuất: {batch.receipt.source_warehouse_code} –{' '}
                    {batch.receipt.source_warehouse_name}
                  </div>
                </div>
              ) : batch.receipt.supplier_id && batch.receipt.supplier_name ? (
                <Link
                  to="/admin/suppliers/$supplierId"
                  params={{ supplierId: batch.receipt.supplier_id }}
                  className="mt-0.5 block font-semibold text-[#006A63] hover:underline"
                >
                  {batch.receipt.supplier_name} ({batch.receipt.supplier_code})
                </Link>
              ) : (
                <div className="mt-0.5 text-[#475569]">—</div>
              )}
            </div>
            <div>
              <div className="text-xs text-[#475569]">Người lập yêu cầu</div>
              <div className="mt-0.5 font-semibold text-[#0F172A]">
                {batch.receipt.created_by_name}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm xl:col-span-6">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <h2 className="text-sm font-bold text-[#0F172A]">
              Thông tin lô nhập
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-x-5 gap-y-3 pt-4 text-sm sm:grid-cols-2">
            <div>
              <div className="text-xs text-[#475569]">Mã lô nhập</div>
              <div className="mono mt-0.5 font-semibold text-[#0F172A]">
                {batch.batch_code}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Số thứ tự lô</div>
              <div className="mt-0.5 font-semibold text-[#0F172A]">
                Lô #{batch.batch_no}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Người lập</div>
              <div className="mt-0.5 font-semibold text-[#0F172A]">
                {batch.created_by_name}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Ngày tạo</div>
              <div className="mt-0.5 font-semibold text-[#0F172A] tabular-nums">
                {formatDate(batch.created_at)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">
                Người ghi nhận thực nhập
              </div>
              <div className="mt-0.5 font-semibold text-[#0F172A]">
                {batch.received_by_name || '—'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Thời điểm ghi nhận</div>
              <div className="mt-0.5 font-semibold text-[#0F172A] tabular-nums">
                {batch.received_at ? formatDate(batch.received_at) : '—'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Người hoàn thành</div>
              <div className="mt-0.5 font-semibold text-[#0F172A]">
                {batch.completed_by_name || '—'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Thời điểm hoàn thành</div>
              <div className="mt-0.5 font-semibold text-[#0F172A] tabular-nums">
                {batch.completed_at ? formatDate(batch.completed_at) : '—'}
              </div>
            </div>
            <div className="sm:col-span-2">
              <div className="text-xs text-[#475569]">Ghi chú lô nhập</div>
              <div className="mt-0.5 text-[#334155]">{batch.note || '—'}</div>
            </div>
          </div>
        </section>
      </div>

      {/* 4 KPI Summary Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
          <div className="text-xs text-[#475569]">Tổng số lượng kế hoạch</div>
          <div className="mt-1.5 text-2xl font-bold text-[#0F172A] tabular-nums">
            {batch.summary.total_planned}
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
          <div className="text-xs text-[#475569]">Tổng số lượng thực nhận</div>
          <div className="mt-1.5 text-2xl font-bold text-[#006A63] tabular-nums">
            {batch.summary.total_actual}
          </div>
          <div className="mt-0.5 text-[11px] text-[#475569]">
            {allCounted ? 'Đã ghi nhận thực tế' : 'Chưa ghi nhận đủ các dòng'}
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
          <div className="text-xs text-[#475569]">
            Số dòng đã ghi nhận / Tổng số dòng
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#0F172A] tabular-nums">
            {batch.summary.counted_lines} / {batch.summary.total_lines}
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
          <div className="text-xs text-[#475569]">Số dòng có chênh lệch</div>
          <div
            className={`mt-1.5 text-2xl font-bold tabular-nums ${batch.summary.discrepancy_lines > 0 ? 'text-amber-600' : 'text-[#0F172A]'}`}
          >
            {batch.summary.discrepancy_lines}
          </div>
        </div>
      </section>

      {/* 4 Tabs Container */}
      <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white px-5 pb-5 pt-2 shadow-sm">
        <Tabs
          defaultActiveKey="plan"
          items={[
            {
              key: 'plan',
              label: 'Kế hoạch và thực nhận',
              children: (
                <div className="space-y-6">
                  {/* Section A */}
                  <div className="space-y-3">
                    <div>
                      <h3 className="text-base font-bold text-[#0F172A]">
                        A. Kế hoạch lô nhập
                      </h3>
                      <p className="mt-0.5 text-xs text-[#475569]">
                        Chọn dòng ấn phẩm từ yêu cầu nhập gốc với số lượng kế
                        hoạch nằm trong hạn mức khả dụng.
                      </p>
                    </div>
                    <Table<BatchDetailItem>
                      rowKey="id"
                      columns={planColumns}
                      dataSource={batch.items}
                      pagination={false}
                      scroll={{ x: 1000 }}
                    />
                  </div>

                  {/* Section B */}
                  <div className="space-y-3 border-t border-[#E2E8F0] pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-[#0F172A]">
                          B. Ghi nhận số lượng thực nhận
                        </h3>
                        <p className="mt-0.5 text-xs text-[#475569]">
                          Để trống là chưa ghi nhận; nhập 0 khi thực tế không
                          nhận được hàng. Lưu thực nhận không làm thay đổi tồn
                          kho.
                        </p>
                      </div>
                      {editableCounts && (
                        <Button
                          type="primary"
                          icon={<SaveOutlined />}
                          onClick={handleSaveCounts}
                          loading={saveCounts.isPending}
                          disabled={!countsDirty}
                        >
                          Lưu thực nhận
                        </Button>
                      )}
                    </div>
                    <Table<BatchDetailItem>
                      rowKey="id"
                      columns={countColumns}
                      dataSource={batch.items}
                      pagination={false}
                      scroll={{ x: 1040 }}
                    />
                  </div>
                </div>
              ),
            },
            {
              key: 'discrepancy',
              label: 'Xử lý chênh lệch',
              children: batch.discrepancy ? (
                <div className="space-y-4">
                  <Alert
                    type={
                      batch.discrepancy.review_decision === 'APPROVED'
                        ? 'success'
                        : batch.discrepancy.review_decision === 'REJECTED'
                          ? 'error'
                          : 'warning'
                    }
                    showIcon
                    message={
                      batch.discrepancy.review_decision === 'APPROVED'
                        ? 'Hồ sơ chênh lệch đã được phê duyệt'
                        : batch.discrepancy.review_decision === 'REJECTED'
                          ? 'Hồ sơ chênh lệch đã bị từ chối'
                          : 'Hồ sơ chênh lệch đang chờ xét duyệt'
                    }
                    description={
                      <div className="mt-1 space-y-1 text-xs">
                        <div>
                          <strong>Người gửi:</strong>{' '}
                          {batch.discrepancy.submitted_by_name} (
                          {formatDate(batch.discrepancy.submitted_at)})
                        </div>
                        <div>
                          <strong>Lý do chênh lệch:</strong>{' '}
                          {batch.discrepancy.submission_reason}
                        </div>
                        {batch.discrepancy.reviewed_at && (
                          <div>
                            <strong>Người xét duyệt:</strong>{' '}
                            {batch.discrepancy.reviewed_by_name} (
                            {formatDate(batch.discrepancy.reviewed_at)})
                            {batch.discrepancy.review_note
                              ? ` — ${batch.discrepancy.review_note}`
                              : ''}
                          </div>
                        )}
                      </div>
                    }
                  />
                  <Table<BatchDiscrepancyItem>
                    rowKey="id"
                    dataSource={batch.discrepancy.items}
                    pagination={false}
                    columns={[
                      {
                        title: 'SKU & Tên ấn phẩm',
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
                            <div className="mono text-xs text-[#475569]">
                              {r.sku}
                            </div>
                          </div>
                        ),
                      },
                      {
                        title: 'SL kế hoạch',
                        dataIndex: 'planned_qty',
                        align: 'right',
                        width: 110,
                        render: (v: number) => (
                          <span className="font-semibold text-[#0F172A] tabular-nums">
                            {v}
                          </span>
                        ),
                      },
                      {
                        title: 'SL thực nhận',
                        dataIndex: 'actual_qty',
                        align: 'right',
                        width: 115,
                        render: (v: number | null) => (
                          <span className="font-bold text-[#0F172A] tabular-nums">
                            {v === null ? '—' : v}
                          </span>
                        ),
                      },
                      {
                        title: 'Chênh lệch',
                        key: 'diff',
                        align: 'center',
                        width: 130,
                        render: (_, r) => (
                          <DiffBadge
                            planned={r.planned_qty}
                            actual={r.actual_qty}
                          />
                        ),
                      },
                      {
                        title: 'Điều chỉnh hạn mức',
                        key: 'limit',
                        align: 'center',
                        width: 150,
                        render: (_, r) =>
                          r.approved_qty_before !== null &&
                          r.approved_qty_after !== null ? (
                            <span className="text-xs font-medium text-[#0F172A] tabular-nums">
                              {r.approved_qty_before} → {r.approved_qty_after}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          ),
                      },
                      {
                        title: 'Ghi chú chênh lệch',
                        dataIndex: 'note',
                        render: (n: string | null) => (
                          <span className="text-xs text-[#334155]">
                            {n || '—'}
                          </span>
                        ),
                      },
                    ]}
                  />
                </div>
              ) : (
                <Empty description="Lô nhập này chưa có hồ sơ xử lý chênh lệch." />
              ),
            },
            {
              key: 'movements',
              label: `Kết quả và biến động kho (${batch.movements.length})`,
              children:
                batch.status !== 'COMPLETED' && batch.movements.length === 0 ? (
                  <div className="py-10 text-center">
                    <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-[#475569]">
                      <HistoryOutlined className="text-xl" />
                    </div>
                    <h4 className="text-sm font-bold text-[#0F172A]">
                      Chưa ghi nhận biến động tồn kho
                    </h4>
                    <p className="mt-1 text-xs text-[#475569]">
                      Biến động kho chỉ được tạo khi lô nhập hoàn thành (chỉ
                      phát sinh cho SKU có số lượng thực nhận &gt; 0).
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-[#0F172A]">
                          Biến động tồn kho phát sinh từ lô nhập{' '}
                          {batch.batch_code}
                        </h3>
                        <p className="mt-0.5 text-xs text-[#475569]">
                          Mỗi dòng có số lượng thực nhận &gt; 0 tạo một bản ghi
                          biến động nhập kho (RECEIPT).
                        </p>
                      </div>
                      <Link
                        to="/admin/stock-movements"
                        search={{
                          warehouse_id: Number(batch.receipt.warehouse_id),
                          movement_type: 'RECEIPT',
                        }}
                      >
                        <Button size="small" icon={<HistoryOutlined />}>
                          Xem lịch sử biến động kho
                        </Button>
                      </Link>
                    </div>
                    <Table<StockReceiptMovement>
                      rowKey="id"
                      columns={movementColumns}
                      dataSource={batch.movements}
                      pagination={false}
                      scroll={{ x: 1120 }}
                      locale={{
                        emptyText: (
                          <Empty description="Không có biến động kho phát sinh." />
                        ),
                      }}
                    />
                  </div>
                ),
            },
            {
              key: 'history',
              label: 'Lịch sử xử lý',
              children: (
                <div className="pt-2">
                  <Timeline items={timelineItems} />
                </div>
              ),
            },
          ]}
        />
      </section>

      {/* Modal: Gửi xử lý chênh lệch */}
      <Modal
        open={discModalOpen}
        onCancel={() => {
          discForm.resetFields()
          submitDisc.reset()
          setDiscModalOpen(false)
        }}
        title="Gửi xử lý chênh lệch"
        okText="Gửi xét duyệt"
        cancelText="Hủy"
        okButtonProps={{
          loading: submitDisc.isPending,
          className: '!bg-amber-600 hover:!bg-amber-700',
        }}
        onOk={handleSubmitDiscrepancy}
        destroyOnHidden
      >
        {submitDisc.error && (
          <Alert
            type="error"
            showIcon
            className="mb-4"
            message={
              isApiError(submitDisc.error)
                ? submitDisc.error.message
                : 'Không thể gửi xử lý chênh lệch.'
            }
          />
        )}
        <p className="mb-4 text-sm text-[#475569]">
          Hệ thống sử dụng số lượng thực nhận đã lưu để lập hồ sơ chênh lệch và
          chuyển lô nhập sang trạng thái <strong>Chờ duyệt chênh lệch</strong>.
        </p>
        <Form form={discForm} layout="vertical">
          <Form.Item
            name="reason"
            label="Lý do gửi xử lý chênh lệch"
            className="!mb-0"
            rules={[
              {
                required: true,
                whitespace: true,
                message: 'Vui lòng nhập lý do gửi xử lý chênh lệch.',
              },
            ]}
          >
            <Input.TextArea
              rows={3}
              placeholder="Mô tả nguyên nhân chênh lệch số lượng thực nhận so với kế hoạch..."
              maxLength={1000}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* Modal: Xét duyệt chênh lệch */}
      <Modal
        open={reviewModalOpen}
        onCancel={() => {
          reviewForm.resetFields()
          reviewDisc.reset()
          setReviewModalOpen(false)
        }}
        title="Xét duyệt chênh lệch lô nhập"
        okText="Xác nhận xét duyệt"
        cancelText="Hủy"
        okButtonProps={{
          loading: reviewDisc.isPending,
          disabled: isSelfApprover,
          className: '!bg-[#006A63] hover:!bg-[#00554f]',
        }}
        onOk={handleReviewDiscrepancy}
        destroyOnHidden
      >
        {isSelfApprover && (
          <Alert
            type="error"
            showIcon
            className="mb-4"
            message="Tài khoản xét duyệt phải khác tài khoản đã gửi xử lý chênh lệch."
          />
        )}
        {reviewDisc.error && (
          <Alert
            type="error"
            showIcon
            className="mb-4"
            message={
              isApiError(reviewDisc.error)
                ? reviewDisc.error.message
                : 'Không thể xét duyệt chênh lệch.'
            }
          />
        )}
        <Form
          form={reviewForm}
          layout="vertical"
          initialValues={{ decision: 'APPROVED' }}
        >
          <Form.Item
            name="decision"
            label="Quyết định xét duyệt"
            rules={[{ required: true }]}
          >
            <Radio.Group>
              <Radio value="APPROVED">Duyệt chênh lệch</Radio>
              <Radio value="REJECTED">Từ chối</Radio>
            </Radio.Group>
          </Form.Item>
          <Form.Item
            name="note"
            label="Ghi chú / Lý do xét duyệt"
            className="!mb-0"
          >
            <Input.TextArea
              rows={3}
              placeholder="Nhập ghi chú xét duyệt hoặc lý do từ chối..."
              maxLength={1000}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* Modal: Hoàn thành & cộng tồn kho */}
      <Modal
        open={completeModalOpen}
        onCancel={() => {
          completeBatch.reset()
          setCompleteModalOpen(false)
        }}
        title="Xác nhận hoàn thành lô nhập"
        okText="Hoàn thành & cộng tồn kho"
        cancelText="Hủy"
        okButtonProps={{
          loading: completeBatch.isPending,
          className: '!bg-[#006A63] hover:!bg-[#00554f]',
        }}
        onOk={handleCompleteBatch}
        destroyOnHidden
      >
        {completeBatch.error && (
          <Alert
            type="error"
            showIcon
            className="mb-4"
            message={
              isApiError(completeBatch.error)
                ? completeBatch.error.message
                : 'Không thể hoàn thành lô nhập.'
            }
          />
        )}
        <Alert
          type="success"
          showIcon
          message={`Sau khi hoàn thành, tồn kho thực tế tại ${batch.receipt.warehouse_code} – ${batch.receipt.warehouse_name} sẽ được cộng ${batch.summary.total_actual} sản phẩm và lô nhập sẽ chuyển sang chế độ chỉ đọc.`}
        />
      </Modal>

      {/* Modal: Hủy lô nhập */}
      <Modal
        open={cancelModalOpen}
        onCancel={() => {
          cancelForm.resetFields()
          cancelBatch.reset()
          setCancelModalOpen(false)
        }}
        title="Xác nhận hủy lô nhập"
        okText="Xác nhận hủy lô"
        cancelText="Đóng"
        okButtonProps={{ danger: true, loading: cancelBatch.isPending }}
        onOk={handleCancelBatch}
        destroyOnHidden
      >
        {cancelBatch.error && (
          <Alert
            type="error"
            showIcon
            className="mb-4"
            message={
              isApiError(cancelBatch.error)
                ? cancelBatch.error.message
                : 'Không thể hủy lô nhập.'
            }
          />
        )}
        <p className="mb-4 text-sm text-[#475569]">
          Hủy lô nhập sẽ giải phóng hạn mức đã giữ cho yêu cầu nhập gốc, không
          làm thay đổi tồn kho và vẫn lưu giữ lịch sử lô.
        </p>
        <Form form={cancelForm} layout="vertical">
          <Form.Item
            name="reason"
            label="Lý do hủy lô nhập"
            className="!mb-0"
            rules={[
              {
                required: true,
                whitespace: true,
                message: 'Vui lòng nhập lý do hủy lô nhập.',
              },
            ]}
          >
            <Input.TextArea
              rows={3}
              placeholder="Nhập lý do hủy lô nhập..."
              maxLength={1000}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
