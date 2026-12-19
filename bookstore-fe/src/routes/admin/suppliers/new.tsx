import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Alert, App, Button, Form } from 'antd'
import { ArrowLeftOutlined, SaveOutlined } from '@ant-design/icons'
import { ApiError, isApiError } from '../../../lib/api/client'
import { applyApiFieldErrors } from '../../../lib/api/form-errors'
import {
  permissions,
  useCurrentUser,
} from '../../../modules/admin/current-user'
import { QueryErrorState } from '../../../modules/admin/states'
import {
  EMPTY_SUPPLIER_FORM,
  SupplierForm,
  toCreateInput,
  type SupplierFormValues,
} from '../../../modules/supplier/components/supplier-form'
import { SupplierStatusTag } from '../../../modules/supplier/components/supplier-status-tag'
import { SystemInfoCard } from '../../../modules/supplier/components/system-info-card'
import { useCreateSupplier } from '../../../modules/supplier/queries'

export const Route = createFileRoute('/admin/suppliers/new')({
  staticData: {
    crumbs: ['Quản lý nhập kho', 'Nhà cung cấp', 'Tạo mới'],
  },
  head: () => ({ meta: [{ title: 'Thêm nhà cung cấp | UniBook' }] }),
  component: NewSupplierPage,
})

function NewSupplierPage() {
  const { message, modal } = App.useApp()
  const navigate = useNavigate()
  const user = useCurrentUser()
  const [form] = Form.useForm<SupplierFormValues>()
  const [dirty, setDirty] = useState(false)
  const create = useCreateSupplier()

  if (!permissions.manageSuppliers(user))
    return (
      <QueryErrorState
        error={
          new ApiError(403, 'FORBIDDEN', 'Không có quyền thêm nhà cung cấp.')
        }
        subject="chức năng thêm nhà cung cấp"
      />
    )

  function handleLeave() {
    if (!dirty) {
      void navigate({ to: '/admin/suppliers' })
      return
    }
    modal.confirm({
      title: 'Thay đổi chưa được lưu',
      content:
        'Bạn có thay đổi chưa được lưu. Nếu rời khỏi biểu mẫu, các thay đổi này sẽ bị mất.',
      okText: 'Bỏ thay đổi',
      okButtonProps: { danger: true },
      cancelText: 'Tiếp tục chỉnh sửa',
      onOk: () => void navigate({ to: '/admin/suppliers' }),
    })
  }

  async function submit() {
    const values = await form.validateFields()
    try {
      const supplier = await create.mutateAsync(toCreateInput(values))
      message.success(`Đã tạo nhà cung cấp ${supplier.code}.`)
      setDirty(false)
      void navigate({
        to: '/admin/suppliers/$supplierId',
        params: { supplierId: supplier.id },
      })
    } catch (error) {
      applyApiFieldErrors(form, error)
    }
  }

  const fieldError =
    isApiError(create.error) && create.error.details.some((d) => d.field)

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-start gap-3">
          <Button
            icon={<ArrowLeftOutlined />}
            onClick={handleLeave}
            className="mt-0.5 shrink-0"
          >
            Quay lại
          </Button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                Thêm nhà cung cấp
              </h1>
              <SupplierStatusTag status="ACTIVE" />
            </div>
            <p className="mt-1 text-sm text-[#475569]">
              Tạo hồ sơ nhà cung cấp mới trong hệ thống.
            </p>
          </div>
        </div>
      </div>

      {create.error && !fieldError && (
        <Alert
          type="error"
          showIcon
          message={
            isApiError(create.error)
              ? create.error.message
              : 'Không thể tạo nhà cung cấp.'
          }
        />
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <SupplierForm
            form={form}
            mode="create"
            initialValues={EMPTY_SUPPLIER_FORM}
            onDirtyChange={() => setDirty(true)}
          />
        </div>

        <div className="lg:sticky lg:top-6 lg:col-span-4">
          <SystemInfoCard
            actions={
              <>
                <Button
                  type="primary"
                  block
                  icon={<SaveOutlined />}
                  onClick={submit}
                  loading={create.isPending}
                >
                  Lưu thông tin
                </Button>
                <Button block onClick={handleLeave} disabled={create.isPending}>
                  Hủy bỏ
                </Button>
              </>
            }
          />
        </div>
      </div>
    </div>
  )
}
