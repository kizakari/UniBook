import { useState } from 'react'
import {
  Button,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Table,
} from 'antd'
import {
  formats,
  kinds,
  options,
  path,
  type Actions,
  type Variant,
} from './api'
import { State } from './shared'

function VariantForm({
  p,
  run,
  busy,
  variant,
  close,
}: Actions & { variant?: Variant; close: () => void }) {
  const [form] = Form.useForm()
  const kind =
    Form.useWatch('variant_type', form) ?? variant?.variant_type ?? 'PHYSICAL'
  const physical = kind === 'PHYSICAL'
  const save = async (values: Record<string, unknown>) => {
    const body: Record<string, unknown> = {
      format: values.format,
      price: String(values.price).trim(),
      weight_grams: physical ? (values.weight_grams ?? null) : null,
      page_count: values.page_count ?? null,
      isbn: String(values.isbn ?? '').trim() || null,
    }
    if (!variant) Object.assign(body, { sku: values.sku, variant_type: kind })
    if (
      await run({
        method: variant ? 'patch' : 'post',
        url: path(p.id) + '/variants' + (variant ? '/' + variant.id : ''),
        body,
      })
    )
      close()
  }
  return (
    <Modal
      open
      centered
      width={620}
      title={variant ? 'Chỉnh sửa biến thể' : 'Thêm biến thể'}
      okText="Lưu"
      cancelText="Hủy bỏ"
      confirmLoading={busy}
      maskClosable={false}
      onOk={() => form.submit()}
      onCancel={() => {
        if (!busy) close()
      }}
    >
      <Form
        layout="vertical"
        form={form}
        disabled={busy}
        onFinish={save}
        initialValues={
          variant ?? { variant_type: 'PHYSICAL', format: 'PAPERBACK' }
        }
      >
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Form.Item
            label="SKU"
            name="sku"
            rules={[{ required: true, whitespace: true, message: 'Nhập SKU.' }]}
          >
            <Input maxLength={50} disabled={!!variant || busy} />
          </Form.Item>
          <Form.Item
            label="Loại biến thể"
            name="variant_type"
            rules={[{ required: true }]}
          >
            <Select
              disabled={!!variant || busy}
              options={options(kinds)}
              onChange={(value) =>
                form.setFieldsValue({
                  format: value === 'DIGITAL' ? 'PDF' : 'PAPERBACK',
                  weight_grams: null,
                })
              }
            />
          </Form.Item>
          <Form.Item
            label="Định dạng"
            name="format"
            rules={[{ required: true }]}
          >
            <Select
              options={options(formats).filter(
                (x) =>
                  ['PAPERBACK', 'HARDCOVER'].includes(x.value) === physical,
              )}
            />
          </Form.Item>
          <Form.Item
            name="price"
            label="Giá bán (VND)"
            rules={[
              {
                required: true,
                pattern: /^(0|[1-9]\d{0,12})(\.\d{1,2})?$/,
                message: 'Nhập giá không âm, tối đa 2 số lẻ.',
              },
            ]}
          >
            <Input inputMode="decimal" placeholder="120000" />
          </Form.Item>
          <Form.Item name="isbn" label="ISBN">
            <Input maxLength={20} />
          </Form.Item>
          <Form.Item name="page_count" label="Số trang">
            <InputNumber
              min={1}
              max={2147483647}
              precision={0}
              className="!w-full"
            />
          </Form.Item>
          {physical && (
            <Form.Item name="weight_grams" label="Khối lượng (g)">
              <InputNumber
                min={1}
                max={2147483647}
                precision={0}
                className="!w-full"
              />
            </Form.Item>
          )}
        </div>
      </Form>
    </Modal>
  )
}
export function Variants(props: Actions) {
  const { p, locked, busy, run } = props
  const [target, setTarget] = useState<{ variant?: Variant }>()
  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>Biến thể ({p.variants.length})</strong>
        {!locked && (
          <Button type="primary" onClick={() => setTarget({})}>
            Thêm biến thể
          </Button>
        )}
      </div>
      <Table<Variant>
        rowKey="id"
        dataSource={p.variants}
        pagination={{ hideOnSinglePage: true }}
        scroll={{ x: 950 }}
        locale={{ emptyText: 'Chưa có biến thể' }}
        columns={[
          { title: 'SKU', dataIndex: 'sku' },
          {
            title: 'Loại / Định dạng',
            render: (_, r) => (
              <>
                {kinds[r.variant_type]} · {formats[r.format] ?? r.format}
              </>
            ),
          },
          { title: 'ISBN', render: (_, r) => r.isbn || '—' },
          {
            title: 'Giá bán',
            render: (_, r) =>
              Number(r.price).toLocaleString('vi-VN', {
                maximumFractionDigits: 2,
              }) + ' ₫',
          },
          { title: 'Trạng thái', render: (_, r) => <State value={r.status} /> },
          {
            title: 'Thao tác',
            render: (_, r) =>
              locked ? (
                '—'
              ) : (
                <>
                  <Button
                    type="link"
                    disabled={busy}
                    onClick={() => setTarget({ variant: r })}
                  >
                    Sửa
                  </Button>
                  <Popconfirm
                    title={
                      (r.status === 'ACTIVE'
                        ? 'Ngừng sử dụng '
                        : 'Kích hoạt lại ') +
                      r.sku +
                      '?'
                    }
                    okText="Xác nhận"
                    cancelText="Hủy"
                    onConfirm={async () => {
                      await run({
                        method: 'post',
                        url: path(p.id) + '/variants/' + r.id + '/status',
                        body: {
                          status: r.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
                        },
                      })
                    }}
                  >
                    <Button
                      type="link"
                      disabled={busy}
                      danger={r.status === 'ACTIVE'}
                    >
                      {r.status === 'ACTIVE' ? 'Ngừng' : 'Kích hoạt'}
                    </Button>
                  </Popconfirm>
                </>
              ),
          },
        ]}
        expandable={{
          expandedRowRender: (r) => (
            <span>
              Số trang {r.page_count ?? '—'} · Khối lượng{' '}
              {r.weight_grams ? r.weight_grams + ' g' : '—'} · Mã biến thể #
              {r.id}
            </span>
          ),
        }}
      />
      {target && (
        <VariantForm
          {...props}
          variant={target.variant}
          close={() => setTarget(undefined)}
        />
      )}
    </div>
  )
}
