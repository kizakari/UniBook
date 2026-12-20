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
import { ReceiptStatusTag } from '../../../modules/stock-receipt/components/receipt-status-tag'
import { SkuPickerDrawer } from '../../../modules/stock-receipt/components/sku-picker-drawer'
import { useCreateStockReceipt } from '../../../modules/stock-receipt/queries'
import {
  FORMAT_LABELS,
  RECEIPT_TYPE_LABELS,
  type PhysicalVariantOption,
  type ReceiptType,
} from '../../../modules/stock-receipt/types'
import { supplierListQuery } from '../../../modules/supplier/queries'
import { warehouseListQuery } from '../../../modules/warehouse/queries'

export const Route = createFileRoute('/admin/stock-receipts/new')({
  staticData: {
    crumbs: ['Quản lý nhập kho', 'Yêu cầu nhập kho', 'Tạo mới'],
  },
  head: () => ({ meta: [{ title: 'Tạo yêu cầu nhập kho | UniBook' }] }),
  component: NewStockReceiptPage,
})

interface DraftLine {
  variant_id: string
  sku: string
  product_title: string
  product_slug: string
  format: string
  requested_qty: number
  unit_cost: number | null
  note: string
}

interface FormValues {
  receipt_type: ReceiptType
  warehouse_id: string
  supplier_id?: string
  source_warehouse_id?: string
  note?: string
}

