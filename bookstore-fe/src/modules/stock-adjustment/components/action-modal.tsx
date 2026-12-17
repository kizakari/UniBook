import { useState, type ReactNode } from 'react'
import { Alert, Input, Modal } from 'antd'
import { isApiError } from '../../../lib/api/client'

export interface ActionModalConfig {
  title: string
  okText: string
  okKind?: 'primary' | 'danger' | 'success'
  body: ReactNode
  /** Ô ghi chú; `required` thì bắt buộc nhập (lý do từ chối, lý do hủy). */
  note?: { label: string; required?: boolean; requiredMessage?: string }
  onConfirm: (note: string) => Promise<unknown>
}

/** Hộp xác nhận gửi duyệt / phê duyệt / từ chối / hủy (Stitch WH-09). */
export function ActionModal({
  config,
  onClose,
}: {
  config: ActionModalConfig | null
  onClose: () => void
}) {
  const [note, setNote] = useState('')
  const [touched, setTouched] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<unknown>(null)

  const close = () => {
    if (pending) return
    setNote('')
    setTouched(false)
    setError(null)
    onClose()
  }

  const missing = Boolean(config?.note?.required && !note.trim())

  async function confirm() {
    if (!config) return
    setTouched(true)
    if (missing) return
    setPending(true)
    setError(null)
    try {
      await config.onConfirm(note.trim())
      setPending(false)
      setNote('')
      setTouched(false)
      onClose()
    } catch (e) {
      setPending(false)
      setError(e)
    }
  }

  const okStyle =
    config?.okKind === 'success'
      ? { background: '#10B981', borderColor: '#10B981' }
      : config?.okKind === 'primary'
        ? { background: '#006A63', borderColor: '#006A63' }
        : undefined

  return (
    <Modal
      title={config?.title}
      open={Boolean(config)}
      onCancel={close}
      onOk={confirm}
      okText={config?.okText}
      cancelText="Quay lại"
      okButtonProps={{
        danger: config?.okKind === 'danger',
        loading: pending,
        style: okStyle,
      }}
      cancelButtonProps={{ disabled: pending }}
      maskClosable={!pending}
      destroyOnHidden
    >
      <div className="space-y-4 text-sm text-[#0F172A]">
        {config?.body}
        {config?.note && (
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[#475569]">
              {config.note.label}
              {config.note.required && <span className="text-red-500"> *</span>}
            </span>
            <Input.TextArea
              rows={3}
              maxLength={1000}
              showCount
              value={note}
              status={touched && missing ? 'error' : undefined}
              onChange={(e) => setNote(e.target.value)}
            />
            {touched && missing && (
              <span className="mt-1 block text-xs text-red-500">
                {config.note.requiredMessage ?? 'Vui lòng nhập nội dung.'}
              </span>
            )}
          </label>
        )}
        {error != null && (
          <Alert
            type="error"
            showIcon
            message={
              isApiError(error)
                ? error.message
                : 'Không thể thực hiện thao tác.'
            }
          />
        )}
      </div>
    </Modal>
  )
}
