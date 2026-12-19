import { useEffect, useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Form, Skeleton } from 'antd'
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  EditOutlined,
  SaveOutlined,
  StopOutlined,
} from '@ant-design/icons'
import { isApiError, isStaleError } from '../../../lib/api/client'
import { applyApiFieldErrors } from '../../../lib/api/form-errors'
import {
  permissions,
  useCurrentUser,
} from '../../../modules/admin/current-user'
import { QueryErrorState } from '../../../modules/admin/states'
import { ChangeStatusModal } from '../../../modules/supplier/components/change-status-modal'
import {
  SupplierForm,
  toFormValues,
  toUpdateInput,
  type SupplierFormValues,
} from '../../../modules/supplier/components/supplier-form'
import { SupplierStatusTag } from '../../../modules/supplier/components/supplier-status-tag'
import { SystemInfoCard } from '../../../modules/supplier/components/system-info-card'
import {
  supplierDetailQuery,
  supplierKeys,
  useUpdateSupplier,
} from '../../../modules/supplier/queries'
import type { Supplier } from '../../../modules/supplier/types'

interface DetailSearch {
  mode?: 'edit'
}

export const Route = createFileRoute('/admin/suppliers/$supplierId')({
  validateSearch: (search: Record<string, unknown>): DetailSearch => ({
    mode: search.mode === 'edit' ? 'edit' : undefined,
  }),
  staticData: {
    crumbs: ['Quản lý nhập kho', 'Nhà cung cấp', 'Chi tiết'],
  },
  head: () => ({ meta: [{ title: 'Chi tiết nhà cung cấp | UniBook' }] }),
  component: SupplierDetailPage,
})

function SupplierDetailPage() {
  const { supplierId } = Route.useParams()
  const query = useQuery(supplierDetailQuery(supplierId))

  if (query.isPending)
    return (
      <div className="mx-auto w-full max-w-[1440px] space-y-6">
        <Skeleton active paragraph={{ rows: 1 }} />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
              <Skeleton active paragraph={{ rows: 5 }} />
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
              <Skeleton active paragraph={{ rows: 4 }} />
            </div>
          </div>
          <div className="lg:col-span-4">
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
              <Skeleton active paragraph={{ rows: 3 }} />
            </div>
          </div>
        </div>
      </div>
    )

  if (query.isError)
    return (
      <div className="mx-auto w-full max-w-[1440px] space-y-6">
        <Link to="/admin/suppliers">
          <Button icon={<ArrowLeftOutlined />}>Quay lại</Button>
        </Link>
        <QueryErrorState
          error={query.error}
          subject="thông tin nhà cung cấp"
          onRetry={() => query.refetch()}
        />
      </div>
    )

  return <SupplierDetail supplier={query.data} />
}

