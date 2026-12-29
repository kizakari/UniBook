import { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  App,
  Button,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Radio,
  Result,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  type TableProps,
} from 'antd'
import {
  EditOutlined,
  KeyOutlined,
  LockOutlined,
  PlusOutlined,
  SearchOutlined,
  SwapOutlined,
  UnlockOutlined,
} from '@ant-design/icons'
import { isApiError } from '../../../lib/api/client'
import { formatDate } from '../../../lib/format'
import {
  permissions,
  useCurrentUser,
} from '../../../modules/admin/current-user'
import { QueryErrorState } from '../../../modules/admin/states'
import {
  useCreateManagedUser,
  useResetUserPassword,
  useSetUserStatus,
  useTransferUserWarehouse,
  useUpdateManagedUser,
  usersAdminQuery,
  type ManagedRoleCode,
  type ManagedUser,
  type UserFilters,
} from '../../../modules/users/api'
import { warehouseListQuery } from '../../../modules/warehouse/queries'

export const Route = createFileRoute('/admin/users/')({
  staticData: { crumbs: ['Quản trị hệ thống', 'Quản trị tài khoản'] },
  component: UsersAdminPage,
})

const ROLE_META: Record<ManagedRoleCode, { label: string; color: string }> = {
  SYSTEM_ADMIN: { label: 'Quản trị viên (Admin)', color: 'magenta' },
  PRODUCT_MANAGER: { label: 'Quản lý sản phẩm', color: 'blue' },
  INVENTORY_MANAGER: { label: 'Quản lý kho', color: 'green' },
  WAREHOUSE_STAFF: { label: 'Nhân viên kho', color: 'cyan' },
}

function errMsg(error: unknown, fallback: string) {
  return isApiError(error) ? error.message : fallback
}

