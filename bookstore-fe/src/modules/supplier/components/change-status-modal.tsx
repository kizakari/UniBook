import { Alert, App, Button, Form, Input, Modal } from 'antd'
import { ArrowRightOutlined } from '@ant-design/icons'
import { useQueryClient } from '@tanstack/react-query'
import { isApiError, isStaleError } from '../../../lib/api/client'
import { applyApiFieldErrors } from '../../../lib/api/form-errors'
import { supplierKeys, useChangeSupplierStatus } from '../queries'
import { SUPPLIER_STATUS_LABELS, type Supplier } from '../types'
import { SupplierStatusTag } from './supplier-status-tag'

interface ChangeStatusModalProps {
  supplier: Supplier
  open: boolean
  onClose: () => void
}

export function ChangeStatusModal({
  supplier,
  open,
  onClose,
}: ChangeStatusModalProps) {
  const { message } = App.useApp()
  const [form] = Form.useForm<{ reason: string }>()
  const mutation = useChangeSupplierStatus(supplier.id)
  const queryClient = useQueryClient()

  const target = supplier.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
  const deactivating = target === 'INACTIVE'

  async function submit() {
    const { reason } = await form.validateFields()
    try {
      await mutation.mutateAsync({
        input: { status: target, reason: reason.trim() },
        ifMatch: supplier.updated_at,
      })
      message.success(
        `Đã chuyển nhà cung cấp sang trạng thái ${SUPPLIER_STATUS_LABELS[target]}.`,
      )
      form.resetFields()
      mutation.reset()
      onClose()
    } catch (error) {
      applyApiFieldErrors(form, error)
    }
  }

  function close() {
    form.resetFields()
    mutation.reset()
    onClose()
  }

  const stale = isStaleError(mutation.error)

  return (
    <Modal
      open={open}
      onCancel={close}
      title={
        deactivating
          ? 'Ngừng hoạt động nhà cung cấp'
          : 'Kích hoạt lại nhà cung cấp'
      }
      okText="Xác nhận"
      cancelText="Hủy bỏ"
      okButtonProps={{ loading: mutation.isPending }}
      cancelButtonProps={{ disabled: mutation.isPending }}
      onOk={submit}
      destroyOnHidden
    >
      <div className="mb-4 space-y-2.5 rounded-lg border border-[#E2E8F0] bg-slate-50 p-3.5 text-xs">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[#475569]">Mã nhà cung cấp</span>
          <span className="mono font-semibold text-[#0F172A]">
            {supplier.code}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-[#475569]">Tên nhà cung cấp</span>
          <span className="text-right font-semibold text-[#0F172A]">
            {supplier.name}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] pt-2">
          <span className="text-[#475569]">Trạng thái</span>
          <div className="flex items-center gap-2">
            <SupplierStatusTag status={supplier.status} />
            <ArrowRightOutlined className="text-[#475569]" />
            <SupplierStatusTag status={target} />
          </div>
        </div>
      </div>

      {deactivating && (
        <Alert
          type="warning"
          showIcon
          className="mb-4"
          message="Không thể ngừng hoạt động nếu nhà cung cấp vẫn còn yêu cầu nhập kho đang mở. Nhà cung cấp ngừng hoạt động vẫn được giữ nguyên trong lịch sử giao dịch."
        />
      )}

      {mutation.error && (
        <Alert
          type="error"
          showIcon
          className="mb-4"
          message={
            isApiError(mutation.error)
              ? mutation.error.message
              : 'Không thể đổi trạng thái nhà cung cấp.'
          }
          action={
            stale ? (
              <Button
                size="small"
                onClick={() => {
                  close()
                  void queryClient.invalidateQueries({
                    queryKey: supplierKeys.detail(supplier.id),
                  })
                }}
              >
                Tải lại
              </Button>
            ) : undefined
          }
        />
      )}

      <Form form={form} layout="vertical">
        <Form.Item
          name="reason"
          label="Lý do thay đổi"
          className="!mb-0"
          rules={[
            {
              required: true,
              whitespace: true,
              message: 'Vui lòng nhập lý do thay đổi trạng thái.',
            },
            { max: 500, message: 'Lý do tối đa 500 ký tự.' },
          ]}
        >
          <Input.TextArea
            rows={3}
            placeholder="Nhập lý do thay đổi trạng thái nhà cung cấp..."
            maxLength={500}
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}
