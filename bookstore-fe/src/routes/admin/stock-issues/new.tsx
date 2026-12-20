import { useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  App,
  Button,
  Form,
  Input,
  InputNumber,
  Select,
  Table,
  type TableProps,
} from 'antd'
import {
  ArrowLeftOutlined,
  DeleteOutlined,
  PlusOutlined,
  SaveOutlined,
} from '@ant-design/icons'
import { ApiError, isApiError } from '../../../lib/api/client'
import {
  assignedWarehouseIds,
  defaultWarehouseId,
  permissions,
  useCurrentUser,
} from '../../../modules/admin/current-user'
import { QueryErrorState } from '../../../modules/admin/states'
import { IssueStatusTag } from '../../../modules/stock-issue/components/issue-status-tag'
import { useCreateStockIssue } from '../../../modules/stock-issue/queries'
import {
  FORMAT_LABELS,
  ISSUE_TYPE_LABELS,
  ISSUE_TYPES,
  type IssueType,
} from '../../../modules/stock-issue/types'
import { SkuPickerDrawer } from '../../../modules/stock-receipt/components/sku-picker-drawer'
import type { PhysicalVariantOption } from '../../../modules/stock-receipt/types'
import { warehouseListQuery } from '../../../modules/warehouse/queries'

export const Route = createFileRoute('/admin/stock-issues/new')({
  staticData: {
    crumbs: ['Quản lý xuất kho', 'Yêu cầu xuất kho', 'Tạo mới'],
  },
  head: () => ({ meta: [{ title: 'Tạo yêu cầu xuất kho | UniBook' }] }),
  component: NewStockIssuePage,
})

interface DraftLine {
  variant_id: string
  sku: string
  product_title: string
  product_slug: string
  format: string
  requested_qty: number
  note: string
}

interface FormValues {
  issue_type: IssueType
  warehouse_id: string
  destination_warehouse_id?: string
  recipient?: string
  purpose?: string
  disposal_reason?: string
  note?: string
}