function UsersAdminPage() {
  const user = useCurrentUser()
  const { message } = App.useApp()
  const canManage = permissions.manageUsers(user)

  const [keyword, setKeyword] = useState('')
  const [roleFilter, setRoleFilter] = useState<ManagedRoleCode | undefined>()
  const [warehouseFilter, setWarehouseFilter] = useState<string | undefined>()
  const [statusFilter, setStatusFilter] = useState<
    'ACTIVE' | 'INACTIVE' | undefined
  >()
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(20)

  const [createOpen, setCreateOpen] = useState(false)
  const [editing, setEditing] = useState<ManagedUser | null>(null)
  const [transferring, setTransferring] = useState<ManagedUser | null>(null)
  const [resetting, setResetting] = useState<ManagedUser | null>(null)

  const filters: UserFilters = {
    keyword: keyword.trim() || undefined,
    role: roleFilter,
    warehouse_id: warehouseFilter,
    status: statusFilter,
    page,
    limit,
  }

  const query = useQuery(usersAdminQuery(filters, canManage))
  const warehouses = useQuery({
    ...warehouseListQuery({ page: 1, limit: 100 }),
    enabled: canManage,
  })
  const setStatusMutation = useSetUserStatus()

  if (!canManage) {
    return (
      <div className="mx-auto max-w-2xl py-16">
        <Result
          status="403"
          title="Không có quyền truy cập"
          subTitle="Chỉ Quản trị viên hệ thống (Admin) mới có quyền quản trị tài khoản và luân chuyển kho."
        />
      </div>
    )
  }

  const allWarehouses = warehouses.data?.data ?? []
  const activeWarehouses = allWarehouses.filter((w) => w.status === 'ACTIVE')

  const columns: TableProps<ManagedUser>['columns'] = [
    {
      title: 'Tài khoản',
      key: 'user',
      width: 240,
      render: (_, r) => (
        <div>
          <div className="font-semibold text-[#0F172A]">
            {r.display_name}
            {r.id === user.id && (
              <Tag color="geekblue" className="ml-2 text-[11px]">
                Bạn
              </Tag>
            )}
          </div>
          <div className="mono text-xs text-[#64748B]">@{r.username}</div>
        </div>
      ),
    },
    {
      title: 'Vai trò',
      dataIndex: 'role',
      width: 195,
      render: (role: ManagedRoleCode | null, r) => {
        if (!role) return <Tag>Chưa gán</Tag>
        const m = ROLE_META[role]
        const label =
          role === 'INVENTORY_MANAGER' && r.scope_type === 'GLOBAL'
            ? 'Quản lý kho tổng'
            : m.label
        return (
          <Tag color={m.color} className="!m-0">
            {label}
          </Tag>
        )
      },
    },
    {
      title: 'Phạm vi / Kho phụ trách',
      key: 'scope',
      width: 240,
      render: (_, r) => {
        if (r.scope_type === 'GLOBAL') {
          return (
            <span className="text-xs font-medium text-[#475569]">
              Toàn hệ thống (GLOBAL)
            </span>
          )
        }
        if (r.warehouse_code) {
          return (
            <div>
              <span className="mono text-xs font-semibold text-[#006A63]">
                {r.warehouse_code}
              </span>
              <div className="text-xs text-[#475569]">{r.warehouse_name}</div>
            </div>
          )
        }
        return <span className="text-xs text-[#94A3B8]">—</span>
      },
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 130,
      render: (st: ManagedUser['status']) => (
        <Tag color={st === 'ACTIVE' ? 'success' : 'default'}>
          {st === 'ACTIVE' ? 'Hoạt động' : 'Đã khóa'}
        </Tag>
      ),
    },
    {
      title: 'Đăng nhập gần nhất',
      dataIndex: 'last_login_at',
      width: 165,
      render: (v: string | null) => (
        <span className="text-xs text-[#475569] tabular-nums">
          {v ? formatDate(v) : 'Chưa đăng nhập'}
        </span>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 230,
      render: (_, r) => {
        const canTransfer =
          r.scope_type === 'WAREHOUSE' &&
          Boolean(r.warehouse_id) &&
          (r.role === 'INVENTORY_MANAGER' || r.role === 'WAREHOUSE_STAFF')
        const isSelf = r.id === user.id
        return (
          <Space size={4}>
            <Tooltip title="Chỉnh sửa vai trò & thông tin">
              <Button
                size="small"
                icon={<EditOutlined />}
                onClick={() => setEditing(r)}
              />
            </Tooltip>
            {canTransfer && (
              <Tooltip title="Luân chuyển kho công tác">
                <Button
                  size="small"
                  icon={<SwapOutlined />}
                  onClick={() => setTransferring(r)}
                >
                  Chuyển kho
                </Button>
              </Tooltip>
            )}
            <Tooltip title="Đặt lại mật khẩu">
              <Button
                size="small"
                icon={<KeyOutlined />}
                onClick={() => setResetting(r)}
              />
            </Tooltip>
            <Popconfirm
              title={
                r.status === 'ACTIVE'
                  ? `Khóa tài khoản @${r.username}?`
                  : `Mở khóa tài khoản @${r.username}?`
              }
              description={
                r.status === 'ACTIVE'
                  ? 'Phiên đăng nhập hiện tại của tài khoản này sẽ bị thu hồi ngay lập tức.'
                  : 'Tài khoản sẽ được phép đăng nhập trở lại.'
              }
              okText="Xác nhận"
              cancelText="Hủy"
              disabled={isSelf && r.status === 'ACTIVE'}
              onConfirm={async () => {
                try {
                  const next = r.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
                  await setStatusMutation.mutateAsync({
                    userId: r.id,
                    status: next,
                  })
                  message.success(
                    next === 'INACTIVE'
                      ? `Đã khóa tài khoản @${r.username}.`
                      : `Đã mở khóa tài khoản @${r.username}.`,
                  )
                } catch (e) {
                  message.error(errMsg(e, 'Không thể đổi trạng thái tài khoản.'))
                }
              }}
            >
              <Tooltip
                title={
                  isSelf && r.status === 'ACTIVE'
                    ? 'Không thể tự khóa tài khoản của chính mình'
                    : r.status === 'ACTIVE'
                      ? 'Khóa tài khoản'
                      : 'Mở khóa tài khoản'
                }
              >
                <Button
                  size="small"
                  danger={r.status === 'ACTIVE'}
                  disabled={isSelf && r.status === 'ACTIVE'}
                  icon={
                    r.status === 'ACTIVE' ? (
                      <LockOutlined />
                    ) : (
                      <UnlockOutlined />
                    )
                  }
                />
              </Tooltip>
            </Popconfirm>
          </Space>
        )
      },
    },
  ]

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Quản trị tài khoản & Luân chuyển kho
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Quản lý nhân sự nội bộ, phân quyền theo phạm vi kho và thu hồi phiên
            tức thì khi luân chuyển công tác.
          </p>
        </div>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          className="!bg-[#006A63] hover:!bg-[#00554f]"
          onClick={() => setCreateOpen(true)}
        >
          Thêm tài khoản
        </Button>
      </div>

      {/* Bộ lọc */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <Input
            allowClear
            placeholder="Tìm theo họ tên hoặc username..."
            prefix={<SearchOutlined className="text-slate-400" />}
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value)
              setPage(1)
            }}
            className="w-full sm:w-72"
          />
          <Select
            allowClear
            placeholder="Vai trò"
            value={roleFilter}
            onChange={(v) => {
              setRoleFilter(v)
              setPage(1)
            }}
            className="w-48"
            options={Object.entries(ROLE_META).map(([value, m]) => ({
              value,
              label: m.label,
            }))}
          />
          <Select
            allowClear
            placeholder="Kho phụ trách"
            value={warehouseFilter}
            onChange={(v) => {
              setWarehouseFilter(v)
              setPage(1)
            }}
            className="w-56"
            options={allWarehouses.map((w) => ({
              value: w.id,
              label: `${w.code} — ${w.name}`,
            }))}
          />
          <Select
            allowClear
            placeholder="Trạng thái"
            value={statusFilter}
            onChange={(v) => {
              setStatusFilter(v)
              setPage(1)
            }}
            className="w-40"
            options={[
              { value: 'ACTIVE', label: 'Hoạt động' },
              { value: 'INACTIVE', label: 'Đã khóa' },
            ]}
          />
          <Button
            onClick={() => {
              setKeyword('')
              setRoleFilter(undefined)
              setWarehouseFilter(undefined)
              setStatusFilter(undefined)
              setPage(1)
            }}
          >
            Đặt lại
          </Button>
        </div>
      </div>

      {query.isError ? (
        <QueryErrorState
          subject="danh sách tài khoản"
          error={query.error}
          onRetry={() => query.refetch()}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-sm">
          <Table<ManagedUser>
            rowKey="id"
            loading={query.isLoading}
            columns={columns}
            dataSource={query.data?.data ?? []}
            scroll={{ x: 1050 }}
            locale={{
              emptyText: (
                <Empty description="Không có tài khoản nào phù hợp bộ lọc." />
              ),
            }}
            pagination={{
              current: page,
              pageSize: limit,
              total: query.data?.meta.total ?? 0,
              showSizeChanger: true,
              showTotal: (t) => `Tổng ${t} tài khoản`,
              onChange: (p, s) => {
                setPage(p)
                setLimit(s)
              },
            }}
          />
        </div>
      )}

      <UserFormModal
        open={createOpen}
        editing={null}
        warehouses={activeWarehouses}
        onClose={() => setCreateOpen(false)}
      />
      <UserFormModal
        open={Boolean(editing)}
        editing={editing}
        warehouses={activeWarehouses}
        onClose={() => setEditing(null)}
      />
      <TransferWarehouseModal
        target={transferring}
        warehouses={activeWarehouses}
        onClose={() => setTransferring(null)}
      />
      <ResetPasswordModal
        target={resetting}
        onClose={() => setResetting(null)}
      />
    </div>
  )
}

