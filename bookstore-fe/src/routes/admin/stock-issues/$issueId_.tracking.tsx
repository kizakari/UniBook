import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  Button,
  Skeleton,
  Table,
  Tabs,
  Tag,
  Timeline,
  Tooltip,
  type TableProps,
} from 'antd'
import {
  ArrowDownOutlined,
  ArrowLeftOutlined,
  ArrowRightOutlined,
  ExportOutlined,
  ImportOutlined,
  QuestionCircleOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import { ApiError } from '../../../lib/api/client'
import { formatDate } from '../../../lib/format'
import {
  permissions,
  useCurrentUser,
} from '../../../modules/admin/current-user'
import { QueryErrorState } from '../../../modules/admin/states'
import { IssueStatusTag } from '../../../modules/stock-issue/components/issue-status-tag'
import { transferTrackingQuery } from '../../../modules/stock-issue/queries'
import type {
  TransferReconciliationStatus,
  TransferTrackingDetail,
  TransferTrackingItem,
} from '../../../modules/stock-issue/types'
import {
  BatchStatusTag,
  ReceiptStatusTag,
} from '../../../modules/stock-receipt/components/receipt-status-tag'
import {
  FORMAT_LABELS,
  type BatchStatus,
  type ReceiptStatus,
} from '../../../modules/stock-receipt/types'

export const Route = createFileRoute('/admin/stock-issues/$issueId_/tracking')({
  staticData: {
    crumbs: ['Quản lý xuất kho', 'Yêu cầu xuất kho', 'Chi tiết chuyển kho'],
  },
  head: () => ({
    meta: [{ title: 'Chi tiết và theo dõi chuyển kho | UniBook' }],
  }),
  component: TransferTrackingPage,
})

const RECON_STATUS_META: Record<
  TransferReconciliationStatus,
  { label: string; color: string }
> = {
  NOT_ISSUED: { label: 'Chưa thực xuất', color: 'default' },
  IN_TRANSIT: { label: 'Đang chuyển', color: 'gold' },
  MATCHED: { label: 'Khớp đủ', color: 'green' },
  CLOSED_SHORTAGE: { label: 'Đã đóng thiếu', color: 'red' },
}

function TransferTrackingPage() {
  const { issueId } = Route.useParams()
  const user = useCurrentUser()
  const canView =
    permissions.viewStockIssues(user) || permissions.viewStockReceipts(user)

  const query = useQuery({
    ...transferTrackingQuery(issueId),
    enabled: canView,
  })

  if (!canView) {
    return (
      <QueryErrorState
        error={
          new ApiError(
            403,
            'FORBIDDEN',
            'Không có quyền xem theo dõi chuyển kho.',
          )
        }
        subject="chi tiết theo dõi chuyển kho"
      />
    )
  }

  if (query.isPending) {
    return (
      <div className="mx-auto w-full max-w-[1440px] space-y-5">
        <Skeleton active paragraph={{ rows: 2 }} />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton active paragraph={{ rows: 4 }} />
          <Skeleton active paragraph={{ rows: 4 }} />
        </div>
        <Skeleton active paragraph={{ rows: 6 }} />
      </div>
    )
  }

  if (query.isError || !query.data) {
    return (
      <QueryErrorState
        error={query.error}
        subject="chi tiết theo dõi chuyển kho"
        onRetry={() => void query.refetch()}
      />
    )
  }

  return (
    <TransferTrackingView
      data={query.data}
      isFetching={query.isFetching}
      onReload={() => void query.refetch()}
    />
  )
}

function TransferTrackingView({
  data,
  isFetching,
  onReload,
}: {
  data: TransferTrackingDetail
  isFetching: boolean
  onReload: () => void
}) {
  const router = useRouter()
  const { issue, receipt, summary, items } = data

  const issuedTotal = summary.total_issued
  const receivedPct =
    issuedTotal > 0
      ? Math.round((summary.total_received / issuedTotal) * 100)
      : 0
  const inTransitPct =
    issuedTotal > 0
      ? Math.round((summary.total_in_transit / issuedTotal) * 100)
      : 0
  const shortagePct =
    issuedTotal > 0 ? Math.max(0, 100 - receivedPct - inTransitPct) : 0

  const reconciliationColumns: TableProps<TransferTrackingItem>['columns'] = [
    {
      title: 'SKU',
      dataIndex: 'sku',
      width: 135,
      render: (sku: string) => (
        <span className="mono text-xs font-semibold text-[#0F172A]">{sku}</span>
      ),
    },
    {
      title: 'Tên ấn phẩm',
      dataIndex: 'product_title',
      width: 240,
      render: (title: string, r) => (
        <Link
          to="/products/$slug"
          params={{ slug: r.product_slug }}
          className="font-semibold text-[#006A63] hover:underline"
        >
          {title}
        </Link>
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
      title: 'SL yêu cầu',
      dataIndex: 'requested_qty',
      align: 'right',
      width: 105,
      render: (v: number) => (
        <span className="font-semibold text-[#0F172A] tabular-nums">{v}</span>
      ),
    },
    {
      title: 'SL được duyệt',
      dataIndex: 'approved_qty',
      align: 'right',
      width: 115,
      render: (v: number | null) => (
        <span className="text-[#475569] tabular-nums">{v ?? '—'}</span>
      ),
    },
    {
      title: 'Đã xuất',
      dataIndex: 'issued_qty',
      align: 'right',
      width: 95,
      render: (v: number) => (
        <span className="font-semibold text-[#0F172A] tabular-nums">{v}</span>
      ),
    },
    {
      title: 'Đã nhận',
      dataIndex: 'received_qty',
      align: 'right',
      width: 95,
      render: (v: number) => (
        <span className="font-semibold text-emerald-700 tabular-nums">{v}</span>
      ),
    },
    {
      title: 'Đang chuyển',
      dataIndex: 'in_transit_qty',
      align: 'right',
      width: 110,
      render: (v: number) => (
        <span className="font-semibold text-amber-700 tabular-nums">{v}</span>
      ),
    },
    {
      title: 'Thiếu hụt đã đóng',
      dataIndex: 'closed_shortage_qty',
      align: 'right',
      width: 135,
      render: (v: number) => (
        <span
          className={`font-semibold tabular-nums ${v > 0 ? 'text-rose-600' : 'text-[#475569]'}`}
        >
          {v}
        </span>
      ),
    },
    {
      title: 'Kết quả đối soát',
      dataIndex: 'reconciliation_status',
      width: 145,
      render: (status: TransferReconciliationStatus) => {
        const meta = RECON_STATUS_META[status]
        return <Tag color={meta.color}>{meta.label}</Tag>
      },
    },
  ]

  const timelineEvents: {
    at: string
    color: string
    title: string
    detail: string
  }[] = [
    {
      at: issue.created_at,
      color: 'blue',
      title: `Lập yêu cầu xuất chuyển kho ${issue.issue_code}`,
      detail: `${issue.created_by_name} • Kho nguồn: ${issue.warehouse_code}`,
    },
    ...(issue.submitted_at
      ? [
          {
            at: issue.submitted_at,
            color: 'gold',
            title: `Gửi duyệt yêu cầu xuất ${issue.issue_code}`,
            detail: issue.submitted_by_name ?? issue.created_by_name,
          },
        ]
      : []),
    ...(issue.reviewed_at
      ? [
          {
            at: issue.reviewed_at,
            color: issue.status === 'REJECTED' ? 'red' : 'green',
            title:
              issue.status === 'REJECTED'
                ? `Từ chối yêu cầu xuất ${issue.issue_code}`
                : `Phê duyệt yêu cầu xuất ${issue.issue_code}`,
            detail: issue.reviewed_by_name ?? '—',
          },
        ]
      : []),
    ...issue.batches
      .filter((b) => b.completed_at)
      .map((b) => ({
        at: b.completed_at!,
        color: 'green',
        title: `Hoàn tất lô xuất ${b.batch_code} (${b.total_actual} cuốn)`,
        detail: `Đã trừ tồn kho tại ${issue.warehouse_code}`,
      })),
    ...(receipt
      ? [
          {
            at: receipt.created_at,
            color: 'blue',
            title: `Khởi tạo yêu cầu nhập chuyển kho ${receipt.receipt_code}`,
            detail: `${receipt.created_by_name} • Kho đích: ${receipt.warehouse_code}`,
          },
          ...(receipt.reviewed_at
            ? [
                {
                  at: receipt.reviewed_at,
                  color: receipt.status === 'REJECTED' ? 'red' : 'green',
                  title:
                    receipt.status === 'REJECTED'
                      ? `Từ chối yêu cầu nhập ${receipt.receipt_code}`
                      : `Phê duyệt yêu cầu nhập ${receipt.receipt_code}`,
                  detail: receipt.reviewed_by_name ?? '—',
                },
              ]
            : []),
          ...receipt.batches
            .filter((b) => b.completed_at)
            .map((b) => ({
              at: b.completed_at!,
              color: 'green',
              title: `Hoàn tất lô nhập ${b.batch_code} (${b.total_actual} cuốn)`,
              detail: `Đã cộng tồn kho tại ${receipt.warehouse_code}`,
            })),
          ...(receipt.closed_at
            ? [
                {
                  at: receipt.closed_at,
                  color: 'red',
                  title: `Đóng phần còn lại tại kho đích (${receipt.receipt_code})`,
                  detail:
                    receipt.closure_reason || 'Ghi nhận thiếu hụt đối soát',
                },
              ]
            : []),
        ]
      : []),
  ].sort((a, b) => a.at.localeCompare(b.at))

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="flex min-w-0 items-start gap-3">
          <Button
            icon={<ArrowLeftOutlined />}
            aria-label="Quay lại"
            className="mt-0.5 shrink-0"
            onClick={() => router.history.back()}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                Chi tiết và theo dõi chuyển kho
              </h1>
              <span className="mono inline-flex items-center rounded-md border border-[#E2E8F0] bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-[#1E293B]">
                {issue.issue_code}
              </span>
              <IssueStatusTag status={issue.status} />
            </div>
            <p className="mt-1 text-sm text-[#475569]">
              Theo dõi tiến độ xuất – nhập và đối soát số lượng giữa kho nguồn
              và kho đích.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            icon={<ArrowLeftOutlined />}
            onClick={() => router.history.back()}
          >
            Quay lại
          </Button>
          <Button
            type="primary"
            icon={<ReloadOutlined />}
            loading={isFetching}
            onClick={onReload}
          >
            Tải lại
          </Button>
        </div>
      </div>

      {/* Transfer Overview: Kho nguồn -> Kho đích */}
      <section className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[1fr_auto_1fr]">
        {/* Source Warehouse Card */}
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#1E293B]">
                  <ExportOutlined />
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
                    Kho nguồn
                  </div>
                  <div className="text-sm font-bold text-[#0F172A]">
                    {issue.warehouse_code} – {issue.warehouse_name}
                  </div>
                </div>
              </div>
              <IssueStatusTag status={issue.status} />
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div>
                <div className="text-xs text-[#475569]">Mã yêu cầu xuất</div>
                <div className="mono mt-0.5 font-semibold text-[#0F172A]">
                  {issue.issue_code}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#475569]">Người lập</div>
                <div className="mt-0.5 font-semibold text-[#0F172A]">
                  {issue.created_by_name}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#475569]">Ngày tạo</div>
                <div className="mt-0.5 font-medium text-[#334155] tabular-nums">
                  {formatDate(issue.created_at)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#475569]">Cập nhật lần cuối</div>
                <div className="mt-0.5 font-medium text-[#334155] tabular-nums">
                  {formatDate(issue.updated_at)}
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end border-t border-[#E2E8F0] pt-3">
            <Link
              to="/admin/stock-issues/$issueId"
              params={{ issueId: issue.id }}
            >
              <Button icon={<ArrowRightOutlined />} iconPosition="end">
                Xem yêu cầu xuất
              </Button>
            </Link>
          </div>
        </div>

        {/* Connector Arrow */}
        <div className="flex items-center justify-center py-1 lg:py-0">
          <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#006A63] shadow-sm">
            <ArrowRightOutlined className="hidden lg:inline" />
            <ArrowDownOutlined className="lg:hidden" />
          </div>
        </div>

        {/* Destination Warehouse Card */}
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[#006A63]">
                  <ImportOutlined />
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
                    Kho đích
                  </div>
                  <div className="text-sm font-bold text-[#0F172A]">
                    {issue.destination_warehouse_code} –{' '}
                    {issue.destination_warehouse_name}
                  </div>
                </div>
              </div>
              {receipt ? (
                <ReceiptStatusTag status={receipt.status as ReceiptStatus} />
              ) : (
                <Tag>Chưa có chứng từ nhập</Tag>
              )}
            </div>

            {receipt ? (
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div>
                  <div className="text-xs text-[#475569]">Mã yêu cầu nhập</div>
                  <div className="mono mt-0.5 font-semibold text-[#0F172A]">
                    {receipt.receipt_code}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#475569]">Người lập</div>
                  <div className="mt-0.5 font-semibold text-[#0F172A]">
                    {receipt.created_by_name}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#475569]">Ngày tạo</div>
                  <div className="mt-0.5 font-medium text-[#334155] tabular-nums">
                    {formatDate(receipt.created_at)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#475569]">
                    Cập nhật lần cuối
                  </div>
                  <div className="mt-0.5 font-medium text-[#334155] tabular-nums">
                    {formatDate(receipt.updated_at)}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-slate-50/70 p-6 text-center">
                <div className="text-sm font-semibold text-[#0F172A]">
                  Chưa có yêu cầu nhập chuyển kho liên kết
                </div>
                <p className="mt-1 text-xs text-[#475569]">
                  Yêu cầu xuất nguồn chưa được duyệt hoặc chưa phát sinh yêu cầu
                  nhập liên kết tại kho đích.
                </p>
              </div>
            )}
          </div>

          {receipt && (
            <div className="flex justify-end border-t border-[#E2E8F0] pt-3">
              <Link
                to="/admin/stock-receipts/$receiptId"
                params={{ receiptId: receipt.id }}
              >
                <Button icon={<ArrowRightOutlined />} iconPosition="end">
                  Xem yêu cầu nhập
                </Button>
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* 4 Summary KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
              Đã xuất
            </span>
            <Tooltip title="Số lượng thực xuất từ các lô xuất COMPLETED.">
              <QuestionCircleOutlined className="text-slate-400" />
            </Tooltip>
          </div>
          <div className="mt-2 text-2xl font-bold text-[#0F172A] tabular-nums">
            {summary.total_issued} cuốn
          </div>
          <div className="mt-1 text-xs text-[#475569]">
            Thực xuất từ các lô xuất hoàn thành
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
              Đã nhận
            </span>
            <Tooltip title="Số lượng thực nhập từ các lô nhập COMPLETED hợp lệ.">
              <QuestionCircleOutlined className="text-slate-400" />
            </Tooltip>
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
            {summary.total_received} cuốn
          </div>
          <div className="mt-1 text-xs text-[#475569]">
            Thực nhập từ các lô nhập hợp lệ
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
              Đang chuyển
            </span>
            <Tooltip title="Số lượng đã xuất nhưng chưa nhận và chưa đóng thiếu.">
              <QuestionCircleOutlined className="text-slate-400" />
            </Tooltip>
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-700 tabular-nums">
            {summary.total_in_transit} cuốn
          </div>
          <div className="mt-1 text-xs text-[#475569]">
            Chưa tiếp nhận và chưa đóng thiếu
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
              Thiếu hụt đã đóng
            </span>
            <Tooltip title="Số lượng chưa nhận được ghi nhận đóng phần còn lại tại kho đích.">
              <QuestionCircleOutlined className="text-slate-400" />
            </Tooltip>
          </div>
          <div
            className={`mt-2 text-2xl font-bold tabular-nums ${
              summary.total_closed_shortage > 0
                ? 'text-rose-600'
                : 'text-slate-600'
            }`}
          >
            {summary.total_closed_shortage} cuốn
          </div>
          <div className="mt-1 text-xs text-[#475569]">
            Đóng phần còn lại tại kho đích
          </div>
        </div>
      </section>

      {/* Progress Card */}
      <section className="space-y-3 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">
              Tiến độ tiếp nhận tại kho đích
            </h2>
            <p className="mt-0.5 text-xs text-[#475569]">
              Phương trình đối soát: Đã xuất = Đã nhận + Đang chuyển + Thiếu hụt
              đã đóng
            </p>
          </div>
          <div className="text-sm font-bold text-[#0F172A] tabular-nums">
            {issuedTotal > 0
              ? `Đã nhận ${receivedPct}% (${summary.total_received}/${issuedTotal} cuốn)`
              : 'Chưa phát sinh thực xuất'}
          </div>
        </div>

        <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full bg-emerald-600 transition-all duration-300"
            style={{ width: `${receivedPct}%` }}
          />
          <div
            className="h-full bg-amber-500 transition-all duration-300"
            style={{ width: `${inTransitPct}%` }}
          />
          <div
            className="h-full bg-rose-400 transition-all duration-300"
            style={{ width: `${shortagePct}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs text-[#475569]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
            <span>
              Đã nhận:{' '}
              <strong className="text-[#0F172A] tabular-nums">
                {summary.total_received}
              </strong>{' '}
              cuốn
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            <span>
              Đang chuyển:{' '}
              <strong className="text-[#0F172A] tabular-nums">
                {summary.total_in_transit}
              </strong>{' '}
              cuốn
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
            <span>
              Thiếu hụt đã đóng:{' '}
              <strong className="text-[#0F172A] tabular-nums">
                {summary.total_closed_shortage}
              </strong>{' '}
              cuốn
            </span>
          </span>
        </div>

        {issuedTotal === 0 && (
          <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 px-3.5 py-2.5 text-xs text-[#475569]">
            Yêu cầu xuất chuyển kho chưa phát sinh số lượng thực xuất nên chưa
            tính tỷ lệ tiếp nhận tại kho đích.
          </div>
        )}
      </section>

      {/* 3 Tabs */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
        <Tabs
          defaultActiveKey="reconciliation"
          items={[
            {
              key: 'reconciliation',
              label: 'Đối soát dòng hàng',
              children: (
                <div className="space-y-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#0F172A]">
                      Bảng đối soát số lượng theo ấn phẩm
                    </h3>
                    <p className="mt-0.5 text-xs text-[#475569]">
                      Số lượng yêu cầu và được duyệt lấy từ yêu cầu xuất nguồn;
                      số lượng thực xuất và thực nhận chỉ tính từ các lô đã hoàn
                      thành.
                    </p>
                  </div>
                  <Table<TransferTrackingItem>
                    rowKey="issue_item_id"
                    columns={reconciliationColumns}
                    dataSource={items}
                    pagination={false}
                    scroll={{ x: 1050 }}
                    summary={() => (
                      <Table.Summary.Row className="bg-slate-50 font-semibold">
                        <Table.Summary.Cell index={0} colSpan={3}>
                          Tổng cộng
                        </Table.Summary.Cell>
                        <Table.Summary.Cell index={3} align="right">
                          <span className="tabular-nums">
                            {summary.total_requested}
                          </span>
                        </Table.Summary.Cell>
                        <Table.Summary.Cell index={4} align="right">
                          <span className="tabular-nums">
                            {summary.total_approved || '—'}
                          </span>
                        </Table.Summary.Cell>
                        <Table.Summary.Cell index={5} align="right">
                          <span className="tabular-nums">
                            {summary.total_issued}
                          </span>
                        </Table.Summary.Cell>
                        <Table.Summary.Cell index={6} align="right">
                          <span className="text-emerald-700 tabular-nums">
                            {summary.total_received}
                          </span>
                        </Table.Summary.Cell>
                        <Table.Summary.Cell index={7} align="right">
                          <span className="text-amber-700 tabular-nums">
                            {summary.total_in_transit}
                          </span>
                        </Table.Summary.Cell>
                        <Table.Summary.Cell index={8} align="right">
                          <span className="tabular-nums">
                            {summary.total_closed_shortage}
                          </span>
                        </Table.Summary.Cell>
                        <Table.Summary.Cell index={9} />
                      </Table.Summary.Row>
                    )}
                  />
                </div>
              ),
            },
            {
              key: 'documents',
              label: 'Chứng từ liên quan',
              children: (
                <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                  {/* Source Issue Batches */}
                  <div className="space-y-3 rounded-xl border border-[#E2E8F0] p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
                          Chứng từ xuất nguồn
                        </div>
                        <Link
                          to="/admin/stock-issues/$issueId"
                          params={{ issueId: issue.id }}
                          className="mono text-sm font-bold text-[#006A63] hover:underline"
                        >
                          {issue.issue_code}
                        </Link>
                      </div>
                      <IssueStatusTag status={issue.status} />
                    </div>
                    <Table
                      rowKey="id"
                      size="small"
                      pagination={false}
                      dataSource={issue.batches}
                      locale={{ emptyText: 'Chưa phát sinh lô xuất nào.' }}
                      columns={[
                        {
                          title: 'Mã lô xuất',
                          dataIndex: 'batch_code',
                          render: (code: string, b) => (
                            <Link
                              to="/admin/stock-issues/$issueId/batches/$batchId"
                              params={{ issueId: issue.id, batchId: b.id }}
                              className="mono text-xs font-semibold text-[#006A63] hover:underline"
                            >
                              {code}
                            </Link>
                          ),
                        },
                        {
                          title: 'Kế hoạch',
                          dataIndex: 'total_planned',
                          align: 'right',
                        },
                        {
                          title: 'Thực xuất',
                          dataIndex: 'total_actual',
                          align: 'right',
                        },
                        {
                          title: 'Trạng thái',
                          dataIndex: 'status',
                          render: (s: BatchStatus) => (
                            <BatchStatusTag status={s} />
                          ),
                        },
                      ]}
                    />
                  </div>

                  {/* Destination Receipt Batches */}
                  <div className="space-y-3 rounded-xl border border-[#E2E8F0] p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
                          Chứng từ nhập đích
                        </div>
                        {receipt ? (
                          <Link
                            to="/admin/stock-receipts/$receiptId"
                            params={{ receiptId: receipt.id }}
                            className="mono text-sm font-bold text-[#006A63] hover:underline"
                          >
                            {receipt.receipt_code}
                          </Link>
                        ) : (
                          <span className="text-sm text-[#475569]">
                            Chưa có chứng từ nhập
                          </span>
                        )}
                      </div>
                      {receipt && (
                        <ReceiptStatusTag
                          status={receipt.status as ReceiptStatus}
                        />
                      )}
                    </div>
                    {receipt ? (
                      <Table
                        rowKey="id"
                        size="small"
                        pagination={false}
                        dataSource={receipt.batches}
                        locale={{ emptyText: 'Chưa phát sinh lô nhập nào.' }}
                        columns={[
                          {
                            title: 'Mã lô nhập',
                            dataIndex: 'batch_code',
                            render: (code: string, b) => (
                              <Link
                                to="/admin/stock-receipts/$receiptId/batches/$batchId"
                                params={{
                                  receiptId: receipt.id,
                                  batchId: b.id,
                                }}
                                className="mono text-xs font-semibold text-[#006A63] hover:underline"
                              >
                                {code}
                              </Link>
                            ),
                          },
                          {
                            title: 'Kế hoạch',
                            dataIndex: 'total_planned',
                            align: 'right',
                          },
                          {
                            title: 'Thực nhận',
                            dataIndex: 'total_actual',
                            align: 'right',
                          },
                          {
                            title: 'Trạng thái',
                            dataIndex: 'status',
                            render: (s: BatchStatus) => (
                              <BatchStatusTag status={s} />
                            ),
                          },
                        ]}
                      />
                    ) : (
                      <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-slate-50 p-4 text-center text-xs text-[#475569]">
                        Chưa có lô nhập nào vì chưa phát sinh yêu cầu nhập kho
                        liên kết.
                      </div>
                    )}
                  </div>
                </div>
              ),
            },
            {
              key: 'timeline',
              label: 'Tiến trình chuyển kho',
              children: (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-[#0F172A]">
                      Tiến trình chuyển kho
                    </h3>
                    <p className="mt-0.5 text-xs text-[#475569]">
                      Các mốc nghiệp vụ được tổng hợp từ trạng thái và sự kiện
                      thực tế của chứng từ nguồn và chứng từ đích.
                    </p>
                  </div>
                  <Timeline
                    items={timelineEvents.map((ev) => ({
                      color: ev.color,
                      children: (
                        <div>
                          <div className="text-sm font-semibold text-[#0F172A]">
                            {ev.title}
                          </div>
                          <div className="text-xs text-[#475569]">
                            {ev.detail} • {formatDate(ev.at)}
                          </div>
                        </div>
                      ),
                    }))}
                  />
                </div>
              ),
            },
          ]}
        />
      </section>
    </div>
  )
}
