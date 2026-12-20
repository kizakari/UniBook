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
  Skeleton,
  Table,
  Tabs,
  Timeline,
  type TableProps,
} from 'antd'
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  ExportOutlined,
  HistoryOutlined,
  LockOutlined,
  PlusOutlined,
  SaveOutlined,
  SendOutlined,
  StopOutlined,
  SwapOutlined,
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
  stockIssueDetailQuery,
  useCancelStockIssue,
  useCloseStockIssue,
  useCompleteIssueBatch,
  useCreateIssueBatch,
  useReviewStockIssue,
  useSubmitStockIssue,
  useUpdateStockIssue,
} from '../../../modules/stock-issue/queries'
import {
  FORMAT_LABELS,
  ISSUE_TYPE_LABELS,
  type StockIssueBatch,
  type StockIssueDetail,
  type StockIssueItem,
  type StockIssueMovement,
} from '../../../modules/stock-issue/types'
import { BatchStatusTag } from '../../../modules/stock-receipt/components/receipt-status-tag'
import { SkuPickerDrawer } from '../../../modules/stock-receipt/components/sku-picker-drawer'
import type { PhysicalVariantOption } from '../../../modules/stock-receipt/types'

export const Route = createFileRoute('/admin/stock-issues/$issueId')({
  staticData: {
    crumbs: ['Quản lý xuất kho', 'Yêu cầu xuất kho', 'Chi tiết'],
  },
  head: () => ({ meta: [{ title: 'Chi tiết yêu cầu xuất kho | UniBook' }] }),
  component: StockIssueDetailPage,
})

function StockIssueDetailPage() {
  const { issueId } = Route.useParams()
  const query = useQuery(stockIssueDetailQuery(issueId))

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
        <Link to="/admin/stock-issues">
          <Button icon={<ArrowLeftOutlined />}>Quay lại danh sách</Button>
        </Link>
        <QueryErrorState
          error={query.error}
          subject="chi tiết yêu cầu xuất kho"
          onRetry={() => query.refetch()}
        />
      </div>
    )

  return <IssueDetailView issue={query.data} />
}

