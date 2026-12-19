import { Form, Input, type FormInstance } from 'antd'
import type {
  Supplier,
  SupplierCreateInput,
  SupplierUpdateInput,
} from '../types'

export interface SupplierFormValues {
  code: string
  name: string
  tax_code: string
  contact_name: string
  phone: string
  email: string
  address: string
  description: string
}

export const EMPTY_SUPPLIER_FORM: SupplierFormValues = {
  code: '',
  name: '',
  tax_code: '',
  contact_name: '',
  phone: '',
  email: '',
  address: '',
  description: '',
}

export function toFormValues(s: Supplier): SupplierFormValues {
  return {
    code: s.code,
    name: s.name,
    tax_code: s.tax_code ?? '',
    contact_name: s.contact_name ?? '',
    phone: s.phone ?? '',
    email: s.email ?? '',
    address: s.address ?? '',
    description: s.description ?? '',
  }
}

const optional = (value: string) => value.trim() || null

export function toCreateInput(v: SupplierFormValues): SupplierCreateInput {
  return {
    code: v.code.trim().toUpperCase(),
    name: v.name.trim(),
    tax_code: optional(v.tax_code),
    contact_name: optional(v.contact_name),
    phone: optional(v.phone),
    email: optional(v.email),
    address: optional(v.address),
    description: optional(v.description),
  }
}

export function toUpdateInput(
  v: SupplierFormValues,
  current: Supplier,
): SupplierUpdateInput {
  const next = {
    name: v.name.trim(),
    tax_code: optional(v.tax_code),
    contact_name: optional(v.contact_name),
    phone: optional(v.phone),
    email: optional(v.email),
    address: optional(v.address),
    description: optional(v.description),
  }
  const patch: SupplierUpdateInput = {}
  if (next.name !== current.name) patch.name = next.name
  if (next.tax_code !== current.tax_code) patch.tax_code = next.tax_code
  if (next.contact_name !== current.contact_name)
    patch.contact_name = next.contact_name
  if (next.phone !== current.phone) patch.phone = next.phone
  if (next.email !== current.email) patch.email = next.email
  if (next.address !== current.address) patch.address = next.address
  if (next.description !== current.description)
    patch.description = next.description
  return patch
}

const CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/
const PHONE_PATTERN = /^[0-9+().\s-]+$/
const TAX_PATTERN = /^[0-9A-Za-z-]+$/

interface SupplierFormProps {
  form: FormInstance<SupplierFormValues>
  mode: 'create' | 'view' | 'edit'
  initialValues: SupplierFormValues
  onDirtyChange?: () => void
}

export function SupplierForm({
  form,
  mode,
  initialValues,
  onDirtyChange,
}: SupplierFormProps) {
  const readonly = mode === 'view'

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={initialValues}
      disabled={readonly}
      onValuesChange={onDirtyChange}
      className={
        readonly ? 'form-readonly flex flex-col gap-6' : 'flex flex-col gap-6'
      }
    >
      {/* Nhóm A – Thông tin chung */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
        <div className="mb-5 border-b border-[#E2E8F0] pb-3">
          <h2 className="text-base font-bold text-[#0F172A]">
            Thông tin chung
          </h2>
          <p className="mt-0.5 text-xs text-[#475569]">
            Thông tin định danh và mô tả của nhà cung cấp.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
          <Form.Item
            name="code"
            label="Mã nhà cung cấp"
            rules={
              mode === 'create'
                ? [
                    {
                      required: true,
                      message: 'Vui lòng nhập mã nhà cung cấp.',
                    },
                    { max: 50, message: 'Mã nhà cung cấp tối đa 50 ký tự.' },
                    {
                      pattern: CODE_PATTERN,
                      message:
                        'Chỉ gồm chữ, số và dấu . _ -, bắt đầu bằng chữ hoặc số.',
                    },
                  ]
                : undefined
            }
            extra={
              !readonly
                ? 'Mã nhà cung cấp không thể thay đổi sau khi tạo.'
                : undefined
            }
          >
            <Input
              disabled={mode !== 'create'}
              placeholder="VD: NCC-006"
              className="mono"
              maxLength={50}
            />
          </Form.Item>

          <Form.Item
            name="tax_code"
            label="Mã số thuế"
            rules={[
              { max: 20, message: 'Mã số thuế tối đa 20 ký tự.' },
              {
                pattern: TAX_PATTERN,
                message: 'Mã số thuế chỉ gồm chữ, số và dấu gạch ngang.',
              },
            ]}
          >
            <Input
              placeholder={readonly ? '—' : 'Nhập mã số thuế'}
              className="mono"
              maxLength={20}
            />
          </Form.Item>
        </div>

        <Form.Item
          name="name"
          label="Tên nhà cung cấp"
          rules={
            !readonly
              ? [
                  {
                    required: true,
                    whitespace: true,
                    message: 'Vui lòng nhập tên nhà cung cấp.',
                  },
                  { max: 255, message: 'Tên nhà cung cấp tối đa 255 ký tự.' },
                ]
              : undefined
          }
        >
          <Input placeholder="Nhập tên nhà cung cấp" maxLength={255} />
        </Form.Item>

        <Form.Item
          name="description"
          label="Mô tả"
          className="!mb-0"
          rules={[{ max: 2000, message: 'Mô tả tối đa 2000 ký tự.' }]}
        >
          <Input.TextArea
            rows={3}
            placeholder={readonly ? '—' : 'Nhập mô tả về đối tác cung ứng'}
            maxLength={2000}
          />
        </Form.Item>
      </section>

      {/* Nhóm B – Thông tin liên hệ */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
        <div className="mb-5 border-b border-[#E2E8F0] pb-3">
          <h2 className="text-base font-bold text-[#0F172A]">
            Thông tin liên hệ
          </h2>
          <p className="mt-0.5 text-xs text-[#475569]">
            Thông tin đầu mối liên hệ và địa chỉ của nhà cung cấp.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
          <Form.Item
            name="contact_name"
            label="Người liên hệ"
            rules={[{ max: 255, message: 'Người liên hệ tối đa 255 ký tự.' }]}
          >
            <Input
              placeholder={readonly ? '—' : 'Nhập tên người liên hệ'}
              maxLength={255}
            />
          </Form.Item>

          <Form.Item
            name="phone"
            label="Số điện thoại"
            rules={[
              { max: 20, message: 'Số điện thoại tối đa 20 ký tự.' },
              {
                pattern: PHONE_PATTERN,
                message: 'Số điện thoại chỉ gồm chữ số và + ( ) . -',
              },
            ]}
          >
            <Input
              placeholder={readonly ? '—' : 'VD: 0901 000 001'}
              className="tabular-nums"
              maxLength={20}
            />
          </Form.Item>
        </div>

        <Form.Item
          name="email"
          label="Email"
          rules={[
            { max: 255, message: 'Email tối đa 255 ký tự.' },
            { type: 'email', message: 'Email không hợp lệ.' },
          ]}
        >
          <Input
            placeholder={readonly ? '—' : 'VD: contact@example.com'}
            maxLength={255}
          />
        </Form.Item>

        <Form.Item
          name="address"
          label="Địa chỉ"
          className="!mb-0"
          rules={[{ max: 500, message: 'Địa chỉ tối đa 500 ký tự.' }]}
        >
          <Input.TextArea
            rows={2}
            placeholder={readonly ? '—' : 'Nhập địa chỉ nhà cung cấp'}
            maxLength={500}
          />
        </Form.Item>
      </section>
    </Form>
  )
}
