import { useEffect, useRef, useState } from 'react'
import { Alert, App, Button, Modal, Spin } from 'antd'
import { DeleteOutlined, ExclamationCircleOutlined } from '@ant-design/icons'

import { isApiError } from '../../../lib/api/client'
import { categoryApi } from '../api'
import { useDeleteCategory } from '../queries'
import type { CategoryDetail } from '../types'

interface CategoryDeleteModalProps {
  categoryId: string
  onClose: () => void
  onRefresh: () => void
}

type DeleteState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'active'; name: string }
  | { kind: 'blocked'; name: string; count: number }
  | { kind: 'ready'; snapshot: CategoryDetail }

async function loadDeleteConfirmation(id: string): Promise<DeleteState> {
  const snapshot = await categoryApi.get(id)

  if (snapshot.data.status !== 'INACTIVE') {
    return {
      kind: 'active',
      name: snapshot.data.name,
    }
  }

  const children = await categoryApi.list({
    parent_id: id,
    page: 1,
    limit: 1,
  })

  if (children.meta.total > 0) {
    return {
      kind: 'blocked',
      name: snapshot.data.name,
      count: children.meta.total,
    }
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
      return 'Không tìm thấy danh mục. Có thể danh mục đã được xóa trước đó.'
    }

    if (error.status === 403) {
      return 'Bạn không có quyền thực hiện thao tác này.'
    }

    if (error.status === 409 && error.message) {
      return error.message
    }
  }

  return error instanceof Error
    ? error.message
    : 'Không thể xóa danh mục. Vui lòng tải lại để kiểm tra.'
}

export function CategoryDeleteModal({
  categoryId,
  onClose,
  onRefresh,
}: CategoryDeleteModalProps) {
  const { message } = App.useApp()
  const remove = useDeleteCategory()
  const [state, setState] = useState<DeleteState>({ kind: 'loading' })
  const [revision, setRevision] = useState(0)
  const submitting = useRef(false)

  useEffect(() => {
    let active = true
    setState({ kind: 'loading' })

    loadDeleteConfirmation(categoryId)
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
      state.kind === 'error' ||
      state.kind === 'active' ||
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

  async function handleConfirm() {
    if (state.kind !== 'ready' || submitting.current) return

    const { data, etag } = state.snapshot
    if (data.id !== categoryId || data.status !== 'INACTIVE') return

    submitting.current = true

    try {
      await remove.mutateAsync({
        id: data.id,
        ifMatch: etag,
      })

      message.success(`Đã xóa danh mục “${data.name}”.`)
      onClose()
    } catch (error) {
      setState({ kind: 'error', message: getErrorMessage(error) })
    } finally {
      submitting.current = false
    }
  }

  return (
    <Modal
      open
      centered
      width={500}
      title={
        <div className="flex items-center gap-2">
          <ExclamationCircleOutlined
            className="text-xl"
            style={{ color: '#DC2626' }}
          />
          <span>Xóa danh mục rỗng</span>
        </div>
      }
      onCancel={handleClose}
      closable={!remove.isPending}
      keyboard={!remove.isPending}
      maskClosable={false}
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={handleClose} disabled={remove.isPending}>
            {state.kind === 'ready' ? 'Hủy bỏ' : 'Đóng'}
          </Button>

          {(state.kind === 'error' ||
            state.kind === 'active' ||
            state.kind === 'blocked') && (
            <Button onClick={handleReload}>Tải lại</Button>
          )}

          {state.kind === 'ready' && (
            <Button
              danger
              type="primary"
              icon={<DeleteOutlined />}
              loading={remove.isPending}
              onClick={handleConfirm}
            >
              Xóa vĩnh viễn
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
            <span>Đang kiểm tra điều kiện xóa danh mục…</span>
          </div>
        )}

        {state.kind === 'error' && (
          <Alert type="error" showIcon message={state.message} />
        )}

        {state.kind === 'active' && (
          <Alert
            type="warning"
            showIcon
            message={`Danh mục “${state.name}” đang được sử dụng.`}
            description="Chỉ có thể xóa danh mục đã ngừng sử dụng. Vui lòng ngừng sử dụng danh mục trước."
          />
        )}

        {state.kind === 'blocked' && (
          <Alert
            type="error"
            style={{ backgroundColor: '#FEF2F2', borderColor: '#FECACA' }}
            showIcon
            message={
              <span className="text-red-800">
                Không thể xóa danh mục “{state.name}”.
              </span>
            }
            description={
              <span className="text-red-800">
                Danh mục này đang có <strong>{state.count}</strong> danh mục
                con. Vui lòng xóa danh mục con trước hoặc sử dụng chức năng
                Ngừng sử dụng.
              </span>
            }
          />
        )}

        {state.kind === 'ready' && (
          <div className="flex flex-col gap-3 text-sm leading-6 text-[#475569]">
            <p className="m-0 break-words text-[#0F172A]">
              Bạn có chắc muốn xóa vĩnh viễn danh mục{' '}
              <strong>“{state.snapshot.data.name}”</strong>?
            </p>
            <p className="m-0">
              Hệ thống chỉ cho phép xóa các danh mục rỗng tạo nhầm (không có
              danh mục con và không có ấn phẩm liên kết).
            </p>
            <p className="m-0 font-medium text-red-700">
              Thao tác này không thể hoàn tác. Nếu danh mục đã từng có ấn phẩm,
              hãy dùng chức năng Ngừng sử dụng.
            </p>
          </div>
        )}
      </div>
    </Modal>
  )
}
