import { Form, Input, Select, type FormInstance } from 'antd'
import {
  WAREHOUSE_CODE_PATTERN,
  WAREHOUSE_TYPE_LABELS,
  WAREHOUSE_TYPES,
  type Warehouse,
  type WarehouseCreateInput,
  type WarehouseType,
  type WarehouseUpdateInput,
} from '../types'

export type WarehouseFormMode = 'view' | 'edit' | 'create'

export interface WarehouseFormValues {
  code: string
  name: string
  address: string
  warehouse_type: WarehouseType
  phone: string
  email: string
  description: string
}

export const toFormValues = (w: Warehouse): WarehouseFormValues => ({
  code: w.code,
  name: w.name,
  address: w.address,
  warehouse_type: w.warehouse_type,
  phone: w.phone ?? '',
  email: w.email ?? '',
  description: w.description ?? '',
})

export const EMPTY_FORM: WarehouseFormValues = {
  code: '',
  name: '',
  address: '',
  warehouse_type: 'GENERAL',
  phone: '',
  email: '',
  description: '',
}

const optional = (value: string) => (value.trim() ? value.trim() : null)

export const toCreateInput = (
  v: WarehouseFormValues,
): WarehouseCreateInput => ({
  code: v.code.trim(),
  name: v.name.trim(),
  address: v.address.trim(),
  warehouse_type: v.warehouse_type,
  phone: optional(v.phone),
  email: optional(v.email),
  description: optional(v.description),
})

/** PATCH chỉ gửi các trường đã đổi (bỏ trường = giữ nguyên, theo quy ước API). */
export function toUpdateInput(
  v: WarehouseFormValues,
  original: Warehouse,
): WarehouseUpdateInput {
  const next = toCreateInput(v)
  const patch: WarehouseUpdateInput = {}
  if (next.name !== original.name) patch.name = next.name
  if (next.address !== original.address) patch.address = next.address
  if (next.warehouse_type !== original.warehouse_type)
    patch.warehouse_type = next.warehouse_type
  if (next.phone !== original.phone) patch.phone = next.phone
  if (next.email !== original.email) patch.email = next.email
  if (next.description !== original.description)
    patch.description = next.description
  return patch
}

const typeOptions = WAREHOUSE_TYPES.map((value) => ({
  value,
  label: WAREHOUSE_TYPE_LABELS[value],
}))

const required = (message: string) => ({
  required: true,
  whitespace: true,
  message,
})

export function WarehouseForm({
  form,
  mode,
  initialValues,
}: {
  form: FormInstance<WarehouseFormValues>
  mode: WarehouseFormMode
  initialValues: WarehouseFormValues
}) {
  const readOnly = mode === 'view'
  return (
    <Form<WarehouseFormValues>
      form={form}
      layout="vertical"
      requiredMark={mode !== 'view'}
      initialValues={initialValues}
      disabled={readOnly}
      className={readOnly ? 'form-readonly' : undefined}
    >
      <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
        <Form.Item
          label="Mã kho"
          name="code"
          rules={[
            required('Vui lòng nhập mã kho.'),
            { max: 50, message: 'Mã kho tối đa 50 ký tự.' },
            {
              pattern: WAREHOUSE_CODE_PATTERN,
              message:
                'Mã kho chỉ gồm chữ, số và dấu . _ -, bắt đầu bằng chữ hoặc số.',
            },
          ]}
          normalize={(value: string) => value?.toUpperCase()}
          extra={
            mode === 'create'
              ? 'Mã kho không thể thay đổi sau khi tạo.'
              : undefined
          }
        >
          <Input
            variant="filled"
            className="mono"
            placeholder="Ví dụ: WH-LTK01"
            disabled={mode !== 'create'}
            autoFocus={mode === 'create'}
          />
        </Form.Item>
        <Form.Item label="Loại kho" name="warehouse_type">
          <Select variant="filled" options={typeOptions} />
        </Form.Item>
      </div>
      <Form.Item
        label="Tên kho"
        name="name"
        rules={[
          required('Vui lòng nhập tên kho.'),
          { max: 255, message: 'Tên kho tối đa 255 ký tự.' },
        ]}
      >
        <Input variant="filled" placeholder="Nhập tên kho" />
      </Form.Item>
      <Form.Item
        label="Địa chỉ"
        name="address"
        rules={[
          required('Vui lòng nhập địa chỉ kho.'),
          { max: 500, message: 'Địa chỉ tối đa 500 ký tự.' },
        ]}
      >
        <Input.TextArea
          variant="filled"
          autoSize={{ minRows: 2, maxRows: 4 }}
          placeholder="Nhập địa chỉ kho"
        />
      </Form.Item>
      <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
        <Form.Item
          label="Điện thoại"
          name="phone"
          rules={[
            { max: 20, message: 'Số điện thoại tối đa 20 ký tự.' },
            {
              pattern: /^[0-9+().\s-]*$/,
              message: 'Số điện thoại chỉ gồm chữ số, dấu cách và + ( ) . -',
            },
          ]}
        >
          <Input variant="filled" placeholder="Nhập số điện thoại" />
        </Form.Item>
        <Form.Item
          label="Email"
          name="email"
          rules={[
            { type: 'email', message: 'Email không hợp lệ.' },
            { max: 255, message: 'Email tối đa 255 ký tự.' },
          ]}
        >
          <Input variant="filled" placeholder="Nhập địa chỉ email" />
        </Form.Item>
      </div>
      <Form.Item
        label="Mô tả"
        name="description"
        className="mb-0"
        rules={[{ max: 2000, message: 'Mô tả tối đa 2000 ký tự.' }]}
      >
        <Input.TextArea
          variant="filled"
          autoSize={{ minRows: 3, maxRows: 6 }}
          placeholder="Nhập mô tả chức năng hoặc phạm vi phục vụ của kho"
        />
      </Form.Item>
    </Form>
  )
}
