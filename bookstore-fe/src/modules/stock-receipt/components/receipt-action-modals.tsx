import { useEffect, useState } from 'react'
import { Alert, App, Form, Input, InputNumber, Modal } from 'antd'
import { isApiError } from '../../../lib/api/client'
import {
  useCancelStockReceipt,
  useCloseStockReceipt,
  useCompleteReceiptBatch,
  useCreateReceiptBatch,
  useReviewStockReceipt,
  useStopTransferReceipt,
  useSubmitStockReceipt,
} from '../queries'
import type { StockReceiptBatch, StockReceiptDetail } from '../types'

function errMsg(error: unknown, fallback: string) {
  return isApiError(error) ? error.message : fallback
}

export function SubmitReceiptModal({
  receipt,
  open,
  onClose,
}: {
  receipt: StockReceiptDetail
  open: boolean
  onClose: () => void
}) {
  const { message } = App.useApp()
  const mutation = useSubmitStockReceipt(receipt.id)

  async function submit() {
    try {
      await mutation.mutateAsync(receipt.version)
      message.success(`Đã gửi duyệt yêu cầu ${receipt.receipt_code}.`)
      mutation.reset()
      onClose()
    } catch {
      // handled by Alert
    }
  }

  return (
    <Modal
      open={open}
      onCancel={() => {
        mutation.reset()
        onClose()
      }}
      title="Gửi duyệt yêu cầu nhập kho"
      okText="Xác nhận gửi duyệt"
      cancelText="Hủy bỏ"
      okButtonProps={{ loading: mutation.isPending }}
      onOk={submit}
      destroyOnHidden
    >
      {mutation.error && (
        <Alert
          type="error"
          showIcon
          className="mb-4"
          message={errMsg(mutation.error, 'Không thể gửi duyệt yêu cầu.')}
        />
      )}
      <p className="text-sm text-[#475569]">
        Xác nhận gửi duyệt yêu cầu{' '}
        <strong className="mono text-[#0F172A]">{receipt.receipt_code}</strong>?
      </p>
      <p className="mt-2 text-xs text-[#475569]">
        Sau khi gửi duyệt, trạng thái yêu cầu sẽ chuyển sang{' '}
        <strong>Chờ duyệt</strong> và không thể chỉnh sửa danh sách SKU.
      </p>
    </Modal>
  )
}

