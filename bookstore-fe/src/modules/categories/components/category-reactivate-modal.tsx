import { useEffect, useRef, useState } from 'react'
import { Alert, App, Button, Modal, Spin } from 'antd'
import { CheckCircleOutlined } from '@ant-design/icons'
import { isApiError } from '../../../lib/api/client'
import { categoryApi } from '../api'
import { useReactivateCategory, useRefreshCategories } from '../queries'
import type { CategoryDetail } from '../types'

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; snapshot: CategoryDetail }
  | { kind: 'blocked' | 'error'; message: string }

async function inspectCategory(id: string): Promise<State> {
  const snapshot = await categoryApi.get(id)
  const { name, status, parent_id } = snapshot.data
  if (status !== 'INACTIVE') {
    return { kind: 'blocked', message: `Danh mục “${name}” đang hoạt động.` }
  }
  if (parent_id != null) {
    const parent = await categoryApi.get(parent_id)
    if (parent.data.status !== 'ACTIVE') {
      return {
        kind: 'blocked',
        message: `Hãy kích hoạt danh mục cha “${parent.data.name}” trước khi kích hoạt lại “${name}”.`,
      }
    }
  }
  if (!snapshot.etag)
    throw new Error('Không lấy được phiên bản danh mục. Vui lòng tải lại.')
  return { kind: 'ready', snapshot }
}

function explain(error: unknown) {
  if (isApiError(error) && [412, 428].includes(error.status)) {
    return 'Danh mục đã thay đổi. Vui lòng tải lại và kiểm tra trước khi xác nhận.'
  }
  return error instanceof Error
    ? error.message
    : 'Không thể xử lý yêu cầu. Vui lòng tải lại.'
}

export function CategoryReactivateModal({
  categoryId,
  onClose,
}: {
  categoryId: string
  onClose: () => void
}) {
  const { message } = App.useApp()
  const refresh = useRefreshCategories()
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [revision, setRevision] = useState(0)
  const submitting = useRef(false)
  const mutation = useReactivateCategory()

  useEffect(() => {
    let current = true
    inspectCategory(categoryId).then(
      (result) => {
        if (current) setState(result)
      },
      (error: unknown) => {
        if (current) setState({ kind: 'error', message: explain(error) })
      },
    )
    return () => {
      current = false
    }
  }, [categoryId, revision])

  function close() {
    if (submitting.current) return
    if (state.kind === 'blocked' || state.kind === 'error') void refresh()
    onClose()
  }

  async function confirm() {
    if (
      state.kind !== 'ready' ||
      submitting.current ||
      state.snapshot.data.id !== categoryId
    )
      return
    submitting.current = true
    try {
      await mutation.mutateAsync(state.snapshot)
      message.success(
        `Đã kích hoạt lại danh mục “${state.snapshot.data.name}”.`,
      )
      onClose()
    } catch (error) {
      setState({ kind: 'error', message: explain(error) })
    } finally {
      submitting.current = false
    }
  }

  const problem = state.kind === 'blocked' || state.kind === 'error'
  return (
    <Modal
      open
      centered
      width={500}
      onCancel={close}
      closable={!mutation.isPending}
      keyboard={!mutation.isPending}
      maskClosable={!mutation.isPending}
      title={
        <span className="flex items-center gap-2">
          <CheckCircleOutlined style={{ color: '#15803D' }} />
          Kích hoạt lại danh mục
        </span>
      }
      footer={
        <>
          <Button disabled={mutation.isPending} onClick={close}>
            {problem ? 'Đóng' : 'Hủy bỏ'}
          </Button>
          {problem && (
            <Button
              onClick={() => {
                setState({ kind: 'loading' })
                setRevision((v) => v + 1)
              }}
            >
              Tải lại
            </Button>
          )}
          {state.kind === 'ready' && (
            <Button
              type="primary"
              style={{ backgroundColor: '#15803D' }}
              loading={mutation.isPending}
              onClick={confirm}
            >
              Kích hoạt lại
            </Button>
          )}
        </>
      }
    >
      {state.kind === 'loading' && (
        <div className="py-6 text-center">
          <Spin />
        </div>
      )}
      {problem && <Alert type="error" showIcon message={state.message} />}
      {state.kind === 'ready' && (
        <div className="flex flex-col gap-3 py-3">
          <p>
            Bạn có muốn kích hoạt lại danh mục{' '}
            <strong>“{state.snapshot.data.name}”</strong>?
          </p>
          <p>
            Bạn sẽ có thể chọn danh mục này khi tạo ấn phẩm mới. Các danh mục
            con vẫn giữ nguyên trạng thái.
          </p>
        </div>
      )}
    </Modal>
  )
}