function NewStockReceiptPage() {
  const { message, modal } = App.useApp()
  const navigate = useNavigate()
  const user = useCurrentUser()
  const [form] = Form.useForm<FormValues>()
  const create = useCreateStockReceipt()

  const [lines, setLines] = useState<DraftLine[]>([])
  const [lineError, setLineError] = useState<string | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [dirty, setDirty] = useState(false)

  const warehousesQuery = useQuery(
    warehouseListQuery({ status: 'ACTIVE', page: 1, limit: 100 }),
  )
  const suppliersQuery = useQuery(
    supplierListQuery({ status: 'ACTIVE', page: 1, limit: 100 }),
  )

  const receiptType = Form.useWatch('receipt_type', form) ?? 'SUPPLIER'
  const selectedWarehouseId = Form.useWatch('warehouse_id', form)
  const isTransfer = receiptType === 'INTERNAL_TRANSFER'

  const allActiveWarehouses = warehousesQuery.data?.data ?? []
  const allowedWhIds = assignedWarehouseIds(user)
  const myWarehouses =
    allowedWhIds === 'ALL'
      ? allActiveWarehouses
      : allActiveWarehouses.filter((w) => allowedWhIds.includes(w.id))
  const singleWarehouseId =
    allowedWhIds !== 'ALL' && allowedWhIds.length === 1
      ? allowedWhIds[0]
      : undefined
  const initialWarehouseId = singleWarehouseId ?? defaultWarehouseId(user)

  if (!permissions.manageStockReceipts(user))
    return (
      <QueryErrorState
        error={
          new ApiError(403, 'FORBIDDEN', 'Không có quyền tạo yêu cầu nhập kho.')
        }
        subject="chức năng tạo yêu cầu nhập kho"
      />
    )

  function handleBack() {
    if (!dirty && lines.length === 0) {
      void navigate({ to: '/admin/stock-receipts' })
      return
    }
    modal.confirm({
      title: 'Thay đổi chưa được lưu',
      content:
        'Bạn có thay đổi chưa được lưu. Nếu rời khỏi màn hình, các thay đổi này sẽ bị mất.',
      okText: 'Bỏ thay đổi',
      okButtonProps: { danger: true },
      cancelText: 'Tiếp tục chỉnh sửa',
      onOk: () => void navigate({ to: '/admin/stock-receipts' }),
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
        unit_cost: Math.round(v.price * 0.65),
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
    if (
      lines.some(
        (l) => !Number.isInteger(l.requested_qty) || l.requested_qty <= 0,
      )
    ) {
      setLineError('Số lượng yêu cầu của mọi SKU phải lớn hơn 0.')
      return
    }
    setLineError(null)
    try {
      const created = await create.mutateAsync({
        receipt_type: values.receipt_type,
        warehouse_id: values.warehouse_id,
        supplier_id:
          values.receipt_type === 'SUPPLIER'
            ? (values.supplier_id ?? null)
            : null,
        source_issue_id: null,
        source_warehouse_id: isTransfer
          ? (values.source_warehouse_id ?? null)
          : null,
        note: values.note?.trim() || null,
        items: lines.map((l) => ({
          variant_id: l.variant_id,
          requested_qty: l.requested_qty,
          unit_cost: isTransfer ? null : l.unit_cost,
          note: l.note.trim() || null,
        })),
      })
      if (isTransfer && created.source_issue_code) {
        message.success(
          `Đã tạo yêu cầu nhập ${created.receipt_code} và tự động gửi yêu cầu xuất ${created.source_issue_code} (Chờ duyệt) sang kho nguồn.`,
        )
      } else {
        message.success(`Đã tạo yêu cầu nhập kho ${created.receipt_code}.`)
      }
      void navigate({
        to: '/admin/stock-receipts/$receiptId',
        params: { receiptId: created.id },
      })
    } catch {
      // handled by Alert
    }
  }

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
      width: 145,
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
    ...(!isTransfer
      ? ([
          {
            title: 'Đơn giá nhập (đ)',
            dataIndex: 'unit_cost',
            width: 165,
            render: (cost: number | null, r) => (
              <InputNumber
                min={0}
                step={1000}
                value={cost}
                onChange={(v) =>
                  updateLine(r.variant_id, {
                    unit_cost: v === null ? null : Number(v),
                  })
                }
                className="w-full"
                placeholder="0"
              />
            ),
          },
        ] as NonNullable<TableProps<DraftLine>['columns']>)
      : []),
    {
      title: 'Ghi chú dòng',
      dataIndex: 'note',
      width: 220,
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
                Tạo yêu cầu nhập kho
              </h1>
              <ReceiptStatusTag status="DRAFT" />
            </div>
            <p className="mt-1 text-sm text-[#475569]">
              Lập yêu cầu nhập kho mới từ nhà cung cấp hoặc xin chuyển hàng từ
              kho nội bộ khác.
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
              : 'Không thể tạo yêu cầu nhập kho.'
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
            receipt_type: 'SUPPLIER',
            warehouse_id: initialWarehouseId,
          }}
          onValuesChange={() => setDirty(true)}
        >
          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            <Form.Item label="Mã yêu cầu">
              <Input
                disabled
                value="Tự động sinh khi lưu (YCN-YYYY-NNN)"
                className="mono"
              />
            </Form.Item>

            <Form.Item
              name="receipt_type"
              label="Loại nhập kho"
              rules={[{ required: true }]}
            >
              <Select
                onChange={() => {
                  form.setFieldsValue({
                    supplier_id: undefined,
                    source_warehouse_id: undefined,
                  })
                  setLineError(null)
                }}
                options={[
                  {
                    value: 'SUPPLIER',
                    label: RECEIPT_TYPE_LABELS.SUPPLIER,
                  },
                  {
                    value: 'INTERNAL_TRANSFER',
                    label: RECEIPT_TYPE_LABELS.INTERNAL_TRANSFER,
                  },
                ]}
              />
            </Form.Item>

            <Form.Item
              name="warehouse_id"
              label={isTransfer ? 'Kho nhập (Kho đích)' : 'Kho nhập'}
              rules={[{ required: true, message: 'Vui lòng chọn kho nhập.' }]}
            >
              <Select
                disabled={Boolean(singleWarehouseId)}
                placeholder="Chọn kho được phân công"
                onChange={(val: string) => {
                  if (
                    isTransfer &&
                    form.getFieldValue('source_warehouse_id') === val
                  ) {
                    form.setFieldValue('source_warehouse_id', undefined)
                  }
                }}
                options={myWarehouses.map((w) => ({
                  value: w.id,
                  label: `${w.code} – ${w.name}`,
                }))}
              />
            </Form.Item>

            {isTransfer ? (
              <Form.Item
                name="source_warehouse_id"
                label="Kho xuất nguồn (Kho cấp hàng)"
                rules={[
                  {
                    required: true,
                    message: 'Vui lòng chọn kho xuất nguồn.',
                  },
                ]}
              >
                <Select
                  placeholder="Chọn kho nguồn cần xin chuyển hàng"
                  options={allActiveWarehouses
                    .filter((w) => w.id !== selectedWarehouseId)
                    .map((w) => ({
                      value: w.id,
                      label: `${w.code} – ${w.name}`,
                    }))}
                />
              </Form.Item>
            ) : (
              <Form.Item
                name="supplier_id"
                label="Nhà cung cấp"
                rules={[
                  { required: true, message: 'Vui lòng chọn nhà cung cấp.' },
                ]}
              >
                <Select
                  placeholder="Chọn nhà cung cấp đang hoạt động"
                  options={(suppliersQuery.data?.data ?? []).map((s) => ({
                    value: s.id,
                    label: `${s.code} – ${s.name}`,
                  }))}
                />
              </Form.Item>
            )}
          </div>

          {isTransfer && (
            <Alert
              type="info"
              showIcon
              className="mb-4"
              message="Tự động gửi yêu cầu xuất chuyển kho sang kho nguồn"
              description="Khi lưu, hệ thống sẽ tự động tạo đồng thời 1 yêu cầu xuất chuyển kho (Chờ duyệt) tại kho nguồn và 1 yêu cầu nhập kho tại kho nhập, liên kết trực tiếp để theo dõi đối soát."
            />
          )}

          <Form.Item name="note" label="Ghi chú" className="!mb-0">
            <Input.TextArea
              rows={2}
              placeholder="Nhập ghi chú yêu cầu nhập kho..."
              maxLength={2000}
            />
          </Form.Item>
        </Form>
      </section>

      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">
              Danh sách SKU yêu cầu nhập
            </h2>
            <p className="mt-0.5 text-xs text-[#475569]">
              Chọn các ấn phẩm vật lý từ danh mục và nhập số lượng yêu cầu.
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
