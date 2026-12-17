import { App, Alert, Button, Form, Input, Modal } from 'antd'
import { useQueryClient } from '@tanstack/react-query'
import { isApiError, isStaleError } from '../../../lib/api/client'
import { applyApiFieldErrors } from '../../../lib/api/form-errors'
import { useChangeWarehouseStatus, warehouseKeys } from '../queries'
import { WAREHOUSE_STATUS_LABELS, type Warehouse } from '../types'
import { WarehouseStatusTag } from './warehouse-status-tag'

/** UC-WH-05 / API-030: đổi ACTIVE ↔ INACTIVE, bắt buộc nhập lý do. */
export function ChangeStatusModal({
  warehouse,
  open,
  onClose,
}: {
  warehouse: Warehouse
  open: boolean
  onClose: () => void
}) {
  const { message } = App.useApp()
  const [form] = Form.useForm<{ reason: string }>()
  const mutation = useChangeWarehouseStatus(warehouse.id)
  const queryClient = useQueryClient()
  const target = warehouse.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'

  async function submit() {
    const { reason } = await form.validateFields()
    try {
      await mutation.mutateAsync({
        input: { status: target, reason: reason.trim() },
        ifMatch: warehouse.updated_at,
      })
      message.success(
        `Đã chuyển kho sang "${WAREHOUSE_STATUS_LABELS[target]}".`,
      )
      close()
    } catch (error) {
      applyApiFieldErrors(form, error)
    }
  }

  function close() {
    form.resetFields()
    mutation.reset()
    onClose()
  }

  const error = mutation.error
  return (
    <Modal
      title="Đổi trạng thái kho"
      open={open}
      onCancel={close}
      onOk={submit}
      okText={target === 'INACTIVE' ? 'Ngừng hoạt động' : 'Kích hoạt lại'}
      okButtonProps={{
        danger: target === 'INACTIVE',
        loading: mutation.isPending,
      }}
      cancelText="Hủy"
      destroyOnHidden
    >
      <div className="mb-4 flex items-center gap-2 text-sm text-[#475569]">
        <WarehouseStatusTag status={warehouse.status} />
        <span>→</span>
        <WarehouseStatusTag status={target} />
      </div>
      {target === 'INACTIVE' && (
        <p className="mb-4 text-sm text-[#475569]">
          Kho chỉ ngừng hoạt động được khi không còn tồn kho và không có chứng
          từ nhập/xuất, kiểm kê hoặc điều chỉnh đang xử lý.
        </p>
      )}
      {error && (
        <Alert
          className="mb-4"
          type="error"
          showIcon
          message={
            isApiError(error) ? error.message : 'Không thể đổi trạng thái kho.'
          }
          action={
            isStaleError(error) ? (
              <Button
                size="small"
                onClick={() => {
                  void queryClient.invalidateQueries({
                    queryKey: warehouseKeys.detail(warehouse.id),
                  })
                  close()
                }}
              >
                Tải lại dữ liệu
              </Button>
            ) : undefined
          }
        />
      )}
      <Form form={form} layout="vertical" requiredMark={false}>
        <Form.Item
          label="Lý do"
          name="reason"
          rules={[
            {
              required: true,
              whitespace: true,
              message: 'Vui lòng nhập lý do.',
            },
          ]}
        >
          <Input.TextArea
            autoSize={{ minRows: 3, maxRows: 5 }}
            placeholder="Nhập lý do thay đổi trạng thái"
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}
