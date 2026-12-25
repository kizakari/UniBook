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
import { IssueStatusTag } from '../../../modules/stock-issue/components/issue-status-tag'
import {
  issueBatchDetailQuery,
  useCancelIssueBatch,
  useCompleteIssueBatch,
  useReviewIssueDiscrepancy,
  useSaveIssueBatchCounts,
  useSubmitIssueDiscrepancy,
} from '../../../modules/stock-issue/queries'
import {
  FORMAT_LABELS,
  ISSUE_TYPE_LABELS,
  type IssueBatchDetailItem,
  type IssueBatchDiscrepancyItem,
  type StockIssueBatchDetail,
  type StockIssueMovement,
} from '../../../modules/stock-issue/types'
import { BatchStatusTag } from '../../../modules/stock-receipt/components/receipt-status-tag'

export const Route = createFileRoute(
  '/admin/stock-issues/$issueId_/batches/$batchId',
)({
  staticData: {
    crumbs: ['Quản lý xuất kho', 'Yêu cầu xuất kho', 'Chi tiết lô xuất'],
  },
  head: () => ({ meta: [{ title: 'Chi tiết lô xuất | UniBook' }] }),
  component: IssueBatchDetailPage,
})

function IssueBatchDetailPage() {
  const { issueId, batchId } = Route.useParams()
  const query = useQuery(issueBatchDetailQuery(issueId, batchId))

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
        <Link to="/admin/stock-issues/$issueId" params={{ issueId }}>
          <Button icon={<ArrowLeftOutlined />}>
            Quay lại yêu cầu xuất kho
          </Button>
        </Link>
        <QueryErrorState
          error={query.error}
          subject="chi tiết lô xuất"
          onRetry={() => query.refetch()}
        />
      </div>
    )

  return <IssueBatchDetailView batch={query.data} />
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