function IssueDetailView({ issue }: { issue: StockIssueDetail }) {
  const { message } = App.useApp()
  const user = useCurrentUser()
  const canManage = permissions.manageStockIssues(user)

  const submitMut = useSubmitStockIssue(issue.id)
  const updateMut = useUpdateStockIssue(issue.id)
  const reviewMut = useReviewStockIssue(issue.id)
  const cancelMut = useCancelStockIssue(issue.id)
  const closeMut = useCloseStockIssue(issue.id)
  const createBatchMut = useCreateIssueBatch(issue.id)
  const completeBatchMut = useCompleteIssueBatch(issue.id)

  const [submitOpen, setSubmitOpen] = useState(false)
  const [approveOpen, setApproveOpen] = useState(false)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [closeOpen, setCloseOpen] = useState(false)
  const [createBatchOpen, setCreateBatchOpen] = useState(false)
  const [completingBatch, setCompletingBatch] =
    useState<StockIssueBatch | null>(null)

  const [approveForm] = Form.useForm<{ note?: string }>()
  const [rejectForm] = Form.useForm<{ note: string }>()
  const [cancelForm] = Form.useForm<{ reason: string }>()
  const [closeForm] = Form.useForm<{ reason: string }>()
  const [editForm] = Form.useForm<{
    recipient?: string
    purpose?: string
    disposal_reason?: string
    note?: string
  }>()

  const [editing, setEditing] = useState(false)
  const [skuDrawerOpen, setSkuDrawerOpen] = useState(false)
  const [draftLines, setDraftLines] = useState<
    {
      variant_id: string
      sku: string
      product_title: string
      product_slug: string
      format: string
      available_stock: number
      requested_qty: number
      note: string
    }[]
  >([])

  const [batchQtys, setBatchQtys] = useState<Record<string, number>>({})
  const [batchNote, setBatchNote] = useState('')
  const [completeQtys, setCompleteQtys] = useState<Record<string, number>>({})
  const [completeNote, setCompleteNote] = useState('')

  const availableForBatch = issue.items
    .map((item) => ({
      ...item,
      available: Math.max(0, item.remaining_qty - item.in_progress_qty),
    }))
    .filter((i) => i.available > 0)

  useEffect(() => {
    if (createBatchOpen) {
      const init: Record<string, number> = {}
      for (const i of availableForBatch) init[i.id] = i.available
      setBatchQtys(init)
      setBatchNote('')
      createBatchMut.reset()
    }
  }, [createBatchOpen])

  useEffect(() => {
    if (completingBatch) {
      const init: Record<string, number> = {}
      for (const i of completingBatch.items) init[i.id] = i.planned_qty
      setCompleteQtys(init)
      setCompleteNote(completingBatch.note ?? '')
      completeBatchMut.reset()
    }
  }, [completingBatch?.id])

  const { summary } = issue
  const showApprovedMetrics = [
    'APPROVED',
    'PARTIAL',
    'COMPLETED',
    'CLOSED',
  ].includes(issue.status)

  const progressPct =
    summary.total_approved > 0
      ? Math.min(
          100,
          Math.round((summary.total_issued / summary.total_approved) * 100),
        )
      : 0

  const canEdit = canManage && issue.status === 'DRAFT'
  const canSubmit = canManage && issue.status === 'DRAFT' && !editing

  function startEdit() {
    editForm.setFieldsValue({
      recipient: issue.recipient ?? '',
      purpose: issue.purpose ?? '',
      disposal_reason: issue.disposal_reason ?? '',
      note: issue.note ?? '',
    })
    setDraftLines(
      issue.items.map((item) => ({
        variant_id: item.variant_id,
        sku: item.sku,
        product_title: item.product_title,
        product_slug: item.product_slug,
        format: item.format,
        available_stock: item.available_stock,
        requested_qty: item.requested_qty,
        note: item.note ?? '',
      })),
    )
    updateMut.reset()
    setEditing(true)
  }

  function addDraftVariant(v: PhysicalVariantOption) {
    setDraftLines((prev) => [
      ...prev,
      {
        variant_id: v.variant_id,
        sku: v.sku,
        product_title: v.product_title,
        product_slug: v.product_slug,
        format: v.format,
        available_stock: 0,
        requested_qty: 10,
        note: '',
      },
    ])
  }

  async function saveEdit() {
    if (draftLines.length === 0) {
      message.error('Yêu cầu xuất kho cần có ít nhất một dòng SKU.')
      return
    }
    const vals = await editForm.validateFields()
    try {
      await updateMut.mutateAsync({
        version: issue.version,
        recipient:
          issue.issue_type === 'INTERNAL_ALLOCATION'
            ? vals.recipient?.trim() || null
            : undefined,
        purpose:
          issue.issue_type === 'INTERNAL_ALLOCATION'
            ? vals.purpose?.trim() || null
            : undefined,
        disposal_reason:
          issue.issue_type === 'DAMAGED_GOODS_DISPOSAL'
            ? vals.disposal_reason?.trim() || null
            : undefined,
        note: vals.note?.trim() || null,
        items: draftLines.map((l) => ({
          variant_id: l.variant_id,
          requested_qty: l.requested_qty,
          note: l.note.trim() || null,
        })),
      })
      message.success('Đã lưu thay đổi bản nháp.')
      setEditing(false)
    } catch (error) {
      message.error(
        isApiError(error) ? error.message : 'Không thể lưu thay đổi.',
      )
    }
  }
  const canOperate = canManage && canOperateWarehouse(user, issue.warehouse_id)
  const canReview =
    permissions.approveStockIssues(user, issue.warehouse_id) &&
    issue.status === 'PENDING_APPROVAL' &&
    user.id !== issue.created_by &&
    user.id !== issue.submitted_by
  const canCancel =
    canOperate &&
    ['DRAFT', 'PENDING_APPROVAL', 'APPROVED'].includes(issue.status) &&
    issue.batches.length === 0
  const hasOpenBatches = issue.batches.some((b) =>
    ['DRAFT', 'PENDING_REVIEW', 'APPROVED'].includes(b.status),
  )
  const canCreateBatch =
    canOperate &&
    (issue.status === 'APPROVED' || issue.status === 'PARTIAL') &&
    availableForBatch.length > 0
  const canCloseRemaining =
    canOperate &&
    issue.status === 'PARTIAL' &&
    !hasOpenBatches &&
    summary.total_remaining > 0

  const skuColumns: TableProps<StockIssueItem>['columns'] = [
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
      title: 'Tồn khả dụng',
      dataIndex: 'available_stock',
      align: 'right',
      width: 120,
      render: (v: number, r) => (
        <Link
          to="/admin/inventory/$warehouseId/$variantId"
          params={{ warehouseId: issue.warehouse_id, variantId: r.variant_id }}
          className="font-semibold text-[#0F172A] tabular-nums hover:text-[#006A63] hover:underline"
        >
          {v}
        </Link>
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
      title: 'Đã xuất',
      dataIndex: 'issued_qty',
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

  const batchColumns: TableProps<StockIssueBatch>['columns'] = [
    {
      title: 'Mã lô xuất',
      dataIndex: 'batch_code',
      width: 160,
      render: (code: string, b) => (
        <Link
          to="/admin/stock-issues/$issueId/batches/$batchId"
          params={{ issueId: issue.id, batchId: b.id }}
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
      title: 'Thực xuất',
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
      render: (st: StockIssueBatch['status']) => <BatchStatusTag status={st} />,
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
            to="/admin/stock-issues/$issueId/batches/$batchId"
            params={{ issueId: issue.id, batchId: b.id }}
          >
            <Button size="small">Chi tiết</Button>
          </Link>
          {canManage && (b.status === 'DRAFT' || b.status === 'APPROVED') && (
            <Button
              size="small"
              type="primary"
              icon={<ExportOutlined />}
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

  const movementColumns: TableProps<StockIssueMovement>['columns'] = [
    {
      title: 'Mã biến động',
      dataIndex: 'id',
      width: 125,
      render: (id: string) => (
        <Link
          to="/admin/stock-movements"
          search={{
            warehouse_id: Number(issue.warehouse_id),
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
      title: 'Mã lô xuất',
      dataIndex: 'batch_code',
      width: 155,
      render: (code: string, m) => (
        <Link
          to="/admin/stock-issues/$issueId/batches/$batchId"
          params={{ issueId: issue.id, batchId: m.batch_id }}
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
              warehouseId: issue.warehouse_id,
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
      width: 200,
      render: () => (
        <span className="text-xs text-[#0F172A]">
          {issue.warehouse_code} – {issue.warehouse_name}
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
            Tạo yêu cầu xuất kho
          </div>
          <div className="text-xs text-[#475569]">
            {issue.created_by_name} • {formatDate(issue.created_at)}
          </div>
        </div>
      ),
    },
    ...(issue.submitted_at
      ? [
          {
            color: 'orange',
            children: (
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">
                  Gửi duyệt yêu cầu
                </div>
                <div className="text-xs text-[#475569]">
                  {issue.submitted_by_name} • {formatDate(issue.submitted_at)}
                </div>
              </div>
            ),
          },
        ]
      : []),
    ...(issue.reviewed_at
      ? [
          {
            color: issue.review_decision === 'APPROVED' ? 'green' : 'red',
            children: (
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">
                  {issue.review_decision === 'APPROVED'
                    ? 'Phê duyệt yêu cầu'
                    : 'Từ chối yêu cầu'}
                </div>
                <div className="text-xs text-[#475569]">
                  {issue.reviewed_by_name} • {formatDate(issue.reviewed_at)}
                </div>
                {issue.review_note && (
                  <div className="mt-1 text-xs text-[#334155]">
                    Ghi chú: {issue.review_note}
                  </div>
                )}
              </div>
            ),
          },
        ]
      : []),
    ...(issue.completed_at
      ? [
          {
            color: 'green',
            children: (
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">
                  Hoàn thành xuất kho
                </div>
                <div className="text-xs text-[#475569]">
                  {formatDate(issue.completed_at)}
                </div>
              </div>
            ),
          },
        ]
      : []),
    ...(issue.closed_at
      ? [
          {
            color: 'gray',
            children: (
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">
                  Đóng phần còn lại
                </div>
                <div className="text-xs text-[#475569]">
                  {issue.closed_by_name} • {formatDate(issue.closed_at)}
                </div>
                {issue.closure_reason && (
                  <div className="mt-1 text-xs text-[#334155]">
                    Lý do: {issue.closure_reason}
                  </div>
                )}
              </div>
            ),
          },
        ]
      : []),
    ...(issue.cancelled_at
      ? [
          {
            color: 'red',
            children: (
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">
                  Hủy yêu cầu xuất kho
                </div>
                <div className="text-xs text-[#475569]">
                  {issue.cancelled_by_name} • {formatDate(issue.cancelled_at)}
                </div>
                {issue.cancellation_reason && (
                  <div className="mt-1 text-xs text-[#334155]">
                    Lý do: {issue.cancellation_reason}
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
          <Link to="/admin/stock-issues">
            <Button
              icon={<ArrowLeftOutlined />}
              aria-label="Quay lại danh sách yêu cầu xuất kho"
              className="mt-0.5 shrink-0"
            />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                Chi tiết yêu cầu xuất kho
              </h1>
              <span className="mono inline-flex items-center rounded-md border border-[#E2E8F0] bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-[#1E293B]">
                {issue.issue_code}
              </span>
              <IssueStatusTag status={issue.status} />
            </div>
            <p className="mt-1 text-sm text-[#475569]">
              Theo dõi thông tin yêu cầu, tiến độ xuất theo SKU, danh sách lô
              xuất và biến động kho.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {editing ? (
            <>
              <Button
                onClick={() => setEditing(false)}
                disabled={updateMut.isPending}
              >
                Hủy bỏ
              </Button>
              <Button
                type="primary"
                icon={<SaveOutlined />}
                onClick={saveEdit}
                loading={updateMut.isPending}
              >
                Lưu thay đổi
              </Button>
            </>
          ) : (
            <>
              <Link to="/admin/stock-issues">
                <Button icon={<ArrowLeftOutlined />}>Quay lại danh sách</Button>
              </Link>
              {issue.issue_type === 'INTERNAL_TRANSFER' && (
                <Link
                  to="/admin/stock-issues/$issueId/tracking"
                  params={{ issueId: issue.id }}
                >
                  <Button icon={<SwapOutlined />}>Theo dõi chuyển kho</Button>
                </Link>
              )}
              {canEdit && (
                <Button icon={<EditOutlined />} onClick={startEdit}>
                  Chỉnh sửa
                </Button>
              )}
              {canCancel && (
                <Button
                  danger
                  icon={<StopOutlined />}
                  onClick={() => setCancelOpen(true)}
                >
                  Hủy yêu cầu
                </Button>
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
                  <Button
                    danger
                    icon={<CloseCircleOutlined />}
                    onClick={() => setRejectOpen(true)}
                  >
                    Từ chối
                  </Button>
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
              {canCreateBatch && (
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  className="!bg-[#006A63] hover:!bg-[#00554f]"
                  onClick={() => setCreateBatchOpen(true)}
                >
                  Tạo lô xuất
                </Button>
              )}
              {canCloseRemaining && (
                <Button
                  icon={<LockOutlined />}
                  onClick={() => setCloseOpen(true)}
                >
                  Đóng phần còn lại
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Banners */}
      {issue.status === 'REJECTED' && issue.review_note && (
        <Alert
          type="error"
          showIcon
          message="Yêu cầu đã bị từ chối"
          description={issue.review_note}
        />
      )}
      {issue.status === 'CANCELLED' && issue.cancellation_reason && (
        <Alert
          type="warning"
          showIcon
          message="Yêu cầu đã bị hủy"
          description={issue.cancellation_reason}
        />
      )}
      {issue.status === 'CLOSED' && issue.closure_reason && (
        <Alert
          type="info"
          showIcon
          message="Đã đóng phần số lượng còn lại"
          description={issue.closure_reason}
        />
      )}

      {/* General Info */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between border-b border-[#E2E8F0] pb-3">
          <h2 className="text-base font-bold text-[#0F172A]">
            Thông tin chung
          </h2>
          {!editing && (
            <span className="text-xs text-[#475569]">
              Thông tin yêu cầu ở chế độ chỉ đọc.
            </span>
          )}
        </div>

        {editing ? (
          <Form form={editForm} layout="vertical">
            <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
              {issue.issue_type === 'INTERNAL_ALLOCATION' && (
                <>
                  <Form.Item
                    name="recipient"
                    label="Người nhận"
                    rules={[
                      {
                        required: true,
                        whitespace: true,
                        message: 'Vui lòng nhập người nhận.',
                      },
                    ]}
                  >
                    <Input maxLength={255} />
                  </Form.Item>
                  <Form.Item
                    name="purpose"
                    label="Mục đích"
                    rules={[
                      {
                        required: true,
                        whitespace: true,
                        message: 'Vui lòng nhập mục đích xuất.',
                      },
                    ]}
                  >
                    <Input maxLength={1000} />
                  </Form.Item>
                </>
              )}
              {issue.issue_type === 'DAMAGED_GOODS_DISPOSAL' && (
                <Form.Item
                  name="disposal_reason"
                  label="Lý do xuất hủy"
                  className="sm:col-span-2"
                  rules={[
                    {
                      required: true,
                      whitespace: true,
                      message: 'Vui lòng nhập lý do xuất hủy.',
                    },
                  ]}
                >
                  <Input maxLength={1000} />
                </Form.Item>
              )}
              <Form.Item
                name="note"
                label="Ghi chú"
                className="sm:col-span-2 !mb-0"
              >
                <Input.TextArea rows={2} maxLength={2000} />
              </Form.Item>
            </div>
          </Form>
        ) : (
          <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="text-xs text-[#475569]">Mã yêu cầu</div>
              <div className="mono mt-1 font-semibold text-[#0F172A]">
                {issue.issue_code}
              </div>
            </div>

            <div>
              <div className="text-xs text-[#475569]">Loại xuất kho</div>
              <div className="mt-1 font-semibold text-[#0F172A]">
                {ISSUE_TYPE_LABELS[issue.issue_type]}
              </div>
            </div>

            <div>
              <div className="text-xs text-[#475569]">Kho xuất</div>
              <Link
                to="/admin/warehouses/$warehouseId"
                params={{ warehouseId: issue.warehouse_id }}
                className="mt-1 block font-semibold text-[#006A63] hover:underline"
              >
                {issue.warehouse_code} – {issue.warehouse_name}
              </Link>
            </div>

            {issue.issue_type === 'INTERNAL_TRANSFER' && (
              <>
                <div>
                  <div className="text-xs text-[#475569]">Kho đích</div>
                  {issue.destination_warehouse_id ? (
                    <Link
                      to="/admin/warehouses/$warehouseId"
                      params={{ warehouseId: issue.destination_warehouse_id }}
                      className="mt-1 block font-semibold text-[#006A63] hover:underline"
                    >
                      {issue.destination_warehouse_code} –{' '}
                      {issue.destination_warehouse_name}
                    </Link>
                  ) : (
                    <div className="mt-1 text-[#475569]">—</div>
                  )}
                </div>
                {issue.linked_receipt && (
                  <div>
                    <div className="text-xs text-[#475569]">
                      Yêu cầu nhập kho liên kết
                    </div>
                    <Link
                      to="/admin/stock-receipts/$receiptId"
                      params={{ receiptId: issue.linked_receipt.id }}
                      className="mono mt-1 block font-semibold text-[#006A63] hover:underline"
                    >
                      {issue.linked_receipt.receipt_code}
                    </Link>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-[#334155] tabular-nums">
                        Kho đích đã nhận:{' '}
                        {issue.linked_receipt.total_received ?? 0}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 font-semibold tabular-nums ${
                          (issue.summary.in_transit ?? 0) > 0
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        Đang vận chuyển: {issue.summary.in_transit ?? 0} cuốn
                      </span>
                    </div>
                  </div>
                )}
              </>
            )}

            {issue.issue_type === 'INTERNAL_ALLOCATION' && (
              <>
                <div>
                  <div className="text-xs text-[#475569]">Người nhận</div>
                  <div className="mt-1 font-semibold text-[#0F172A]">
                    {issue.recipient || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#475569]">Mục đích</div>
                  <div className="mt-1 text-[#0F172A]">
                    {issue.purpose || '—'}
                  </div>
                </div>
              </>
            )}

            {issue.issue_type === 'DAMAGED_GOODS_DISPOSAL' && (
              <div>
                <div className="text-xs text-[#475569]">Lý do xuất hủy</div>
                <div className="mt-1 font-medium text-red-700">
                  {issue.disposal_reason || '—'}
                </div>
              </div>
            )}

            <div>
              <div className="text-xs text-[#475569]">Người lập</div>
              <div className="mt-1 font-semibold text-[#0F172A]">
                {issue.created_by_name}
              </div>
            </div>

            <div>
              <div className="text-xs text-[#475569]">Ngày tạo</div>
              <div className="mt-1 font-semibold text-[#0F172A] tabular-nums">
                {formatDate(issue.created_at)}
              </div>
            </div>

            <div>
              <div className="text-xs text-[#475569]">Cập nhật lần cuối</div>
              <div className="mt-1 font-semibold text-[#0F172A] tabular-nums">
                {formatDate(issue.updated_at)}
              </div>
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <div className="text-xs text-[#475569]">Ghi chú</div>
              <div className="mt-1 text-[#334155]">{issue.note || '—'}</div>
            </div>
          </div>
        )}
      </section>

      {/* KPIs + Progress */}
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
            <div className="text-xs text-[#475569]">Tổng số lượng đã xuất</div>
            <div className="mt-1.5 text-2xl font-bold text-[#006A63] tabular-nums">
              {summary.total_issued}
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
                Tiến độ thực xuất
              </span>
              <span className="font-semibold text-[#006A63] tabular-nums">
                {summary.total_issued} / {summary.total_approved} ({progressPct}
                %)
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

      {/* 4 Tabs */}
      <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white px-5 pb-5 pt-2 shadow-sm">
        <Tabs
          defaultActiveKey="sku"
          items={[
            {
              key: 'sku',
              label: 'Chi tiết SKU',
              children: (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#0F172A]">
                        Danh sách SKU yêu cầu xuất
                      </h3>
                      <p className="mt-0.5 text-xs text-[#475569]">
                        Tồn khả dụng là số liệu tham chiếu tại kho xuất (không
                        giữ chỗ trước khi hoàn thành lô).
                      </p>
                    </div>
                    {editing && (
                      <Button
                        type="primary"
                        size="small"
                        icon={<PlusOutlined />}
                        onClick={() => setSkuDrawerOpen(true)}
                      >
                        Chọn SKU vật lý
                      </Button>
                    )}
                  </div>
                  {editing ? (
                    <Table
                      rowKey="variant_id"
                      dataSource={draftLines}
                      pagination={false}
                      columns={[
                        {
                          title: 'SKU & Ấn phẩm',
                          key: 'sku',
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
                          title: 'Định dạng',
                          dataIndex: 'format',
                          width: 110,
                          render: (f: string) => (
                            <span className="text-xs text-[#475569]">
                              {FORMAT_LABELS[f] ?? f}
                            </span>
                          ),
                        },
                        {
                          title: 'Yêu cầu',
                          dataIndex: 'requested_qty',
                          width: 140,
                          render: (qty: number, r) => (
                            <InputNumber
                              min={1}
                              precision={0}
                              value={qty}
                              onChange={(v) =>
                                setDraftLines((prev) =>
                                  prev.map((l) =>
                                    l.variant_id === r.variant_id
                                      ? { ...l, requested_qty: Number(v ?? 1) }
                                      : l,
                                  ),
                                )
                              }
                            />
                          ),
                        },
                        {
                          title: 'Ghi chú',
                          dataIndex: 'note',
                          render: (n: string, r) => (
                            <Input
                              value={n}
                              onChange={(e) =>
                                setDraftLines((prev) =>
                                  prev.map((l) =>
                                    l.variant_id === r.variant_id
                                      ? { ...l, note: e.target.value }
                                      : l,
                                  ),
                                )
                              }
                              maxLength={500}
                            />
                          ),
                        },
                        {
                          title: '',
                          key: 'remove',
                          width: 56,
                          align: 'right',
                          render: (_, r) => (
                            <Button
                              type="text"
                              danger
                              icon={<DeleteOutlined />}
                              onClick={() =>
                                setDraftLines((prev) =>
                                  prev.filter(
                                    (l) => l.variant_id !== r.variant_id,
                                  ),
                                )
                              }
                            />
                          ),
                        },
                      ]}
                    />
                  ) : (
                    <Table<StockIssueItem>
                      rowKey="id"
                      columns={skuColumns}
                      dataSource={issue.items}
                      pagination={false}
                      scroll={{ x: 1100 }}
                    />
                  )}
                </div>
              ),
            },
            {
              key: 'batches',
              label: `Danh sách lô xuất (${issue.batches.length})`,
              children: (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#0F172A]">
                        Danh sách lô xuất thuộc yêu cầu
                      </h3>
                      <p className="mt-0.5 text-xs text-[#475569]">
                        Tạo lô xuất theo từng đợt soạn hàng và xác nhận hoàn tất
                        để trừ tồn kho.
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
                        Tạo lô xuất
                      </Button>
                    )}
                  </div>
                  <Table<StockIssueBatch>
                    rowKey="id"
                    columns={batchColumns}
                    dataSource={issue.batches}
                    pagination={false}
                    scroll={{ x: 960 }}
                    locale={{
                      emptyText: (
                        <Empty description="Chưa có lô xuất nào được tạo cho yêu cầu này." />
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
              label: `Biến động kho (${issue.movements.length})`,
              children: (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#0F172A]">
                        Biến động kho phát sinh
                      </h3>
                      <p className="mt-0.5 text-xs text-[#475569]">
                        Chỉ hiển thị biến động trừ tồn kho được ghi nhận từ các
                        lô xuất đã hoàn thành.
                      </p>
                    </div>
                    <Link
                      to="/admin/stock-movements"
                      search={{
                        warehouse_id: Number(issue.warehouse_id),
                        movement_type: 'ISSUE',
                      }}
                    >
                      <Button size="small" icon={<HistoryOutlined />}>
                        Xem toàn bộ biến động kho
                      </Button>
                    </Link>
                  </div>
                  <Table<StockIssueMovement>
                    rowKey="id"
                    columns={movementColumns}
                    dataSource={issue.movements}
                    pagination={false}
                    scroll={{ x: 1220 }}
                    locale={{
                      emptyText: (
                        <Empty description="Chưa phát sinh biến động kho (biến động chỉ được tạo khi hoàn thành lô xuất)." />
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
      <Modal
        open={submitOpen}
        onCancel={() => {
          submitMut.reset()
          setSubmitOpen(false)
        }}
        title="Gửi duyệt yêu cầu xuất kho"
        okText="Xác nhận gửi duyệt"
        cancelText="Hủy bỏ"
        okButtonProps={{ loading: submitMut.isPending }}
        onOk={async () => {
          try {
            await submitMut.mutateAsync(issue.version)
            message.success(`Đã gửi duyệt yêu cầu ${issue.issue_code}.`)
            setSubmitOpen(false)
          } catch {
            // shown in Alert
          }
        }}
        destroyOnHidden
      >
        {submitMut.error && (
          <Alert
            type="error"
            showIcon
            className="mb-4"
            message={
              isApiError(submitMut.error)
                ? submitMut.error.message
                : 'Không thể gửi duyệt.'
            }
          />
        )}
        <p className="text-sm text-[#475569]">
          Xác nhận gửi duyệt yêu cầu{' '}
          <strong className="mono text-[#0F172A]">{issue.issue_code}</strong>?
        </p>
      </Modal>

      <Modal
        open={approveOpen}
        onCancel={() => {
          approveForm.resetFields()
          reviewMut.reset()
          setApproveOpen(false)
        }}
        title="Phê duyệt yêu cầu xuất kho"
        okText="Phê duyệt"
        cancelText="Hủy bỏ"
        okButtonProps={{
          loading: reviewMut.isPending,
          className: '!bg-[#006A63] hover:!bg-[#00554f]',
        }}
        onOk={async () => {
          const { note } = await approveForm.validateFields()
          try {
            const updated = await reviewMut.mutateAsync({
              version: issue.version,
              decision: 'APPROVED',
              note: note?.trim() || null,
            })
            if (
              issue.issue_type === 'INTERNAL_TRANSFER' &&
              updated.linked_receipt
            ) {
              message.success(
                `Đã phê duyệt ${issue.issue_code} và tự động gửi yêu cầu nhập kho ${updated.linked_receipt.receipt_code} (Chờ duyệt) sang kho đích. Các lô nhập sẽ tự động đồng bộ theo từng lô xuất hoàn thành.`,
              )
            } else {
              message.success(`Đã phê duyệt yêu cầu ${issue.issue_code}.`)
            }
            approveForm.resetFields()
            setApproveOpen(false)
          } catch {
            // shown in Alert
          }
        }}
        destroyOnHidden
      >
        {issue.issue_type === 'INTERNAL_TRANSFER' && (
          <Alert
            type="info"
            showIcon
            className="mb-4"
            message="Tự động tạo yêu cầu nhập kho cho kho đích"
            description="Sau khi phê duyệt, hệ thống sẽ tự động gửi 1 yêu cầu nhập kho nội bộ ở trạng thái Chờ duyệt sang kho đích. Mỗi khi kho xuất hoàn thành một lô xuất, hệ thống sẽ tự động tạo lô nhập tương ứng với số lượng thực xuất cho kho đích."
          />
        )}
        {reviewMut.error && (
          <Alert
            type="error"
            showIcon
            className="mb-4"
            message={
              isApiError(reviewMut.error)
                ? reviewMut.error.message
                : 'Không thể phê duyệt.'
            }
          />
        )}
        <Form form={approveForm} layout="vertical">
          <Form.Item
            name="note"
            label="Ghi chú phê duyệt (không bắt buộc)"
            className="!mb-0"
          >
            <Input.TextArea rows={2} maxLength={1000} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={rejectOpen}
        onCancel={() => {
          rejectForm.resetFields()
          reviewMut.reset()
          setRejectOpen(false)
        }}
        title="Từ chối yêu cầu xuất kho"
        okText="Xác nhận từ chối"
        cancelText="Hủy bỏ"
        okButtonProps={{ danger: true, loading: reviewMut.isPending }}
        onOk={async () => {
          const { note } = await rejectForm.validateFields()
          try {
            await reviewMut.mutateAsync({
              version: issue.version,
              decision: 'REJECTED',
              note: note.trim(),
            })
            message.success(`Đã từ chối yêu cầu ${issue.issue_code}.`)
            rejectForm.resetFields()
            setRejectOpen(false)
          } catch {
            // shown in Alert
          }
        }}
        destroyOnHidden
      >
        {reviewMut.error && (
          <Alert
            type="error"
            showIcon
            className="mb-4"
            message={
              isApiError(reviewMut.error)
                ? reviewMut.error.message
                : 'Không thể từ chối.'
            }
          />
        )}
        <Form form={rejectForm} layout="vertical">
          <Form.Item
            name="note"
            label="Lý do từ chối"
            className="!mb-0"
            rules={[
              {
                required: true,
                whitespace: true,
                message: 'Vui lòng nhập lý do từ chối.',
              },
            ]}
          >
            <Input.TextArea rows={3} maxLength={1000} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={cancelOpen}
        onCancel={() => {
          cancelForm.resetFields()
          cancelMut.reset()
          setCancelOpen(false)
        }}
        title="Hủy yêu cầu xuất kho"
        okText="Xác nhận hủy"
        cancelText="Đóng"
        okButtonProps={{ danger: true, loading: cancelMut.isPending }}
        onOk={async () => {
          const { reason } = await cancelForm.validateFields()
          try {
            await cancelMut.mutateAsync({
              version: issue.version,
              reason: reason.trim(),
            })
            message.success(`Đã hủy yêu cầu ${issue.issue_code}.`)
            cancelForm.resetFields()
            setCancelOpen(false)
          } catch {
            // shown in Alert
          }
        }}
        destroyOnHidden
      >
        {cancelMut.error && (
          <Alert
            type="error"
            showIcon
            className="mb-4"
            message={
              isApiError(cancelMut.error)
                ? cancelMut.error.message
                : 'Không thể hủy yêu cầu.'
            }
          />
        )}
        <Form form={cancelForm} layout="vertical">
          <Form.Item
            name="reason"
            label="Lý do hủy"
            className="!mb-0"
            rules={[
              {
                required: true,
                whitespace: true,
                message: 'Vui lòng nhập lý do hủy.',
              },
            ]}
          >
            <Input.TextArea rows={3} maxLength={1000} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={closeOpen}
        onCancel={() => {
          closeForm.resetFields()
          closeMut.reset()
          setCloseOpen(false)
        }}
        title="Đóng phần còn lại của yêu cầu"
        okText="Xác nhận đóng"
        cancelText="Hủy bỏ"
        okButtonProps={{ loading: closeMut.isPending }}
        onOk={async () => {
          const { reason } = await closeForm.validateFields()
          try {
            await closeMut.mutateAsync({
              version: issue.version,
              reason: reason.trim(),
            })
            message.success(`Đã đóng phần còn lại của ${issue.issue_code}.`)
            closeForm.resetFields()
            setCloseOpen(false)
          } catch {
            // shown in Alert
          }
        }}
        destroyOnHidden
      >
        {closeMut.error && (
          <Alert
            type="error"
            showIcon
            className="mb-4"
            message={
              isApiError(closeMut.error)
                ? closeMut.error.message
                : 'Không thể đóng phần còn lại.'
            }
          />
        )}
        <Form form={closeForm} layout="vertical">
          <Form.Item
            name="reason"
            label="Lý do đóng phần còn lại"
            className="!mb-0"
            rules={[
              {
                required: true,
                whitespace: true,
                message: 'Vui lòng nhập lý do đóng.',
              },
            ]}
          >
            <Input.TextArea rows={3} maxLength={1000} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={createBatchOpen}
        onCancel={() => setCreateBatchOpen(false)}
        title="Tạo lô xuất mới"
        okText="Tạo lô xuất"
        cancelText="Hủy bỏ"
        width={620}
        okButtonProps={{
          loading: createBatchMut.isPending,
          disabled: availableForBatch.length === 0,
          className: '!bg-[#006A63] hover:!bg-[#00554f]',
        }}
        onOk={async () => {
          const items = availableForBatch
            .map((i) => ({
              issue_item_id: i.id,
              planned_qty: batchQtys[i.id] ?? 0,
              note: null,
            }))
            .filter((x) => x.planned_qty > 0)
          if (items.length === 0) return
          try {
            await createBatchMut.mutateAsync({
              note: batchNote.trim() || null,
              items,
            })
            message.success('Đã tạo lô xuất mới.')
            setCreateBatchOpen(false)
          } catch {
            // shown in Alert
          }
        }}
        destroyOnHidden
      >
        {createBatchMut.error && (
          <Alert
            type="error"
            showIcon
            className="mb-4"
            message={
              isApiError(createBatchMut.error)
                ? createBatchMut.error.message
                : 'Không thể tạo lô xuất.'
            }
          />
        )}
        <div className="space-y-3">
          {availableForBatch.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-slate-50/70 p-3"
            >
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-[#0F172A]">
                  {item.product_title}
                </div>
                <div className="text-xs text-[#475569]">
                  <span className="mono">{item.sku}</span> • Khả dụng:{' '}
                  <strong className="text-orange-700">{item.available}</strong>
                </div>
              </div>
              <InputNumber
                min={0}
                max={item.available}
                precision={0}
                value={batchQtys[item.id] ?? 0}
                onChange={(v) =>
                  setBatchQtys((prev) => ({
                    ...prev,
                    [item.id]: Number(v ?? 0),
                  }))
                }
                className="w-28"
              />
            </div>
          ))}
          <Input.TextArea
            rows={2}
            value={batchNote}
            onChange={(e) => setBatchNote(e.target.value)}
            placeholder="Ghi chú lô xuất (không bắt buộc)..."
            maxLength={1000}
          />
        </div>
      </Modal>

      <Modal
        open={Boolean(completingBatch)}
        onCancel={() => setCompletingBatch(null)}
        title={
          completingBatch
            ? `Hoàn tất xuất kho – ${completingBatch.batch_code}`
            : 'Hoàn tất xuất kho'
        }
        okText="Xác nhận xuất & trừ tồn kho"
        cancelText="Hủy bỏ"
        width={620}
        okButtonProps={{
          loading: completeBatchMut.isPending,
          className: '!bg-[#006A63] hover:!bg-[#00554f]',
        }}
        onOk={async () => {
          if (!completingBatch) return
          try {
            await completeBatchMut.mutateAsync({
              batchId: completingBatch.id,
              version: completingBatch.version,
              note: completeNote.trim() || null,
              items: completingBatch.items.map((i) => ({
                batch_item_id: i.id,
                actual_qty: completeQtys[i.id] ?? 0,
                note: null,
              })),
            })
            message.success(
              `Đã hoàn tất lô xuất ${completingBatch.batch_code} và trừ tồn kho.`,
            )
            setCompletingBatch(null)
          } catch {
            // shown in Alert
          }
        }}
        destroyOnHidden
      >
        {completeBatchMut.error && (
          <Alert
            type="error"
            showIcon
            className="mb-4"
            message={
              isApiError(completeBatchMut.error)
                ? completeBatchMut.error.message
                : 'Không thể hoàn tất lô xuất.'
            }
          />
        )}
        {completingBatch && (
          <div className="space-y-3">
            {completingBatch.items.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-slate-50/70 p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[#0F172A]">
                    {item.product_title}
                  </div>
                  <div className="text-xs text-[#475569]">
                    <span className="mono">{item.sku}</span> • Kế hoạch:{' '}
                    <strong>{item.planned_qty}</strong>
                  </div>
                </div>
                <InputNumber
                  min={0}
                  max={item.planned_qty}
                  precision={0}
                  value={completeQtys[item.id] ?? 0}
                  onChange={(v) =>
                    setCompleteQtys((prev) => ({
                      ...prev,
                      [item.id]: Number(v ?? 0),
                    }))
                  }
                  className="w-28"
                />
              </div>
            ))}
            <Input.TextArea
              rows={2}
              value={completeNote}
              onChange={(e) => setCompleteNote(e.target.value)}
              placeholder="Ghi chú xuất kho..."
              maxLength={1000}
            />
          </div>
        )}
      </Modal>

      <SkuPickerDrawer
        open={skuDrawerOpen}
        selectedVariantIds={draftLines.map((l) => l.variant_id)}
        onSelect={addDraftVariant}
        onClose={() => setSkuDrawerOpen(false)}
      />
    </div>
  )
}