function UserFormModal({
  open,
  editing,
  warehouses,
  onClose,
}: {
  open: boolean
  editing: ManagedUser | null
  warehouses: { id: string; code: string; name: string }[]
  onClose: () => void
}) {
  const { message } = App.useApp()
  const [form] = Form.useForm<{
    username: string
    display_name: string
    password: string
    role: ManagedRoleCode
    scope_type: 'GLOBAL' | 'WAREHOUSE'
    warehouse_id: string | null
  }>()
  const createMut = useCreateManagedUser()
  const updateMut = useUpdateManagedUser()
  const role = Form.useWatch('role', form)
  const scopeType = Form.useWatch('scope_type', form)

  useEffect(() => {
    if (!open) return
    if (editing) {
      form.setFieldsValue({
        username: editing.username,
        display_name: editing.display_name,
        role: editing.role ?? 'WAREHOUSE_STAFF',
        scope_type: editing.scope_type ?? 'WAREHOUSE',
        warehouse_id: editing.warehouse_id ?? null,
      })
    } else {
      form.resetFields()
      form.setFieldsValue({
        role: 'WAREHOUSE_STAFF',
        scope_type: 'WAREHOUSE',
        warehouse_id: null,
      })
    }
  }, [open, editing, form])

  useEffect(() => {
    if (!role) return
    if (role === 'SYSTEM_ADMIN' || role === 'PRODUCT_MANAGER') {
      form.setFieldsValue({ scope_type: 'GLOBAL', warehouse_id: null })
    } else if (role === 'WAREHOUSE_STAFF') {
      form.setFieldValue('scope_type', 'WAREHOUSE')
    }
  }, [role, form])

  const activeError = editing ? updateMut.error : createMut.error
  const loading = editing ? updateMut.isPending : createMut.isPending

  async function submit() {
    const vals = await form.validateFields()
    const effectiveScope: 'GLOBAL' | 'WAREHOUSE' =
      vals.role === 'SYSTEM_ADMIN' || vals.role === 'PRODUCT_MANAGER'
        ? 'GLOBAL'
        : vals.role === 'WAREHOUSE_STAFF'
          ? 'WAREHOUSE'
          : vals.scope_type
    const effectiveWarehouse =
      effectiveScope === 'WAREHOUSE' ? (vals.warehouse_id ?? null) : null

    try {
      if (editing) {
        await updateMut.mutateAsync({
          userId: editing.id,
          display_name: vals.display_name.trim(),
          role: vals.role,
          scope_type: effectiveScope,
          warehouse_id: effectiveWarehouse,
        })
        message.success(`Đã cập nhật tài khoản @${editing.username}.`)
      } else {
        await createMut.mutateAsync({
          username: vals.username.trim().toLowerCase(),
          display_name: vals.display_name.trim(),
          password: vals.password,
          role: vals.role,
          scope_type: effectiveScope,
          warehouse_id: effectiveWarehouse,
        })
        message.success(`Đã tạo tài khoản @${vals.username.trim().toLowerCase()}.`)
      }
      createMut.reset()
      updateMut.reset()
      onClose()
    } catch {
      // handled by Alert
    }
  }

  return (
    <Modal
      open={open}
      onCancel={() => {
        createMut.reset()
        updateMut.reset()
        onClose()
      }}
      title={editing ? `Cập nhật tài khoản @${editing.username}` : 'Thêm tài khoản nội bộ'}
      okText={editing ? 'Lưu thay đổi' : 'Tạo tài khoản'}
      cancelText="Hủy"
      okButtonProps={{
        loading,
        className: '!bg-[#006A63] hover:!bg-[#00554f]',
      }}
      onOk={submit}
      destroyOnHidden
    >
      {activeError && (
        <Alert
          type="error"
          showIcon
          className="mb-4"
          message={errMsg(activeError, 'Không thể lưu thông tin tài khoản.')}
        />
      )}
      <Form form={form} layout="vertical">
        {!editing && (
          <Form.Item
            name="username"
            label="Tên đăng nhập"
            rules={[
              { required: true, message: 'Vui lòng nhập tên đăng nhập.' },
              {
                pattern: /^[a-z0-9._-]{3,50}$/,
                message: 'Gồm 3–50 ký tự chữ thường, số, dấu chấm, _, -.',
              },
            ]}
          >
            <Input placeholder="vd: nvkho_ltk02" />
          </Form.Item>
        )}
        <Form.Item
          name="display_name"
          label="Họ và tên"
          rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập họ tên.' }]}
        >
          <Input placeholder="vd: Nguyễn Văn An" />
        </Form.Item>
        {!editing && (
          <Form.Item
            name="password"
            label="Mật khẩu ban đầu"
            rules={[
              { required: true, message: 'Vui lòng nhập mật khẩu.' },
              { min: 8, message: 'Mật khẩu tối thiểu 8 ký tự.' },
            ]}
          >
            <Input.Password placeholder="Tối thiểu 8 ký tự" />
          </Form.Item>
        )}
        <Form.Item
          name="role"
          label="Vai trò"
          rules={[{ required: true, message: 'Vui lòng chọn vai trò.' }]}
        >
          <Select
            options={Object.entries(ROLE_META).map(([value, m]) => ({
              value,
              label: m.label,
            }))}
          />
        </Form.Item>
        {role === 'INVENTORY_MANAGER' && (
          <Form.Item name="scope_type" label="Phạm vi quản lý kho">
            <Radio.Group
              onChange={(e) => {
                if (e.target.value === 'GLOBAL') {
                  form.setFieldValue('warehouse_id', null)
                }
              }}
            >
              <Radio value="WAREHOUSE">Quản lý kho cơ sở (1 kho)</Radio>
              <Radio value="GLOBAL">Quản lý kho tổng (Toàn hệ thống)</Radio>
            </Radio.Group>
          </Form.Item>
        )}
        {(role === 'WAREHOUSE_STAFF' ||
          (role === 'INVENTORY_MANAGER' && scopeType === 'WAREHOUSE')) && (
          <Form.Item
            name="warehouse_id"
            label="Kho phụ trách"
            rules={[{ required: true, message: 'Vui lòng chọn kho phụ trách.' }]}
          >
            <Select
              placeholder="Chọn kho đang hoạt động"
              options={warehouses.map((w) => ({
                value: w.id,
                label: `${w.code} — ${w.name}`,
              }))}
            />
          </Form.Item>
        )}
      </Form>
    </Modal>
  )
}