function IssueBatchDetailView({ batch }: { batch: StockIssueBatchDetail }) {
  const { message } = App.useApp()
  const user = useCurrentUser()
  const canManage =
    permissions.manageStockIssues(user) &&
    canOperateWarehouse(user, batch.issue.warehouse_id)
  const canApprove = permissions.approveStockIssues(
    user,
    batch.issue.warehouse_id,
  )
  const issueId = batch.issue.id

  const editableCounts =
    canManage && (batch.status === 'DRAFT' || batch.status === 'REJECTED')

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

  const saveCounts = useSaveIssueBatchCounts(issueId, batch.id)
  const submitDisc = useSubmitIssueDiscrepancy(issueId, batch.id)
  const reviewDisc = useReviewIssueDiscrepancy(issueId, batch.id)
  const completeBatch = useCompleteIssueBatch(issueId)
  const cancelBatch = useCancelIssueBatch(issueId, batch.id)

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
    canManage && batch.status !== 'COMPLETED' && batch.status !== 'CANCELLED'
  const canSubmitDiscrepancy =
    canManage &&
    batch.status === 'DRAFT' &&
    allCounted &&
    hasDiscrepancy &&
    !countsDirty
  const canReviewDiscrepancy =
    canApprove &&
    batch.status === 'PENDING_REVIEW' &&
    Boolean(batch.discrepancy)
  const isSelfApprover =
    Boolean(batch.discrepancy) && batch.discrepancy?.submitted_by === user.id
  const canComplete =
    canManage &&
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
      message.success('Đã lưu số lượng thực xuất (chưa làm giảm tồn kho).')
      setCountsDirty(false)
    } catch (error) {
      message.error(
        isApiError(error) ? error.message : 'Không thể lưu số lượng thực xuất.',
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
          ? 'Đã duyệt chênh lệch lô xuất.'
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
        `Đã hoàn thành lô ${batch.batch_code} và trừ tồn kho thành công.`,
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
      message.success(`Đã hủy lô xuất ${batch.batch_code}.`)
      cancelForm.resetFields()
      setCancelModalOpen(false)
    } catch {
      // shown in Alert
    }
  }

  const planColumns: TableProps<IssueBatchDetailItem>['columns'] = [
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
          <div className="mono text-xs text-[#475569]">{r.sku}</div>
        </div>
      ),
    },
    {
      title: 'Định dạng',
      dataIndex: 'format',
      width: 100,
      render: (f: string) => (
        <span className="text-xs text-[#475569]">{FORMAT_LABELS[f] ?? f}</span>
      ),
    },
    {
      title: 'Được duyệt',
      dataIndex: 'approved_qty',
      align: 'right',
      width: 100,
      render: (v: number) => (
        <span className="font-semibold text-[#0F172A] tabular-nums">{v}</span>
      ),
    },
    {
      title: 'Đã xuất',
      dataIndex: 'issue_issued_qty',
      align: 'right',
      width: 90,
      render: (v: number) => (
        <span className="font-semibold text-[#006A63] tabular-nums">{v}</span>
      ),
    },
    {
      title: 'Còn lại',
      dataIndex: 'issue_remaining_qty',
      align: 'right',
      width: 85,
      render: (v: number) => (
        <span className="font-medium text-[#0F172A] tabular-nums">{v}</span>
      ),
    },
    {
      title: 'Hạn mức lô',
      dataIndex: 'available_qty',
      align: 'right',
      width: 105,
      render: (v: number) => (
        <span className="font-semibold text-[#006A63] tabular-nums">{v}</span>
      ),
    },
    {
      title: 'Tồn khả dụng',
      dataIndex: 'available_stock',
      align: 'right',
      width: 115,
      render: (v: number, r) => (
        <Link
          to="/admin/inventory/$warehouseId/$variantId"
          params={{
            warehouseId: batch.issue.warehouse_id,
            variantId: r.variant_id,
          }}
          className="font-semibold text-[#0F172A] tabular-nums hover:text-[#006A63] hover:underline"
        >
          {v}
        </Link>
      ),
    },
    {
      title: 'SL kế hoạch',
      dataIndex: 'planned_qty',
      align: 'right',
      width: 105,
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

  const countColumns: TableProps<IssueBatchDetailItem>['columns'] = [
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
      width: 105,
      render: (v: number) => (
        <span className="font-semibold text-[#0F172A] tabular-nums">{v}</span>
      ),
    },
    {
      title: 'Tồn khả dụng',
      dataIndex: 'available_stock',
      align: 'right',
      width: 115,
      render: (v: number) => (
        <span className="font-semibold text-[#0F172A] tabular-nums">{v}</span>
      ),
    },
    {
      title: 'SL thực xuất',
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
      width: 130,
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

  const movementColumns: TableProps<StockIssueMovement>['columns'] = [
    {
      title: 'Mã biến động',
      dataIndex: 'id',
      width: 125,
      render: (id: string) => (
        <Link
          to="/admin/stock-movements"
          search={{
            warehouse_id: Number(batch.issue.warehouse_id),
            movement_type: 'ISSUE',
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
              warehouseId: batch.issue.warehouse_id,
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
      title: 'Kho xuất',
      key: 'warehouse',
      width: 210,
      render: () => (
        <span className="text-xs text-[#0F172A]">
          {batch.issue.warehouse_code} – {batch.issue.warehouse_name}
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
      title: 'Số lượng xuất',
      dataIndex: 'quantity_change',
      align: 'right',
      width: 120,
      render: (v: number) => (
        <span className="text-xs font-semibold text-red-600 tabular-nums">
          {v}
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
            Tạo lô xuất {batch.batch_code}
          </div>
          <div className="text-xs text-[#475569]">
            {batch.created_by_name} • {formatDate(batch.created_at)}
          </div>
        </div>
      ),
    },
    ...(batch.issued_at
      ? [
          {
            color: 'blue',
            children: (
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">
                  Ghi nhận số lượng thực xuất
                </div>
                <div className="text-xs text-[#475569]">
                  {batch.issued_by_name} • {formatDate(batch.issued_at)}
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
                    ? 'Duyệt chênh lệch lô xuất'
                    : 'Từ chối chênh lệch lô xuất'}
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
                  Hoàn thành lô xuất & trừ tồn kho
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
                  Hủy lô xuất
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
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="flex min-w-0 items-start gap-3">
          <Link to="/admin/stock-issues/$issueId" params={{ issueId }}>
            <Button
              icon={<ArrowLeftOutlined />}
              aria-label="Quay lại yêu cầu xuất kho"
              className="mt-0.5 shrink-0"
            />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                Chi tiết lô xuất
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
              Quản lý kế hoạch lô xuất, ghi nhận số lượng thực xuất, xử lý chênh
              lệch và kết quả biến động kho.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/admin/stock-issues/$issueId" params={{ issueId }}>
            <Button icon={<ArrowLeftOutlined />}>
              Quay lại yêu cầu xuất kho
            </Button>
          </Link>
          {canCancel && (
            <Button
              danger
              icon={<StopOutlined />}
              onClick={() => setCancelModalOpen(true)}
            >
              Hủy lô xuất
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
              Hoàn thành & trừ tồn kho
            </Button>
          )}
        </div>
      </div>

      {/* 2-Column Info Cards */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm xl:col-span-6">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <h2 className="text-sm font-bold text-[#0F172A]">
              Thông tin yêu cầu xuất gốc
            </h2>
            <IssueStatusTag status={batch.issue.status} />
          </div>
          <div className="grid grid-cols-1 gap-x-5 gap-y-3 pt-4 text-sm sm:grid-cols-2">
            <div>
              <div className="text-xs text-[#475569]">Mã yêu cầu xuất</div>
              <Link
                to="/admin/stock-issues/$issueId"
                params={{ issueId }}
                className="mono mt-0.5 block font-semibold text-[#006A63] hover:underline"
              >
                {batch.issue.issue_code}
              </Link>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Loại xuất kho</div>
              <div className="mt-0.5 font-semibold text-[#0F172A]">
                {ISSUE_TYPE_LABELS[batch.issue.issue_type]}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Kho xuất</div>
              <Link
                to="/admin/warehouses/$warehouseId"
                params={{ warehouseId: batch.issue.warehouse_id }}
                className="mt-0.5 block font-semibold text-[#006A63] hover:underline"
              >
                {batch.issue.warehouse_code} – {batch.issue.warehouse_name}
              </Link>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Người lập yêu cầu</div>
              <div className="mt-0.5 font-semibold text-[#0F172A]">
                {batch.issue.created_by_name}
              </div>
            </div>
            {batch.issue.issue_type === 'INTERNAL_ALLOCATION' && (
              <>
                <div>
                  <div className="text-xs text-[#475569]">Người nhận</div>
                  <div className="mt-0.5 font-semibold text-[#0F172A]">
                    {batch.issue.recipient || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#475569]">
                    Mục đích cấp phát
                  </div>
                  <div className="mt-0.5 text-[#0F172A]">
                    {batch.issue.purpose || '—'}
                  </div>
                </div>
              </>
            )}
            {batch.issue.issue_type === 'INTERNAL_TRANSFER' &&
              batch.issue.destination_warehouse_id && (
                <div className="sm:col-span-2">
                  <div className="text-xs text-[#475569]">Kho đích</div>
                  <Link
                    to="/admin/warehouses/$warehouseId"
                    params={{
                      warehouseId: batch.issue.destination_warehouse_id,
                    }}
                    className="mt-0.5 block font-semibold text-[#006A63] hover:underline"
                  >
                    {batch.issue.destination_warehouse_code} –{' '}
                    {batch.issue.destination_warehouse_name}
                  </Link>
                </div>
              )}
            {batch.issue.issue_type === 'DAMAGED_GOODS_DISPOSAL' && (
              <div className="sm:col-span-2">
                <div className="text-xs text-[#475569]">Lý do xuất hủy</div>
                <div className="mt-0.5 font-medium text-red-700">
                  {batch.issue.disposal_reason || '—'}
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm xl:col-span-6">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <h2 className="text-sm font-bold text-[#0F172A]">
              Thông tin lô xuất
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-x-5 gap-y-3 pt-4 text-sm sm:grid-cols-2">
            <div>
              <div className="text-xs text-[#475569]">Mã lô xuất</div>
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
              <div className="text-xs text-[#475569]">Người thực hiện xuất</div>
              <div className="mt-0.5 font-semibold text-[#0F172A]">
                {batch.issued_by_name || '—'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#475569]">Thời điểm xuất</div>
              <div className="mt-0.5 font-semibold text-[#0F172A] tabular-nums">
                {batch.issued_at ? formatDate(batch.issued_at) : '—'}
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
              <div className="text-xs text-[#475569]">Ghi chú</div>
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
          <div className="text-xs text-[#475569]">Tổng số lượng thực xuất</div>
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

      {/* 4 Tabs */}
      <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white px-5 pb-5 pt-2 shadow-sm">
        <Tabs
          defaultActiveKey="plan"
          items={[
            {
              key: 'plan',
              label: 'Kế hoạch và thực xuất',
              children: (
                <div className="space-y-6">
                  <div className="space-y-3">
                    <div>
                      <h3 className="text-base font-bold text-[#0F172A]">
                        A. Kế hoạch lô xuất
                      </h3>
                      <p className="mt-0.5 text-xs text-[#475569]">
                        Chọn dòng ấn phẩm từ yêu cầu xuất gốc với số lượng kế
                        hoạch nằm trong hạn mức khả dụng. Lập kế hoạch không giữ
                        chỗ tồn kho.
                      </p>
                    </div>
                    <Table<IssueBatchDetailItem>
                      rowKey="id"
                      columns={planColumns}
                      dataSource={batch.items}
                      pagination={false}
                      scroll={{ x: 1120 }}
                    />
                  </div>

                  <div className="space-y-3 border-t border-[#E2E8F0] pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-[#0F172A]">
                          B. Ghi nhận số lượng thực xuất
                        </h3>
                        <p className="mt-0.5 text-xs text-[#475569]">
                          Để trống là chưa ghi nhận; nhập 0 khi thực tế không
                          xuất được hàng. Lưu thực xuất không làm giảm tồn kho.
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
                          Lưu thực xuất
                        </Button>
                      )}
                    </div>
                    <Table<IssueBatchDetailItem>
                      rowKey="id"
                      columns={countColumns}
                      dataSource={batch.items}
                      pagination={false}
                      scroll={{ x: 1120 }}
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
                  <Table<IssueBatchDiscrepancyItem>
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
                        title: 'SL thực xuất',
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
                <Empty description="Lô xuất này chưa có hồ sơ xử lý chênh lệch." />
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
                      Chưa ghi giảm tồn kho
                    </h4>
                    <p className="mt-1 text-xs text-[#475569]">
                      Biến động kho (ISSUE) chỉ được tạo khi lô xuất hoàn thành
                      (chỉ phát sinh cho SKU có số lượng thực xuất &gt; 0).
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-[#0F172A]">
                          Biến động tồn kho phát sinh từ lô xuất{' '}
                          {batch.batch_code}
                        </h3>
                        <p className="mt-0.5 text-xs text-[#475569]">
                          Mỗi dòng có số lượng thực xuất &gt; 0 tạo một bản ghi
                          biến động xuất kho (ISSUE).
                        </p>
                      </div>
                      <Link
                        to="/admin/stock-movements"
                        search={{
                          warehouse_id: Number(batch.issue.warehouse_id),
                          movement_type: 'ISSUE',
                          sku: batch.movements[0]?.sku,
                        }}
                      >
                        <Button size="small" icon={<HistoryOutlined />}>
                          Xem lịch sử biến động kho
                        </Button>
                      </Link>
                    </div>
                    <Table<StockIssueMovement>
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

      {/* Modals */}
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
            <Input.TextArea rows={3} maxLength={1000} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={reviewModalOpen}
        onCancel={() => {
          reviewForm.resetFields()
          reviewDisc.reset()
          setReviewModalOpen(false)
        }}
        title="Xét duyệt chênh lệch lô xuất"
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
            <Input.TextArea rows={3} maxLength={1000} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={completeModalOpen}
        onCancel={() => {
          completeBatch.reset()
          setCompleteModalOpen(false)
        }}
        title="Xác nhận hoàn thành lô xuất"
        okText="Hoàn thành & trừ tồn kho"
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
                : 'Không thể hoàn thành lô xuất.'
            }
          />
        )}
        <Alert
          type="warning"
          showIcon
          message={`Sau khi hoàn thành, tồn kho thực tế tại ${batch.issue.warehouse_code} – ${batch.issue.warehouse_name} sẽ bị trừ ${batch.summary.total_actual} sản phẩm và lô xuất chuyển sang chế độ chỉ đọc.`}
        />
      </Modal>

      <Modal
        open={cancelModalOpen}
        onCancel={() => {
          cancelForm.resetFields()
          cancelBatch.reset()
          setCancelModalOpen(false)
        }}
        title="Xác nhận hủy lô xuất"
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
                : 'Không thể hủy lô xuất.'
            }
          />
        )}
        <Form form={cancelForm} layout="vertical">
          <Form.Item
            name="reason"
            label="Lý do hủy lô xuất"
            className="!mb-0"
            rules={[
              {
                required: true,
                whitespace: true,
                message: 'Vui lòng nhập lý do hủy lô xuất.',
              },
            ]}
          >
            <Input.TextArea rows={3} maxLength={1000} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
