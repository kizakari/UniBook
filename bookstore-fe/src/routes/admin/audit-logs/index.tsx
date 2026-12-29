import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  Button,
  DatePicker,
  Empty,
  Input,
  Modal,
  Result,
  Select,
  Table,
  Tag,
  type TableProps,
} from 'antd'
import {
  EyeOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import { formatDate } from '../../../lib/format'
import {
  permissions,
  useCurrentUser,
} from '../../../modules/admin/current-user'
import { QueryErrorState } from '../../../modules/admin/states'
import {
  auditLogsQuery,
  type AuditLogFilters,
  type AuditLogItem,
} from '../../../modules/audit-log/api'

export const Route = createFileRoute('/admin/audit-logs/')({
  staticData: { crumbs: ['Quản trị hệ thống', 'Nhật ký kiểm toán'] },
  component: AuditLogsPage,
})

const ENTITY_LABELS: Record<string, { label: string; color: string }> = {
  PRODUCT: { label: 'Ấn phẩm', color: 'blue' },
  WAREHOUSE: { label: 'Kho lưu trữ', color: 'cyan' },
  SUPPLIER: { label: 'Nhà cung cấp', color: 'geekblue' },
  STOCKTAKE: { label: 'Kiểm kê kho', color: 'purple' },
  STOCK_ADJUSTMENT: { label: 'Điều chỉnh tồn', color: 'orange' },
  STOCK_RECEIPT: { label: 'Nhập kho', color: 'green' },
  STOCK_ISSUE: { label: 'Xuất kho', color: 'volcano' },
  USER: { label: 'Tài khoản', color: 'magenta' },
}

const ACTION_COLORS: Record<string, string> = {
  CREATE: 'blue',
  UPDATE: 'default',
  SUBMIT: 'processing',
  APPROVE: 'success',
  REJECT: 'error',
  CANCEL: 'error',
  CLOSE: 'warning',
  STOP_TRANSFER: 'warning',
  AUTO_STOP_TRANSFER: 'warning',
  AUTO_CANCEL_TRANSFER: 'error',
  AUTO_CLOSE_TRANSFER: 'warning',
  COMPLETE_BATCH: 'success',
  SYNC_BATCH: 'cyan',
  RESTORE: 'green',
  STATUS: 'gold',
  CREATE_USER: 'blue',
  UPDATE_USER: 'default',
  TRANSFER_WH: 'purple',
  CHANGE_STATUS: 'gold',
  RESET_PASSWORD: 'volcano',
}

function AuditLogsPage() {
  const user = useCurrentUser()
  const canView = permissions.viewAuditLogs(user)

  const [keyword, setKeyword] = useState('')
  const [entityType, setEntityType] = useState<string | undefined>()
  const [action, setAction] = useState<string | undefined>()
  const [fromDate, setFromDate] = useState<string | undefined>()
  const [toDate, setToDate] = useState<string | undefined>()
  const [pickerKey, setPickerKey] = useState(0)
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(20)
  const [selected, setSelected] = useState<AuditLogItem | null>(null)

  const filters: AuditLogFilters = {
    keyword: keyword.trim() || undefined,
    entity_type: entityType,
    action,
    from: fromDate,
    to: toDate,
    page,
    limit,
  }

  const query = useQuery(auditLogsQuery(filters, canView))

  if (!canView) {
    return (
      <div className="mx-auto max-w-2xl py-16">
        <Result
          status="403"
          title="Không có quyền truy cập"
          subTitle="Chỉ Quản trị viên hệ thống (Admin) mới có quyền xem nhật ký kiểm toán."
        />
      </div>
    )
  }

  const resetFilters = () => {
    setKeyword('')
    setEntityType(undefined)
    setAction(undefined)
    setFromDate(undefined)
    setToDate(undefined)
    setPickerKey((k) => k + 1)
    setPage(1)
  }

  const columns: TableProps<AuditLogItem>['columns'] = [
    {
      title: 'Thời gian',
      dataIndex: 'created_at',
      width: 175,
      render: (v: string) => (
        <span className="text-xs text-[#475569] tabular-nums">
          {formatDate(v)}
        </span>
      ),
    },
    {
      title: 'Người thực hiện',
      key: 'actor',
      width: 210,
      render: (_, r) => (
        <div>
          <div className="text-sm font-medium text-[#0F172A]">
            {r.actor_name}
          </div>
          {r.actor_username && (
            <div className="mono text-xs text-[#64748B]">
              @{r.actor_username}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Đối tượng',
      key: 'entity',
      width: 190,
      render: (_, r) => {
        const meta = ENTITY_LABELS[r.entity_type]
        return (
          <div className="flex items-center gap-1.5">
            <Tag color={meta?.color ?? 'default'} className="!m-0">
              {meta?.label ?? r.entity_type}
            </Tag>
            <span className="mono text-xs font-semibold text-[#334155]">
              #{r.entity_id}
            </span>
          </div>
        )
      },
    },
    {
      title: 'Hành động',
      dataIndex: 'action',
      width: 185,
      render: (act: string) => (
        <Tag color={ACTION_COLORS[act] ?? 'default'} className="mono !m-0">
          {act}
        </Tag>
      ),
    },
    {
      title: 'Tóm tắt thay đổi',
      key: 'summary',
      render: (_, r) => {
        const raw = r.new_values ?? r.old_values
        if (!raw) return <span className="text-xs text-[#94A3B8]">—</span>
        const text = JSON.stringify(raw)
        return (
          <span className="mono block max-w-[420px] truncate text-xs text-[#475569]">
            {text}
          </span>
        )
      },
    },
    {
      title: 'Chi tiết',
      key: 'detail',
      width: 95,
      align: 'center',
      render: (_, r) => (
        <Button
          size="small"
          icon={<EyeOutlined />}
          onClick={() => setSelected(r)}
        >
          Xem
        </Button>
      ),
    },
  ]

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Nhật ký kiểm toán (Audit Logs)
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Theo dõi toàn bộ lịch sử thao tác bất biến trên các phân hệ sản phẩm
            và kho lưu trữ.
          </p>
        </div>
        <Button
          icon={<ReloadOutlined />}
          onClick={() => query.refetch()}
          loading={query.isFetching}
        >
          Làm mới
        </Button>
      </div>

      {/* Bộ lọc */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <Input
            allowClear
            placeholder="Tìm theo người dùng, mã đối tượng, nội dung..."
            prefix={<SearchOutlined className="text-slate-400" />}
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value)
              setPage(1)
            }}
            className="w-full sm:w-72"
          />
          <Select
            allowClear
            placeholder="Loại đối tượng"
            value={entityType}
            onChange={(v) => {
              setEntityType(v)
              setPage(1)
            }}
            className="w-44"
            options={Object.entries(ENTITY_LABELS).map(([value, m]) => ({
              value,
              label: m.label,
            }))}
          />
          <Select
            allowClear
            placeholder="Hành động"
            value={action}
            onChange={(v) => {
              setAction(v)
              setPage(1)
            }}
            className="w-48"
            options={Object.keys(ACTION_COLORS).map((a) => ({
              value: a,
              label: a,
            }))}
          />
          <DatePicker.RangePicker
            key={pickerKey}
            onChange={(_vals, dateStrings) => {
              setFromDate(dateStrings[0] || undefined)
              setToDate(dateStrings[1] || undefined)
              setPage(1)
            }}
            format="YYYY-MM-DD"
            placeholder={['Từ ngày', 'Đến ngày']}
          />
          <Button onClick={resetFilters}>Đặt lại</Button>
        </div>
      </div>

      {/* Bảng dữ liệu */}
      {query.isError ? (
        <QueryErrorState
          subject="nhật ký kiểm toán"
          error={query.error}
          onRetry={() => query.refetch()}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-sm">
          <Table<AuditLogItem>
            rowKey="id"
            loading={query.isLoading}
            columns={columns}
            dataSource={query.data?.data ?? []}
            scroll={{ x: 1000 }}
            locale={{
              emptyText: (
                <Empty description="Chưa có bản ghi nhật ký kiểm toán nào phù hợp." />
              ),
            }}
            pagination={{
              current: page,
              pageSize: limit,
              total: query.data?.meta.total ?? 0,
              showSizeChanger: true,
              pageSizeOptions: [20, 50, 100],
              showTotal: (t) => `Tổng ${t} bản ghi`,
              onChange: (nextPage, nextSize) => {
                setPage(nextPage)
                setLimit(nextSize)
              },
            }}
          />
        </div>
      )}

      {/* Modal chi tiết JSON */}
      <Modal
        open={Boolean(selected)}
        onCancel={() => setSelected(null)}
        footer={null}
        width={760}
        title={
          selected
            ? `Chi tiết bản ghi #${selected.id} — ${selected.entity_type} #${selected.entity_id} (${selected.action})`
            : 'Chi tiết nhật ký'
        }
      >
        {selected && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs text-[#334155]">
              <div>
                <span className="text-[#64748B]">Người thực hiện:</span>{' '}
                <strong>{selected.actor_name}</strong>{' '}
                {selected.actor_username && `(@${selected.actor_username})`}
              </div>
              <div>
                <span className="text-[#64748B]">Thời điểm:</span>{' '}
                <strong className="tabular-nums">
                  {formatDate(selected.created_at)}
                </strong>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                  Giá trị trước (old_values)
                </div>
                <pre className="max-h-80 overflow-auto rounded-lg border border-[#E2E8F0] bg-slate-50 p-3 text-xs text-[#0F172A]">
                  {selected.old_values
                    ? JSON.stringify(selected.old_values, null, 2)
                    : '— (Không có)'}
                </pre>
              </div>
              <div>
                <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#006A63]">
                  Giá trị sau (new_values)
                </div>
                <pre className="max-h-80 overflow-auto rounded-lg border border-[#E2E8F0] bg-slate-50 p-3 text-xs text-[#0F172A]">
                  {selected.new_values
                    ? JSON.stringify(selected.new_values, null, 2)
                    : '— (Không có)'}
                </pre>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
