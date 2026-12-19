import { useEffect, useRef, useState } from 'react'
import { Alert, App, Button, Modal, Spin } from 'antd'
import { ExclamationCircleOutlined } from '@ant-design/icons'

import { isApiError } from '../../../lib/api/client'
import { categoryApi } from '../api'
import { useDeactivateCategory } from '../queries'
import type { CategoryDetail } from '../types'

// ========================================
// 1. Component props and confirmation state
// ========================================

interface CategoryDeactivateModalProps {
  categoryId: string
  onClose: () => void
  onRefresh: () => void
}

type ConfirmationState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'inactive'; name: string }
  | { kind: 'blocked'; name: string; count: number }
  | { kind: 'ready'; snapshot: CategoryDetail }

// ========================================
// 2. Check the current version and active children
// ========================================

async function loadConfirmation(id: string): Promise<ConfirmationState> {
  const snapshot = await categoryApi.get(id)
  const { name, status } = snapshot.data

  if (status === 'INACTIVE') {
    return { kind: 'inactive', name }
  }

  // Check all direct children, independent of the visible filters and page.
  const children = await categoryApi.list({
    parent_id: id,
    status: 'ACTIVE',
    page: 1,
    limit: 1,
  })

  if (children.meta.total > 0) {
    return { kind: 'blocked', name, count: children.meta.total }
  }

  return { kind: 'ready', snapshot }
}

function getErrorMessage(error: unknown): string {
  if (isApiError(error)) {
    if (
      error.status === 412 ||
      error.status === 428 ||
      error.code === 'STALE_VERSION'
    ) {
      return 'Phiên bản danh mục đã thay đổi. Vui lòng tải lại và xác nhận lại.'
    }

    if (error.status === 404) {
      return 'Không tìm thấy danh mục. Vui lòng tải lại danh sách.'
    }

    if (error.status === 403) {
      return 'Bạn không có quyền thực hiện thao tác này.'
    }
  }

  return error instanceof Error
    ? error.message
    : 'Không thể xử lý yêu cầu. Vui lòng tải lại để kiểm tra trạng thái.'
}

// ========================================
// 3. Category deactivation modal
// ========================================

export function CategoryDeactivateModal({
  categoryId,
  onClose,
  onRefresh,
}: CategoryDeactivateModalProps) {
  const { message } = App.useApp()
  const deactivate = useDeactivateCategory()
  const [state, setState] = useState<ConfirmationState>({ kind: 'loading' })
  const [revision, setRevision] = useState(0)
  const submitting = useRef(false)

  useEffect(() => {
    let active = true
    setState({ kind: 'loading' })

    loadConfirmation(categoryId)
      .then((result) => {
        if (active) setState(result)
      })
      .catch((error: unknown) => {
        if (active) setState({ kind: 'error', message: getErrorMessage(error) })
      })

    return () => {
      active = false
    }
  }, [categoryId, revision])

  function handleClose() {
    if (submitting.current) return
    if (
      state.kind === 'inactive' ||
      state.kind === 'error' ||
      state.kind === 'blocked'
    ) {
      onRefresh()
    }
    onClose()
  }

  function handleReload() {
    if (submitting.current) return
    setState({ kind: 'loading' })
    setRevision((value) => value + 1)
  }

  // ========================================
  // 4. API-009: Deactivate category
  // ========================================

  async function handleConfirm() {
    if (state.kind !== 'ready' || submitting.current) return

    const { data, etag } = state.snapshot
    if (data.id !== categoryId || data.status !== 'ACTIVE') return

    submitting.current = true

    try {
      await deactivate.mutateAsync({
        id: data.id,
        input: {},
        ifMatch: etag,
      })

      message.success(`Đã ngừng sử dụng danh mục “${data.name}”.`)
      onClose()
    } catch (error) {
      // A new child or an edit can occur between opening and confirming.
      setState({ kind: 'error', message: getErrorMessage(error) })
    } finally {
      submitting.current = false
    }
  }

  // ========================================
  // 5. Render modal
  // ========================================

  return (
    <Modal
      open
      centered
      width={500}
      title={
        <div className="flex items-center gap-2">
          <ExclamationCircleOutlined
            className="text-xl"
            style={{ color: state.kind === 'blocked' ? '#DC2626' : '#D97706' }}
          />
          <span>Ngừng sử dụng danh mục</span>
        </div>
      }
      onCancel={handleClose}
      closable={!deactivate.isPending}
      keyboard={!deactivate.isPending}
      maskClosable={false}
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={handleClose} disabled={deactivate.isPending}>
            {state.kind === 'ready' ? 'Hủy bỏ' : 'Đóng'}
          </Button>

          {(state.kind === 'error' || state.kind === 'blocked') && (
            <Button onClick={handleReload}>Tải lại</Button>
          )}

          {state.kind === 'ready' && (
            <Button
              danger
              type="primary"
              loading={deactivate.isPending}
              onClick={handleConfirm}
            >
              Ngừng sử dụng
            </Button>
          )}
        </div>
      }
    >
      <div className="py-4">
        {state.kind === 'loading' && (
          <div
            className="flex items-center justify-center gap-3 py-6"
            role="status"
          >
            <Spin size="small" />
            <span>Đang kiểm tra danh mục…</span>
          </div>
        )}

        {state.kind === 'error' && (
          <Alert type="error" showIcon message={state.message} />
        )}

        {state.kind === 'inactive' && (
          <Alert
            type="info"
            showIcon
            message={`Danh mục “${state.name}” đã ngừng sử dụng.`}
          />
        )}

        {state.kind === 'blocked' && (
          <Alert
            type="error"
            style={{ backgroundColor: '#FEF2F2', borderColor: '#FECACA' }}
            showIcon
            message={
              <span className="text-red-800">
                Không thể ngừng sử dụng danh mục “{state.name}”.
              </span>
            }
            description={
              <span className="text-red-800">
                Danh mục này còn <strong>{state.count}</strong> danh mục con
                đang sử dụng. Vui lòng ngừng sử dụng các danh mục con trước.
              </span>
            }
          />
        )}

        {state.kind === 'ready' && (
          <div className="flex flex-col gap-3 text-sm leading-6 text-[#475569]">
            <p className="m-0 break-words text-[#0F172A]">
              Bạn có chắc muốn ngừng sử dụng danh mục{' '}
              <strong>“{state.snapshot.data.name}”</strong>?
            </p>
            <p className="m-0">
              Các ấn phẩm hiện có vẫn giữ liên kết với danh mục này. Khi tạo ấn
              phẩm mới, bạn sẽ không thể chọn danh mục đã ngừng sử dụng.
            </p>
            <p className="m-0">
              Thao tác này không xóa danh mục và không làm thay đổi tồn kho.
            </p>
          </div>
        )}
      </div>
    </Modal>
  )
}