export function ApproveReceiptModal({
  receipt,
  open,
  onClose,
}: {
  receipt: StockReceiptDetail
  open: boolean
  onClose: () => void
}) {
  const { message } = App.useApp()
  const [form] = Form.useForm<{ note?: string }>()
  const mutation = useReviewStockReceipt(receipt.id)

  async function submit() {
    const { note } = await form.validateFields()
    try {
      await mutation.mutateAsync({
        version: receipt.version,
        decision: 'APPROVED',
        note: note?.trim() || null,
      })
      message.success(`Đã phê duyệt yêu cầu ${receipt.receipt_code}.`)
      form.resetFields()
      mutation.reset()
      onClose()
    } catch {
      // handled by Alert
    }
  }

  return (
    <Modal
      open={open}
      onCancel={() => {
        form.resetFields()
        mutation.reset()
        onClose()
      }}
      title="Phê duyệt yêu cầu nhập kho"
      okText="Phê duyệt"
      cancelText="Hủy bỏ"
      okButtonProps={{
        loading: mutation.isPending,
        className: '!bg-[#006A63] hover:!bg-[#00554f]',
      }}
      onOk={submit}
      destroyOnHidden
    >
      {mutation.error && (
        <Alert
          type="error"
          showIcon
          className="mb-4"
          message={errMsg(mutation.error, 'Không thể phê duyệt yêu cầu.')}
        />
      )}
      <p className="mb-4 text-sm text-[#475569]">
        Phê duyệt yêu cầu{' '}
        <strong className="mono text-[#0F172A]">{receipt.receipt_code}</strong>{' '}
        với số lượng được duyệt bằng số lượng yêu cầu.
      </p>
      <Form form={form} layout="vertical">
        <Form.Item
          name="note"
          label="Ghi chú phê duyệt (không bắt buộc)"
          className="!mb-0"
        >
          <Input.TextArea
            rows={2}
            placeholder="Nhập ghi chú..."
            maxLength={1000}
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}

export function RejectReceiptModal({
  receipt,
  open,
  onClose,
}: {
  receipt: StockReceiptDetail
  open: boolean
  onClose: () => void
}) {
  const { message } = App.useApp()
  const [form] = Form.useForm<{ note: string }>()
  const mutation = useReviewStockReceipt(receipt.id)

  async function submit() {
    const { note } = await form.validateFields()
    try {
      await mutation.mutateAsync({
        version: receipt.version,
        decision: 'REJECTED',
        note: note.trim(),
      })
      message.success(`Đã từ chối yêu cầu ${receipt.receipt_code}.`)
      form.resetFields()
      mutation.reset()
      onClose()
    } catch {
      // handled by Alert
    }
  }

  return (
    <Modal
      open={open}
      onCancel={() => {
        form.resetFields()
        mutation.reset()
        onClose()
      }}
      title="Từ chối yêu cầu nhập kho"
      okText="Xác nhận từ chối"
      cancelText="Hủy bỏ"
      okButtonProps={{ danger: true, loading: mutation.isPending }}
      onOk={submit}
      destroyOnHidden
    >
      {mutation.error && (
        <Alert
          type="error"
          showIcon
          className="mb-4"
          message={errMsg(mutation.error, 'Không thể từ chối yêu cầu.')}
        />
      )}
      <p className="mb-4 text-sm text-[#475569]">
        Từ chối yêu cầu{' '}
        <strong className="mono text-[#0F172A]">{receipt.receipt_code}</strong>.
      </p>
      <Form form={form} layout="vertical">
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
          <Input.TextArea
            rows={3}
            placeholder="Nhập lý do từ chối..."
            maxLength={1000}
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}

export function CancelReceiptModal({
  receipt,
  open,
  onClose,
}: {
  receipt: StockReceiptDetail
  open: boolean
  onClose: () => void
}) {
  const { message } = App.useApp()
  const [form] = Form.useForm<{ reason: string }>()
  const mutation = useCancelStockReceipt(receipt.id)

  async function submit() {
    const { reason } = await form.validateFields()
    try {
      await mutation.mutateAsync({
        version: receipt.version,
        reason: reason.trim(),
      })
      message.success(`Đã hủy yêu cầu ${receipt.receipt_code}.`)
      form.resetFields()
      mutation.reset()
      onClose()
    } catch {
      // handled by Alert
    }
  }

  return (
    <Modal
      open={open}
      onCancel={() => {
        form.resetFields()
        mutation.reset()
        onClose()
      }}
      title="Hủy yêu cầu nhập kho"
      okText="Xác nhận hủy"
      cancelText="Đóng"
      okButtonProps={{ danger: true, loading: mutation.isPending }}
      onOk={submit}
      destroyOnHidden
    >
      {mutation.error && (
        <Alert
          type="error"
          showIcon
          className="mb-4"
          message={errMsg(mutation.error, 'Không thể hủy yêu cầu.')}
        />
      )}
      <p className="mb-4 text-sm text-[#475569]">
        Xác nhận hủy yêu cầu{' '}
        <strong className="mono text-[#0F172A]">{receipt.receipt_code}</strong>?
      </p>
      <Form form={form} layout="vertical">
        <Form.Item
          name="reason"
          label="Lý do hủy"
          className="!mb-0"
          rules={[
            {
              required: true,
              whitespace: true,
              message: 'Vui lòng nhập lý do hủy yêu cầu.',
            },
          ]}
        >
          <Input.TextArea
            rows={3}
            placeholder="Nhập lý do hủy yêu cầu..."
            maxLength={1000}
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}

export function StopTransferModal({
  receipt,
  open,
  onClose,
}: {
  receipt: StockReceiptDetail
  open: boolean
  onClose: () => void
}) {
  const { message } = App.useApp()
  const [form] = Form.useForm<{ reason: string }>()
  const mutation = useStopTransferReceipt(receipt.id)
  const unissuedQty = receipt.summary.source_unissued ?? 0
  const inTransitQty = receipt.summary.in_transit ?? 0

  async function submit() {
    const { reason } = await form.validateFields()
    try {
      await mutation.mutateAsync({
        version: receipt.version,
        reason: reason.trim(),
      })
      message.success(
        `Đã ngừng nhận thêm ${unissuedQty} đơn vị chưa xuất từ kho nguồn.`,
      )
      form.resetFields()
      mutation.reset()
      onClose()
    } catch {
      // handled by Alert
    }
  }

  return (
    <Modal
      open={open}
      onCancel={() => {
        form.resetFields()
        mutation.reset()
        onClose()
      }}
      title="Ngừng nhận thêm hàng chuyển kho"
      okText="Xác nhận ngừng nhận thêm"
      cancelText="Hủy bỏ"
      okButtonProps={{ danger: true, loading: mutation.isPending }}
      onOk={submit}
      destroyOnHidden
    >
      {mutation.error && (
        <Alert
          type="error"
          showIcon
          className="mb-4"
          message={errMsg(
            mutation.error,
            'Không thể ngừng nhận thêm cho yêu cầu chuyển kho này.',
          )}
        />
      )}
      <Alert
        type="warning"
        showIcon
        className="mb-4"
        message={`Đóng ngay ${unissuedQty} đơn vị chưa xuất tại kho nguồn`}
        description={
          inTransitQty > 0
            ? `Phiếu xuất liên kết (${receipt.source_issue_code ?? 'kho nguồn'}) sẽ bị khóa để không tạo thêm lô xuất mới. Bạn vẫn cần hoàn tất nhận đủ ${inTransitQty} đơn vị đang trên đường vận chuyển.`
            : `Phiếu xuất liên kết (${receipt.source_issue_code ?? 'kho nguồn'}) sẽ bị khóa để không tạo thêm lô xuất mới.`
        }
      />
      <Form form={form} layout="vertical">
        <Form.Item
          name="reason"
          label="Lý do ngừng nhận thêm"
          className="!mb-0"
          rules={[
            {
              required: true,
              whitespace: true,
              message: 'Vui lòng nhập lý do ngừng nhận thêm.',
            },
          ]}
        >
          <Input.TextArea
            rows={3}
            placeholder="Ví dụ: Kho đích thay đổi nhu cầu, chỉ nhận lô đang vận chuyển..."
            maxLength={1000}
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}

export function CloseRemainingModal({
  receipt,
  open,
  onClose,
}: {
  receipt: StockReceiptDetail
  open: boolean
  onClose: () => void
}) {
  const { message } = App.useApp()
  const [form] = Form.useForm<{ reason: string }>()
  const mutation = useCloseStockReceipt(receipt.id)
  const remainingItems = receipt.items.filter((i) => i.remaining_qty > 0)

  async function submit() {
    const { reason } = await form.validateFields()
    try {
      await mutation.mutateAsync({
        version: receipt.version,
        reason: reason.trim(),
      })
      message.success(
        `Đã đóng phần còn lại của yêu cầu ${receipt.receipt_code}.`,
      )
      form.resetFields()
      mutation.reset()
      onClose()
    } catch {
      // handled by Alert
    }
  }

  return (
    <Modal
      open={open}
      onCancel={() => {
        form.resetFields()
        mutation.reset()
        onClose()
      }}
      title="Đóng phần còn lại của yêu cầu"
      okText="Xác nhận đóng"
      cancelText="Hủy bỏ"
      okButtonProps={{ loading: mutation.isPending }}
      onOk={submit}
      destroyOnHidden
    >
      {mutation.error && (
        <Alert
          type="error"
          showIcon
          className="mb-4"
          message={errMsg(mutation.error, 'Không thể đóng phần còn lại.')}
        />
      )}
      <div className="mb-4 space-y-1.5 rounded-lg border border-[#E2E8F0] bg-slate-50 p-3 text-xs">
        <div className="font-semibold text-[#0F172A]">
          Số lượng còn thiếu sẽ được đóng:
        </div>
        {remainingItems.map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between gap-2 text-[#475569]"
          >
            <span>
              <strong className="mono text-[#0F172A]">{item.sku}</strong> –{' '}
              {item.product_title}
            </span>
            <span className="font-semibold text-orange-700 tabular-nums">
              {item.remaining_qty}
            </span>
          </div>
        ))}
      </div>
      <Form form={form} layout="vertical">
        <Form.Item
          name="reason"
          label="Lý do đóng phần còn lại"
          className="!mb-0"
          rules={[
            {
              required: true,
              whitespace: true,
              message: 'Vui lòng nhập lý do đóng phần còn lại.',
            },
          ]}
        >
          <Input.TextArea
            rows={3}
            placeholder="Nhập lý do đóng phần còn lại..."
            maxLength={1000}
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}

export function CreateBatchModal({
  receipt,
  open,
  onClose,
}: {
  receipt: StockReceiptDetail
  open: boolean
  onClose: () => void
}) {
  const { message } = App.useApp()
  const mutation = useCreateReceiptBatch(receipt.id)
  const availableItems = receipt.items
    .map((item) => ({
      ...item,
      available: Math.max(0, item.remaining_qty - item.in_progress_qty),
    }))
    .filter((i) => i.available > 0)

  const [qtys, setQtys] = useState<Record<string, number>>({})
  const [note, setNote] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      const initial: Record<string, number> = {}
      for (const item of availableItems) initial[item.id] = item.available
      setQtys(initial)
      setNote('')
      setLocalError(null)
      mutation.reset()
    }
  }, [open, receipt.id])

  async function submit() {
    const items = availableItems
      .map((item) => ({
        receipt_item_id: item.id,
        planned_qty: qtys[item.id] ?? 0,
        note: null,
      }))
      .filter((x) => x.planned_qty > 0)

    if (items.length === 0) {
      setLocalError(
        'Vui lòng nhập số lượng kế hoạch lớn hơn 0 cho ít nhất một SKU.',
      )
      return
    }
    setLocalError(null)
    try {
      await mutation.mutateAsync({ note: note.trim() || null, items })
      message.success('Đã tạo lô nhập mới thành công.')
      onClose()
    } catch {
      // handled by Alert
    }
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title="Tạo lô nhập mới"
      okText="Tạo lô nhập"
      cancelText="Hủy bỏ"
      width={640}
      okButtonProps={{
        loading: mutation.isPending,
        disabled: availableItems.length === 0,
        className: '!bg-[#006A63] hover:!bg-[#00554f]',
      }}
      onOk={submit}
      destroyOnHidden
    >
      {(localError || mutation.error) && (
        <Alert
          type="error"
          showIcon
          className="mb-4"
          message={
            localError || errMsg(mutation.error, 'Không thể tạo lô nhập mới.')
          }
        />
      )}

      {availableItems.length === 0 ? (
        <Alert
          type="info"
          showIcon
          message="Tất cả SKU đã được lập lô nhập hoặc đã nhập đủ số lượng."
        />
      ) : (
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#0F172A]">
              Chọn dòng SKU và số lượng kế hoạch *
            </div>
            {availableItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-slate-50/70 p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[#0F172A]">
                    {item.product_title}
                  </div>
                  <div className="mt-0.5 text-xs text-[#475569]">
                    <span className="mono">{item.sku}</span> • Còn lại khả dụng:{' '}
                    <strong className="text-orange-700">
                      {item.available}
                    </strong>
                  </div>
                </div>
                <InputNumber
                  min={0}
                  max={item.available}
                  precision={0}
                  value={qtys[item.id] ?? 0}
                  onChange={(val) =>
                    setQtys((prev) => ({
                      ...prev,
                      [item.id]: Number(val ?? 0),
                    }))
                  }
                  className="w-28"
                />
              </div>
            ))}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
              Ghi chú lô nhập
            </label>
            <Input.TextArea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Nhập ghi chú (không bắt buộc)..."
              maxLength={1000}
            />
          </div>
        </div>
      )}
    </Modal>
  )
}