function TransferWarehouseModal({
  target,
  warehouses,
  onClose,
}: {
  target: ManagedUser | null
  warehouses: { id: string; code: string; name: string }[]
  onClose: () => void
}) {
  const { message } = App.useApp()
  const [form] = Form.useForm<{ warehouse_id: string; reason: string }>()
  const mutation = useTransferUserWarehouse()

  async function submit() {
    if (!target) return
    const vals = await form.validateFields()
    try {
      const updated = await mutation.mutateAsync({
        userId: target.id,
        warehouse_id: vals.warehouse_id,
        reason: vals.reason.trim(),
      })
      message.success(
        `Đã luân chuyển @${target.username} sang ${updated.warehouse_code}. Phiên đăng nhập cũ đã được thu hồi.`,
      )
      form.resetFields()
      mutation.reset()
      onClose()
    } catch {
      // handled by Alert
    }
  }

  return (
    <Modal
      open={Boolean(target)}
      onCancel={() => {
        form.resetFields()
        mutation.reset()
        onClose()
      }}
      title={
        target ? `Luân chuyển kho — ${target.display_name} (@${target.username})` : 'Luân chuyển kho'
      }
      okText="Xác nhận luân chuyển"
      cancelText="Hủy"
      okButtonProps={{
        loading: mutation.isPending,
        className: '!bg-[#006A63] hover:!bg-[#00554f]',
      }}
      onOk={submit}
      destroyOnHidden
    >
      {mutation.error && (
        <Alert
          type="error"
          showIcon
          className="mb-4"
          message={errMsg(mutation.error, 'Không thể luân chuyển kho.')}
        />
      )}
      {target && (
        <Alert
          type="info"
          showIcon
          className="mb-4"
          message={`Kho hiện tại: ${target.warehouse_code} — ${target.warehouse_name}`}
          description="Toàn bộ phiên đăng nhập hiện tại của nhân sự sẽ bị thu hồi ngay sau khi luân chuyển; lịch sử chứng từ ở kho cũ được giữ nguyên."
        />
      )}
      <Form form={form} layout="vertical">
        <Form.Item
          name="warehouse_id"
          label="Kho công tác mới"
          rules={[{ required: true, message: 'Vui lòng chọn kho công tác mới.' }]}
        >
          <Select
            placeholder="Chọn kho đích"
            options={warehouses
              .filter((w) => w.id !== target?.warehouse_id)
              .map((w) => ({
                value: w.id,
                label: `${w.code} — ${w.name}`,
              }))}
          />
        </Form.Item>
        <Form.Item
          name="reason"
          label="Lý do luân chuyển"
          className="!mb-0"
          rules={[
            {
              required: true,
              whitespace: true,
              message: 'Vui lòng nhập lý do luân chuyển.',
            },
            { min: 3, message: 'Lý do tối thiểu 3 ký tự.' },
          ]}
        >
          <Input.TextArea
            rows={3}
            placeholder="Ví dụ: Điều động công tác sang cơ sở Dĩ An từ học kỳ mới..."
            maxLength={500}
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}

function ResetPasswordModal({
  target,
  onClose,
}: {
  target: ManagedUser | null
  onClose: () => void
}) {
  const { message } = App.useApp()
  const [form] = Form.useForm<{ password: string }>()
  const mutation = useResetUserPassword()

  async function submit() {
    if (!target) return
    const { password } = await form.validateFields()
    try {
      await mutation.mutateAsync({ userId: target.id, password })
      message.success(
        `Đã đặt lại mật khẩu cho @${target.username} và thu hồi phiên đăng nhập cũ.`,
      )
      form.resetFields()
      mutation.reset()
      onClose()
    } catch {
      // handled by Alert
    }
  }

  return (
    <Modal
      open={Boolean(target)}
      onCancel={() => {
        form.resetFields()
        mutation.reset()
        onClose()
      }}
      title={target ? `Đặt lại mật khẩu — @${target.username}` : 'Đặt lại mật khẩu'}
      okText="Cập nhật mật khẩu"
      cancelText="Hủy"
      okButtonProps={{ loading: mutation.isPending }}
      onOk={submit}
      destroyOnHidden
    >
      {mutation.error && (
        <Alert
          type="error"
          showIcon
          className="mb-4"
          message={errMsg(mutation.error, 'Không thể đặt lại mật khẩu.')}
        />
      )}
      <Form form={form} layout="vertical">
        <Form.Item
          name="password"
          label="Mật khẩu mới"
          className="!mb-0"
          rules={[
            { required: true, message: 'Vui lòng nhập mật khẩu mới.' },
            { min: 8, message: 'Mật khẩu tối thiểu 8 ký tự.' },
          ]}
        >
          <Input.Password placeholder="Tối thiểu 8 ký tự" />
        </Form.Item>
      </Form>
    </Modal>
  )
}