function SupplierDetail({ supplier }: { supplier: Supplier }) {
  const { message, modal } = App.useApp()
  const navigate = Route.useNavigate()
  const routerNavigate = useNavigate()
  const search = Route.useSearch()
  const user = useCurrentUser()
  const canManage = permissions.manageSuppliers(user)
  const editing = canManage && search.mode === 'edit'

  const [form] = Form.useForm<SupplierFormValues>()
  const [dirty, setDirty] = useState(false)
  const [statusOpen, setStatusOpen] = useState(false)
  const update = useUpdateSupplier(supplier.id)
  const queryClient = useQueryClient()

  useEffect(() => {
    form.resetFields()
    setDirty(false)
  }, [form, supplier.updated_at, editing])

  const setEditing = (on: boolean) =>
    navigate({ search: on ? { mode: 'edit' } : {}, replace: true })

  function confirmDiscard(onDiscard: () => void) {
    if (!dirty) {
      onDiscard()
      return
    }
    modal.confirm({
      title: 'Thay đổi chưa được lưu',
      content:
        'Bạn có thay đổi chưa được lưu. Nếu rời khỏi biểu mẫu, các thay đổi này sẽ bị mất.',
      okText: 'Bỏ thay đổi',
      okButtonProps: { danger: true },
      cancelText: 'Tiếp tục chỉnh sửa',
      onOk: onDiscard,
    })
  }

  async function save() {
    const values = await form.validateFields()
    const patch = toUpdateInput(values, supplier)
    if (Object.keys(patch).length === 0) {
      message.info('Không có thay đổi nào để lưu.')
      setDirty(false)
      setEditing(false)
      return
    }
    try {
      await update.mutateAsync({ input: patch, ifMatch: supplier.updated_at })
      message.success('Đã cập nhật thông tin nhà cung cấp.')
      update.reset()
      setDirty(false)
      setEditing(false)
    } catch (error) {
      applyApiFieldErrors(form, error)
    }
  }

  function handleCancelEdit() {
    confirmDiscard(() => {
      update.reset()
      setDirty(false)
      setEditing(false)
    })
  }

  function handleBack() {
    if (editing) {
      confirmDiscard(() => {
        update.reset()
        setDirty(false)
        setEditing(false)
      })
      return
    }
    void routerNavigate({ to: '/admin/suppliers' })
  }

  const stale = isStaleError(update.error)
  const isActive = supplier.status === 'ACTIVE'

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-start gap-3">
          <Button
            icon={<ArrowLeftOutlined />}
            onClick={handleBack}
            className="mt-0.5 shrink-0"
          >
            Quay lại
          </Button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                {editing ? 'Chỉnh sửa nhà cung cấp' : supplier.name}
              </h1>
              <SupplierStatusTag status={supplier.status} />
            </div>
            <p className="mono mt-1 text-sm text-[#475569]">{supplier.code}</p>
          </div>
        </div>

        {canManage && !editing && (
          <div className="flex shrink-0 items-center gap-2">
            <Button
              icon={isActive ? <StopOutlined /> : <CheckCircleOutlined />}
              onClick={() => setStatusOpen(true)}
            >
              {isActive ? 'Ngừng hoạt động' : 'Kích hoạt lại'}
            </Button>
            <Button
              type="primary"
              icon={<EditOutlined />}
              onClick={() => setEditing(true)}
            >
              Chỉnh sửa
            </Button>
          </div>
        )}
      </div>

      {update.error && (
        <Alert
          type="error"
          showIcon
          message={
            isApiError(update.error)
              ? update.error.message
              : 'Không thể cập nhật nhà cung cấp.'
          }
          action={
            stale ? (
              <Button
                size="small"
                onClick={() => {
                  update.reset()
                  setDirty(false)
                  setEditing(false)
                  void queryClient.invalidateQueries({
                    queryKey: supplierKeys.detail(supplier.id),
                  })
                }}
              >
                Tải lại dữ liệu
              </Button>
            ) : undefined
          }
        />
      )}

      {/* Two-Column Content: Main (8 cols) + Sticky System Info (4 cols) */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <SupplierForm
            key={`${supplier.updated_at}-${editing}`}
            form={form}
            mode={editing ? 'edit' : 'view'}
            initialValues={toFormValues(supplier)}
            onDirtyChange={() => setDirty(true)}
          />
        </div>

        <div className="lg:sticky lg:top-6 lg:col-span-4">
          <SystemInfoCard
            supplier={supplier}
            actions={
              editing ? (
                <>
                  <Button
                    type="primary"
                    block
                    icon={<SaveOutlined />}
                    onClick={save}
                    loading={update.isPending}
                  >
                    Lưu thông tin
                  </Button>
                  <Button
                    block
                    onClick={handleCancelEdit}
                    disabled={update.isPending}
                  >
                    Hủy bỏ
                  </Button>
                </>
              ) : undefined
            }
          />
        </div>
      </div>

      {canManage && (
        <ChangeStatusModal
          supplier={supplier}
          open={statusOpen}
          onClose={() => setStatusOpen(false)}
        />
      )}
    </div>
  )
}