export function CompleteBatchModal({
  receiptId,
  batch,
  open,
  onClose,
}: {
  receiptId: string
  batch: StockReceiptBatch | null
  open: boolean
  onClose: () => void
}) {
  const { message } = App.useApp()
  const mutation = useCompleteReceiptBatch(receiptId)
  const [qtys, setQtys] = useState<Record<string, number>>({})
  const [note, setNote] = useState('')

  useEffect(() => {
    if (open && batch) {
      const initial: Record<string, number> = {}
      for (const item of batch.items) initial[item.id] = item.planned_qty
      setQtys(initial)
      setNote(batch.note ?? '')
      mutation.reset()
    }
  }, [open, batch?.id])

  async function submit() {
    if (!batch) return
    try {
      await mutation.mutateAsync({
        batchId: batch.id,
        version: batch.version,
        note: note.trim() || null,
        items: batch.items.map((item) => ({
          batch_item_id: item.id,
          actual_qty: qtys[item.id] ?? 0,
          note: null,
        })),
      })
      message.success(
        `Đã hoàn tất lô nhập ${batch.batch_code} và cộng tồn kho.`,
      )
      onClose()
    } catch {
      // handled by Alert
    }
  }

  return (
    <Modal
      open={open && Boolean(batch)}
      onCancel={onClose}
      title={
        batch ? `Hoàn tất nhận hàng – ${batch.batch_code}` : 'Hoàn tất lô nhập'
      }
      okText="Xác nhận nhập kho"
      cancelText="Hủy bỏ"
      width={620}
      okButtonProps={{
        loading: mutation.isPending,
        className: '!bg-[#006A63] hover:!bg-[#00554f]',
      }}
      onOk={submit}
      destroyOnHidden
    >
      {mutation.error && (
        <Alert
          type="error"
          showIcon
          className="mb-4"
          message={errMsg(mutation.error, 'Không thể hoàn tất lô nhập.')}
        />
      )}
      {batch && (
        <div className="space-y-4">
          <p className="text-xs text-[#475569]">
            Xác nhận số lượng thực nhận cho từng SKU. Khi hoàn tất, hệ thống sẽ
            tự động cộng tồn kho và ghi nhận biến động kho.
          </p>
          <div className="space-y-2">
            {batch.items.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-slate-50/70 p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[#0F172A]">
                    {item.product_title}
                  </div>
                  <div className="mt-0.5 text-xs text-[#475569]">
                    <span className="mono">{item.sku}</span> • Kế hoạch:{' '}
                    <strong>{item.planned_qty}</strong>
                  </div>
                </div>
                <InputNumber
                  min={0}
                  max={item.planned_qty}
                  precision={0}
                  value={qtys[item.id] ?? 0}
                  onChange={(val) =>
                    setQtys((prev) => ({
                      ...prev,
                      [item.id]: Number(val ?? 0),
                    }))
                  }
                  className="w-28"
                />
              </div>
            ))}
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
              Ghi chú kiểm đếm
            </label>
            <Input.TextArea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú kiểm đếm thực tế..."
              maxLength={1000}
            />
          </div>
        </div>
      )}
    </Modal>
  )
}
