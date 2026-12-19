import { useEffect, useRef, useState } from 'react'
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
  permissions,
  useCurrentUser,
} from '../../../modules/admin/current-user'
import { QueryErrorState } from '../../../modules/admin/states'
import { ReceiptStatusTag } from '../../../modules/stock-receipt/components/receipt-status-tag'
import { SkuPickerDrawer } from '../../../modules/stock-receipt/components/sku-picker-drawer'
import {
  eligibleTransferIssuesQuery,
  useCreateStockReceipt,
} from '../../../modules/stock-receipt/queries'
import {
  FORMAT_LABELS,
  RECEIPT_TYPE_LABELS,
  type EligibleTransferIssue,
  type PhysicalVariantOption,
  type ReceiptType,
} from '../../../modules/stock-receipt/types'
import { supplierListQuery } from '../../../modules/supplier/queries'
import { warehouseListQuery } from '../../../modules/warehouse/queries'

export const Route = createFileRoute('/admin/stock-receipts/new')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { source_issue_id?: string } =>
    typeof search.source_issue_id === 'string' && search.source_issue_id
      ? { source_issue_id: search.source_issue_id }
      : {},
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
  source_issue_id?: string
  note?: string
}

function NewStockReceiptPage() {
  const { message, modal } = App.useApp()
  const navigate = useNavigate()
  const { source_issue_id: initialSourceIssueId } = Route.useSearch()
  const user = useCurrentUser()
  const [form] = Form.useForm<FormValues>()
  const create = useCreateStockReceipt()

  const [lines, setLines] = useState<DraftLine[]>([])
  const [lineError, setLineError] = useState<string | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [dirty, setDirty] = useState(false)
  const initializedFromQuery = useRef(false)

  const warehousesQuery = useQuery(
    warehouseListQuery({ status: 'ACTIVE', page: 1, limit: 100 }),
  )
  const suppliersQuery = useQuery(
    supplierListQuery({ status: 'ACTIVE', page: 1, limit: 100 }),
  )

  const receiptType =
    Form.useWatch('receipt_type', form) ??
    (initialSourceIssueId ? 'INTERNAL_TRANSFER' : 'SUPPLIER')
  const sourceIssueId = Form.useWatch('source_issue_id', form)
  const isTransfer = receiptType === 'INTERNAL_TRANSFER'

  const eligibleIssuesQuery = useQuery({
    ...eligibleTransferIssuesQuery(),
    enabled: isTransfer || Boolean(initialSourceIssueId),
  })

  function applySourceIssue(
    issueId: string | undefined,
    issues: EligibleTransferIssue[] = eligibleIssuesQuery.data ?? [],
  ) {
    const found = issues.find((i) => i.id === issueId)
    if (!found) {
      form.setFieldsValue({ warehouse_id: undefined })
      setLines([])
      return
    }
    form.setFieldsValue({
      receipt_type: 'INTERNAL_TRANSFER',
      source_issue_id: found.id,
      warehouse_id: found.destination_warehouse_id,
      supplier_id: undefined,
    })
    setLines(
      found.items.map((item) => ({
        variant_id: item.variant_id,
        sku: item.sku,
        product_title: item.product_title,
        product_slug: item.product_slug,
        format: item.format,
        requested_qty: item.actual_issued_qty,
        unit_cost: null,
        note: '',
      })),
    )
    setLineError(null)
  }

  useEffect(() => {
    if (
      !initialSourceIssueId ||
      initializedFromQuery.current ||
      !eligibleIssuesQuery.data
    ) {
      return
    }
    initializedFromQuery.current = true
    applySourceIssue(initialSourceIssueId, eligibleIssuesQuery.data)
  }, [initialSourceIssueId, eligibleIssuesQuery.data])

  const selectedSourceIssue = (eligibleIssuesQuery.data ?? []).find(
    (i) => i.id === sourceIssueId,
  )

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
        source_issue_id:
          values.receipt_type === 'INTERNAL_TRANSFER'
            ? (values.source_issue_id ?? null)
            : null,
        note: values.note?.trim() || null,
        items: lines.map((l) => ({
          variant_id: l.variant_id,
          requested_qty: l.requested_qty,
          unit_cost:
            values.receipt_type === 'INTERNAL_TRANSFER' ? null : l.unit_cost,
          note: l.note.trim() || null,
        })),
      })
      message.success(`Đã tạo yêu cầu nhập kho ${created.receipt_code}.`)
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
      title: isTransfer
        ? 'Số lượng thực xuất từ kho nguồn'
        : 'Số lượng yêu cầu',
      dataIndex: 'requested_qty',
      width: isTransfer ? 200 : 145,
      align: isTransfer ? 'right' : 'left',
      render: (qty: number, r) =>
        isTransfer ? (
          <span className="font-semibold text-[#0F172A] tabular-nums">
            {qty} cuốn
          </span>
        ) : (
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
    ...(!isTransfer
      ? ([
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
        ] as NonNullable<TableProps<DraftLine>['columns']>)
      : []),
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
              Lập yêu cầu nhập kho mới từ nhà cung cấp và chọn danh sách SKU cần
              nhập.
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
            receipt_type: initialSourceIssueId
              ? 'INTERNAL_TRANSFER'
              : 'SUPPLIER',
            source_issue_id: initialSourceIssueId,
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
                onChange={(nextType: ReceiptType) => {
                  form.setFieldsValue({
                    warehouse_id: undefined,
                    supplier_id: undefined,
                    source_issue_id: undefined,
                  })
                  setLines([])
                  setLineError(null)
                  if (nextType === 'INTERNAL_TRANSFER') {
                    void eligibleIssuesQuery.refetch()
                  }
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

            {isTransfer && (
              <Form.Item
                name="source_issue_id"
                label="Yêu cầu xuất chuyển kho nguồn"
                rules={[
                  {
                    required: true,
                    message: 'Vui lòng chọn yêu cầu xuất chuyển kho nguồn.',
                  },
                ]}
              >
                <Select
                  showSearch
                  optionFilterProp="label"
                  loading={eligibleIssuesQuery.isLoading}
                  placeholder="Chọn phiếu xuất chuyển kho đã hoàn tất"
                  onChange={(val: string) => applySourceIssue(val)}
                  options={(eligibleIssuesQuery.data ?? []).map((i) => ({
                    value: i.id,
                    label: `${i.issue_code} (${i.source_warehouse_code} → ${i.destination_warehouse_code} · ${i.total_issued_qty} cuốn)`,
                  }))}
                />
              </Form.Item>
            )}

            <Form.Item
              name="warehouse_id"
              label="Kho nhập"
              rules={[{ required: true, message: 'Vui lòng chọn kho nhập.' }]}
            >
              <Select
                disabled={isTransfer}
                placeholder={
                  isTransfer
                    ? 'Tự động khóa theo kho đích của phiếu xuất nguồn'
                    : 'Chọn kho đang hoạt động'
                }
                options={(warehousesQuery.data?.data ?? []).map((w) => ({
                  value: w.id,
                  label: `${w.code} – ${w.name}`,
                }))}
              />
            </Form.Item>

            {receiptType === 'SUPPLIER' && (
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

          {isTransfer &&
            !eligibleIssuesQuery.isLoading &&
            (eligibleIssuesQuery.data?.length ?? 0) === 0 && (
              <Alert
                type="info"
                showIcon
                className="mb-4"
                message="Chưa có yêu cầu xuất chuyển kho nào sẵn sàng để tạo phiếu nhập."
                description="Chỉ những yêu cầu xuất chuyển kho nội bộ đã Hoàn thành hoặc Đã đóng phần còn lại (có số lượng thực xuất > 0) và chưa có phiếu nhập liên kết mới hiển thị tại đây."
              />
            )}

          {isTransfer && selectedSourceIssue && (
            <Alert
              type="info"
              showIcon
              className="mb-4"
              message={`Đang liên kết với phiếu xuất ${selectedSourceIssue.issue_code}`}
              description={`Xuất từ ${selectedSourceIssue.source_warehouse_code} – ${selectedSourceIssue.source_warehouse_name} đến ${selectedSourceIssue.destination_warehouse_code} – ${selectedSourceIssue.destination_warehouse_name}. Kho nhập và danh sách SKU được tự động đồng bộ theo số lượng thực xuất.`}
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
              {isTransfer
                ? 'Danh sách SKU và số lượng được tự động nạp theo số lượng thực xuất của yêu cầu chuyển kho nguồn.'
                : 'Chọn các ấn phẩm vật lý từ danh mục và nhập số lượng yêu cầu.'}
            </p>
          </div>
          {!isTransfer && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => setDrawerOpen(true)}
            >
              Chọn SKU từ danh mục
            </Button>
          )}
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
            emptyText: isTransfer
              ? 'Vui lòng chọn yêu cầu xuất chuyển kho nguồn ở phần Thông tin chung để nạp danh sách SKU.'
              : 'Chưa có SKU nào. Nhấn "Chọn SKU từ danh mục" để thêm ấn phẩm.',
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
