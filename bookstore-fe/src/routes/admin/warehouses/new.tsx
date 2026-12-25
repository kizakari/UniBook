import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { Alert, App, Button, Form } from 'antd'
import { ArrowLeftOutlined } from '@ant-design/icons'
import { ApiError, isApiError } from '../../../lib/api/client'
import { applyApiFieldErrors } from '../../../lib/api/form-errors'
import {
  permissions,
  useCurrentUser,
} from '../../../modules/admin/current-user'
import { QueryErrorState } from '../../../modules/admin/states'
import {
  EMPTY_FORM,
  toCreateInput,
  WarehouseForm,
  type WarehouseFormValues,
} from '../../../modules/warehouse/components/warehouse-form'
import { useCreateWarehouse } from '../../../modules/warehouse/queries'

export const Route = createFileRoute('/admin/warehouses/new')({
  staticData: { crumbs: ['Quản lý kho', 'Danh sách kho', 'Thêm kho'] },
  head: () => ({ meta: [{ title: 'Thêm kho | UniBook' }] }),
  component: NewWarehousePage,
})

function NewWarehousePage() {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const user = useCurrentUser()
  const [form] = Form.useForm<WarehouseFormValues>()
  const create = useCreateWarehouse()

  if (!permissions.createWarehouses(user))
    return (
      <QueryErrorState
        error={
          new ApiError(
            403,
            'FORBIDDEN',
            'Chỉ Quản lý kho tổng mới có quyền thêm kho mới.',
          )
        }
        subject="chức năng thêm kho"
      />
    )

  async function submit() {
    const values = await form.validateFields()
    try {
      const warehouse = await create.mutateAsync(toCreateInput(values))
      message.success(`Đã tạo kho ${warehouse.code}.`)
      navigate({
        to: '/admin/warehouses/$warehouseId',
        params: { warehouseId: warehouse.id },
      })
    } catch (error) {
      applyApiFieldErrors(form, error)
    }
  }

  const fieldError =
    isApiError(create.error) && create.error.details.some((d) => d.field)

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
        <div className="flex items-start gap-4">
          <Link to="/admin/warehouses">
            <Button icon={<ArrowLeftOutlined />}>Quay lại</Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Thêm kho
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              Kho mới được tạo ở trạng thái Đang hoạt động.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <Link to="/admin/warehouses">
            <Button disabled={create.isPending}>Hủy</Button>
          </Link>
          <Button type="primary" onClick={submit} loading={create.isPending}>
            Tạo kho
          </Button>
        </div>
      </div>

      {create.error && !fieldError && (
        <Alert
          type="error"
          showIcon
          message={
            isApiError(create.error)
              ? create.error.message
              : 'Không thể tạo kho.'
          }
        />
      )}

      <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-sm lg:max-w-[calc(100%-424px)]">
        <div className="mb-5 border-b border-[#E2E8F0] pb-4">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Thông tin kho
          </h2>
          <p className="mt-0.5 text-xs text-[#475569]">
            Thông tin định danh, phân loại và liên hệ của kho.
          </p>
        </div>
        <WarehouseForm form={form} mode="create" initialValues={EMPTY_FORM} />
      </section>
    </div>
  )
}
