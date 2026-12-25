import { useEffect, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Form, Skeleton } from 'antd'
import {
  ArrowLeftOutlined,
  EditOutlined,
  SwapOutlined,
} from '@ant-design/icons'
import { isApiError, isStaleError } from '../../../lib/api/client'
import { applyApiFieldErrors } from '../../../lib/api/form-errors'
import {
  permissions,
  useCurrentUser,
} from '../../../modules/admin/current-user'
import { QueryErrorState } from '../../../modules/admin/states'
import { ChangeStatusModal } from '../../../modules/warehouse/components/change-status-modal'
import {
  toFormValues,
  toUpdateInput,
  WarehouseForm,
  type WarehouseFormValues,
} from '../../../modules/warehouse/components/warehouse-form'
import { WarehouseStatusTag } from '../../../modules/warehouse/components/warehouse-status-tag'
import { SystemInfoCard } from '../../../modules/warehouse/components/system-info-card'
import {
  useUpdateWarehouse,
  warehouseDetailQuery,
  warehouseKeys,
} from '../../../modules/warehouse/queries'
import type { Warehouse } from '../../../modules/warehouse/types'

interface DetailSearch {
  mode?: 'edit'
}

export const Route = createFileRoute('/admin/warehouses/$warehouseId')({
  validateSearch: (search: Record<string, unknown>): DetailSearch => ({
    mode: search.mode === 'edit' ? 'edit' : undefined,
  }),
  staticData: { crumbs: ['Quản lý kho', 'Danh sách kho', 'Chi tiết kho'] },
  head: () => ({ meta: [{ title: 'Chi tiết kho | UniBook' }] }),
  component: WarehouseDetailPage,
})

function WarehouseDetailPage() {
  const { warehouseId } = Route.useParams()
  const query = useQuery(warehouseDetailQuery(warehouseId))

  if (query.isPending)
    return (
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <Skeleton active paragraph={{ rows: 1 }} />
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
          <Skeleton active paragraph={{ rows: 8 }} />
        </div>
      </div>
    )

  if (query.isError)
    return (
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <BackLink />
        <QueryErrorState
          error={query.error}
          subject="thông tin kho"
          onRetry={() => query.refetch()}
        />
      </div>
    )

  return <WarehouseDetail warehouse={query.data} />
}

function BackLink() {
  return (
    <Link to="/admin/warehouses">
      <Button icon={<ArrowLeftOutlined />}>Quay lại</Button>
    </Link>
  )
}

function WarehouseDetail({ warehouse }: { warehouse: Warehouse }) {
  const { message } = App.useApp()
  const navigate = Route.useNavigate()
  const search = Route.useSearch()
  const user = useCurrentUser()
  const canManage = permissions.manageWarehouse(user, warehouse.id)
  const editing = canManage && search.mode === 'edit'

  const [form] = Form.useForm<WarehouseFormValues>()
  const [statusOpen, setStatusOpen] = useState(false)
  const update = useUpdateWarehouse(warehouse.id)
  const queryClient = useQueryClient()

  // Form giữ giá trị đã gõ qua các lần gắn lại: đưa về dữ liệu server khi đổi chế độ
  // (Hủy, lưu xong) hoặc khi kho được tải lại.
  useEffect(() => {
    form.resetFields()
  }, [form, warehouse.updated_at, editing])

  const setEditing = (on: boolean) =>
    navigate({ search: on ? { mode: 'edit' } : {}, replace: true })

  async function save() {
    const values = await form.validateFields()
    const patch = toUpdateInput(values, warehouse)
    if (Object.keys(patch).length === 0) {
      message.info('Không có thay đổi nào để lưu.')
      setEditing(false)
      return
    }
    try {
      await update.mutateAsync({ input: patch, ifMatch: warehouse.updated_at })
      message.success('Đã cập nhật thông tin kho.')
      update.reset()
      setEditing(false)
    } catch (error) {
      applyApiFieldErrors(form, error)
    }
  }

  function cancelEdit() {
    update.reset()
    setEditing(false)
  }

  const stale = isStaleError(update.error)

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
        <div className="flex items-start gap-4">
          <BackLink />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                {warehouse.name}
              </h1>
              <WarehouseStatusTag status={warehouse.status} />
            </div>
            <div className="mono mt-1 text-sm text-[#475569]">
              {warehouse.code}
            </div>
          </div>
        </div>
        {canManage && (
          <div className="flex shrink-0 gap-2">
            {editing ? (
              <>
                <Button onClick={cancelEdit} disabled={update.isPending}>
                  Hủy
                </Button>
                <Button
                  type="primary"
                  onClick={save}
                  loading={update.isPending}
                >
                  Lưu thay đổi
                </Button>
              </>
            ) : (
              <>
                <Button
                  icon={<SwapOutlined />}
                  onClick={() => setStatusOpen(true)}
                >
                  Đổi trạng thái
                </Button>
                <Button
                  type="primary"
                  icon={<EditOutlined />}
                  onClick={() => setEditing(true)}
                >
                  Chỉnh sửa
                </Button>
              </>
            )}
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
              : 'Không thể cập nhật kho.'
          }
          action={
            stale ? (
              <Button
                size="small"
                onClick={() => {
                  update.reset()
                  setEditing(false)
                  void queryClient.invalidateQueries({
                    queryKey: warehouseKeys.detail(warehouse.id),
                  })
                }}
              >
                Tải lại dữ liệu
              </Button>
            ) : undefined
          }
        />
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
          <div className="mb-5 border-b border-[#E2E8F0] pb-4">
            <h2 className="text-base font-semibold text-[#0F172A]">
              Thông tin kho
            </h2>
            <p className="mt-0.5 text-xs text-[#475569]">
              Thông tin định danh, phân loại và liên hệ của kho.
            </p>
          </div>
          <WarehouseForm
            // Gắn lại form khi đổi chế độ hoặc dữ liệu mới về từ server.
            key={`${warehouse.updated_at}-${editing}`}
            form={form}
            mode={editing ? 'edit' : 'view'}
            initialValues={toFormValues(warehouse)}
          />
        </section>
        <SystemInfoCard warehouse={warehouse} />
      </div>

      {canManage && (
        <ChangeStatusModal
          warehouse={warehouse}
          open={statusOpen}
          onClose={() => setStatusOpen(false)}
        />
      )}
    </div>
  )
}