function NewStockIssuePage() {
  const { message, modal } = App.useApp()
  const navigate = useNavigate()
  const user = useCurrentUser()
  const [form] = Form.useForm<FormValues>()
  const create = useCreateStockIssue()

  const [lines, setLines] = useState<DraftLine[]>([])
  const [lineError, setLineError] = useState<string | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [dirty, setDirty] = useState(false)

  const warehousesQuery = useQuery(
    warehouseListQuery({ status: 'ACTIVE', page: 1, limit: 100 }),
  )

  const issueType = Form.useWatch('issue_type', form) ?? 'INTERNAL_ALLOCATION'
  const warehouseId = Form.useWatch('warehouse_id', form)
  const allowedWhIds = assignedWarehouseIds(user)
  const singleWarehouseId =
    allowedWhIds !== 'ALL' && allowedWhIds.length === 1
      ? allowedWhIds[0]
      : undefined
  const initialWarehouseId = singleWarehouseId ?? defaultWarehouseId(user)

  if (!permissions.manageStockIssues(user))
    return (
      <QueryErrorState
        error={
          new ApiError(403, 'FORBIDDEN', 'Không có quyền tạo yêu cầu xuất kho.')
        }
        subject="chức năng tạo yêu cầu xuất kho"
      />
    )

  function handleBack() {
    if (!dirty && lines.length === 0) {
      void navigate({ to: '/admin/stock-issues' })
      return
    }
    modal.confirm({
      title: 'Thay đổi chưa được lưu',
      content:
        'Bạn có thay đổi chưa được lưu. Nếu rời khỏi màn hình, các thay đổi này sẽ bị mất.',
      okText: 'Bỏ thay đổi',
      okButtonProps: { danger: true },
      cancelText: 'Tiếp tục chỉnh sửa',
      onOk: () => void navigate({ to: '/admin/stock-issues' }),
    })
  }

  function addVariant(v: PhysicalVariantOption) {
    setLines((prev) => [
      ...prev,
      {
        variant_id: v.variant_id,
        sku: v.sku,
        product_title: v.product_title,
        product_slug: v.product_slug,
        format: v.format,
        requested_qty: 10,
        note: '',
      },
    ])
    setLineError(null)
    setDirty(true)
  }

  function updateLine(variantId: string, patch: Partial<DraftLine>) {
    setLines((prev) =>
      prev.map((l) => (l.variant_id === variantId ? { ...l, ...patch } : l)),
    )
    setDirty(true)
  }

  function removeLine(variantId: string) {
    setLines((prev) => prev.filter((l) => l.variant_id !== variantId))
    setDirty(true)
  }

  async function submit() {
    const values = await form.validateFields()
    if (lines.length === 0) {
      setLineError('Vui lòng chọn ít nhất một SKU từ danh mục.')
      return
    }
    setLineError(null)
    try {
      const created = await create.mutateAsync({
        issue_type: values.issue_type,
        warehouse_id: values.warehouse_id,
        destination_warehouse_id:
          values.issue_type === 'INTERNAL_TRANSFER'
            ? (values.destination_warehouse_id ?? null)
            : null,
        recipient:
          values.issue_type === 'INTERNAL_ALLOCATION'
            ? values.recipient?.trim() || null
            : null,
        purpose:
          values.issue_type === 'INTERNAL_ALLOCATION'
            ? values.purpose?.trim() || null
            : null,
        disposal_reason:
          values.issue_type === 'DAMAGED_GOODS_DISPOSAL'
            ? values.disposal_reason?.trim() || null
            : null,
        note: values.note?.trim() || null,
        items: lines.map((l) => ({
          variant_id: l.variant_id,
          requested_qty: l.requested_qty,
          note: l.note.trim() || null,
        })),
      })
      message.success(`Đã tạo yêu cầu xuất kho ${created.issue_code}.`)
      void navigate({
        to: '/admin/stock-issues/$issueId',
        params: { issueId: created.id },
      })
    } catch {
      // shown in Alert
    }
  }

  const activeWarehouses = warehousesQuery.data?.data ?? []

  const columns: TableProps<DraftLine>['columns'] = [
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
          <div className="mono text-xs text-[#475569]">{r.sku}</div>
        </div>
      ),
    },
    {
      title: 'Định dạng',
      dataIndex: 'format',
      width: 110,
      render: (f: string) => (
        <span className="text-xs text-[#475569]">{FORMAT_LABELS[f] ?? f}</span>
      ),
    },
    {
      title: 'Số lượng yêu cầu',
      dataIndex: 'requested_qty',
      width: 155,
      render: (qty: number, r) => (
        <InputNumber
          min={1}
          precision={0}
          value={qty}
          onChange={(v) =>
            updateLine(r.variant_id, { requested_qty: Number(v ?? 1) })
          }
          className="w-full"
        />
      ),
    },
    {
      title: 'Ghi chú dòng',
      dataIndex: 'note',
      width: 260,
      render: (note: string, r) => (
        <Input
          value={note}
          onChange={(e) => updateLine(r.variant_id, { note: e.target.value })}
          placeholder="Ghi chú..."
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
          aria-label={`Xóa ${r.sku}`}
          onClick={() => removeLine(r.variant_id)}
        />
      ),
    },
  ]

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="flex min-w-0 items-start gap-3">
          <Button
            icon={<ArrowLeftOutlined />}
            onClick={handleBack}
            className="mt-0.5 shrink-0"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                Tạo yêu cầu xuất kho
              </h1>
              <IssueStatusTag status="DRAFT" />
            </div>
            <p className="mt-1 text-sm text-[#475569]">
              Lập yêu cầu xuất kho cấp phát nội bộ, chuyển kho hoặc xuất hủy
              hàng hỏng.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button onClick={handleBack} disabled={create.isPending}>
            Hủy bỏ
          </Button>
          <Button
            type="primary"
            icon={<SaveOutlined />}
            onClick={submit}
            loading={create.isPending}
          >
            Lưu bản nháp
          </Button>
        </div>
      </div>

      {create.error && (
        <Alert
          type="error"
          showIcon
          message={
            isApiError(create.error)
              ? create.error.message
              : 'Không thể tạo yêu cầu xuất kho.'
          }
        />
      )}

      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
        <div className="mb-4 border-b border-[#E2E8F0] pb-3">
          <h2 className="text-base font-bold text-[#0F172A]">
            Thông tin chung
          </h2>
        </div>

        <Form
          form={form}
          layout="vertical"
          initialValues={{
            issue_type: 'INTERNAL_ALLOCATION',
            warehouse_id: initialWarehouseId,
          }}
          onValuesChange={() => setDirty(true)}
        >
          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            <Form.Item label="Mã yêu cầu">
              <Input
                disabled
                value="Tự động sinh khi lưu (YCX-YYYY-NNN)"
                className="mono"
              />
            </Form.Item>

            <Form.Item
              name="issue_type"
              label="Loại xuất kho"
              rules={[{ required: true }]}
            >
              <Select
                options={ISSUE_TYPES.map((t) => ({
                  value: t,
                  label: ISSUE_TYPE_LABELS[t],
                }))}
              />
            </Form.Item>

            <Form.Item
              name="warehouse_id"
              label="Kho xuất"
              rules={[{ required: true, message: 'Vui lòng chọn kho xuất.' }]}
            >
              <Select
                disabled={Boolean(singleWarehouseId)}
                placeholder="Chọn kho được phân công"
                options={(allowedWhIds === 'ALL'
                  ? activeWarehouses
                  : activeWarehouses.filter((w) => allowedWhIds.includes(w.id))
                ).map((w) => ({
                  value: w.id,
                  label: `${w.code} – ${w.name}`,
                }))}
              />
            </Form.Item>

            {issueType === 'INTERNAL_TRANSFER' && (
              <Form.Item
                name="destination_warehouse_id"
                label="Kho đích"
                rules={[{ required: true, message: 'Vui lòng chọn kho đích.' }]}
              >
                <Select
                  placeholder="Chọn kho đích khác kho xuất"
                  options={activeWarehouses
                    .filter((w) => w.id !== warehouseId)
                    .map((w) => ({
                      value: w.id,
                      label: `${w.code} – ${w.name}`,
                    }))}
                />
              </Form.Item>
            )}

            {issueType === 'INTERNAL_ALLOCATION' && (
              <>
                <Form.Item
                  name="recipient"
                  label="Đơn vị / Người nhận"
                  rules={[
                    {
                      required: true,
                      whitespace: true,
                      message: 'Vui lòng nhập đơn vị nhận.',
                    },
                  ]}
                >
                  <Input
                    placeholder="VD: Khoa Khoa học Ứng dụng"
                    maxLength={255}
                  />
                </Form.Item>
                <Form.Item
                  name="purpose"
                  label="Mục đích cấp phát"
                  className="sm:col-span-2"
                  rules={[
                    {
                      required: true,
                      whitespace: true,
                      message: 'Vui lòng nhập mục đích cấp phát.',
                    },
                  ]}
                >
                  <Input
                    placeholder="VD: Cấp phát giáo trình phục vụ học tập nội bộ"
                    maxLength={1000}
                  />
                </Form.Item>
              </>
            )}

            {issueType === 'DAMAGED_GOODS_DISPOSAL' && (
              <Form.Item
                name="disposal_reason"
                label="Lý do xuất hủy hàng hỏng"
                className="sm:col-span-2"
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: 'Vui lòng nhập lý do xuất hủy.',
                  },
                ]}
              >
                <Input.TextArea
                  rows={2}
                  placeholder="VD: Ấn phẩm bị ẩm mốc, hư hỏng và không còn khả năng sử dụng"
                  maxLength={1000}
                />
              </Form.Item>
            )}
          </div>

          <Form.Item name="note" label="Ghi chú" className="!mb-0">
            <Input.TextArea
              rows={2}
              placeholder="Nhập ghi chú yêu cầu xuất kho..."
              maxLength={2000}
            />
          </Form.Item>
        </Form>
      </section>

      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">
              Danh sách SKU yêu cầu xuất
            </h2>
            <p className="mt-0.5 text-xs text-[#475569]">
              Chọn các ấn phẩm vật lý từ danh mục và nhập số lượng yêu cầu xuất.
            </p>
          </div>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setDrawerOpen(true)}
          >
            Chọn SKU từ danh mục
          </Button>
        </div>

        {lineError && (
          <Alert type="error" showIcon className="mb-4" message={lineError} />
        )}

        <Table<DraftLine>
          rowKey="variant_id"
          columns={columns}
          dataSource={lines}
          pagination={false}
          locale={{
            emptyText:
              'Chưa có SKU nào. Nhấn "Chọn SKU từ danh mục" để thêm ấn phẩm.',
          }}
        />
      </section>

      <SkuPickerDrawer
        open={drawerOpen}
        selectedVariantIds={lines.map((l) => l.variant_id)}
        onSelect={addVariant}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  )
}
