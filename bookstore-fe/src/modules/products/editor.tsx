import { useState } from 'react'
import { Alert, Button, Form, Input, InputNumber, Select } from 'antd'
import { ArrowLeftOutlined } from '@ant-design/icons'
import { type Detail, type Refs, type Command, path } from './api'
import { Header, Links, linksInput, panel, State } from './shared'

export function Editor({
  p,
  refs,
  back,
  run,
  busy,
}: {
  p?: Detail
  refs: Refs
  back: () => void
  run: (cmd: Command) => Promise<boolean>
  busy: boolean
}) {
  const [links, setLinks] = useState(p?.authors ?? [])
  if (p?.status === 'ARCHIVED')
    return (
      <Alert
        type="warning"
        message="Hãy khôi phục ấn phẩm trước khi chỉnh sửa."
        action={<Button onClick={back}>Quay lại</Button>}
      />
    )
  function submit(values: Record<string, unknown>) {
    const keys = [
      'title',
      'category_id',
      'publisher',
      'publication_year',
      'description',
      'language',
      'edition',
      ...(p ? ['slug'] : []),
    ]
    const body = Object.fromEntries(
      Object.entries(values)
        .filter(([key]) => keys.includes(key))
        .map(([key, v]) => [
          key,
          typeof v === 'string' ? v.trim() || null : (v ?? null),
        ]),
    )
    if (!p) body.authors = linksInput(links)
    if (p) {
      for (const key of Object.keys(body))
        if (body[key] === p[key as keyof Detail]) delete body[key]
      if (!Object.keys(body).length) {
        back()
        return
      }
    }
    void run({
      method: p ? 'patch' : 'post',
      url: p ? path(p.id) : '/products',
      body,
    })
  }
  return (
    <Form
      layout="vertical"
      disabled={busy}
      initialValues={p ? { ...p } : undefined}
      onFinish={submit}
      className="grid min-w-0 gap-5"
    >
      <Header title={p ? 'Chỉnh sửa ấn phẩm' : 'Tạo ấn phẩm mới'}>
        <Button icon={<ArrowLeftOutlined />} onClick={back}>
          Quay lại
        </Button>
      </Header>
      <div className="grid items-start gap-5 xl:grid-cols-3">
        <div className="grid min-w-0 gap-5 xl:col-span-2">
          <section className={panel}>
            <h2 className="mb-4 text-lg font-semibold">Thông tin cơ bản</h2>
            <Form.Item
              name="title"
              label="Tên ấn phẩm"
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: 'Nhập tên ấn phẩm.',
                },
              ]}
            >
              <Input maxLength={255} showCount />
            </Form.Item>
            <Form.Item
              name="category_id"
              label="Danh mục"
              rules={[{ required: true, message: 'Chọn danh mục.' }]}
            >
              <Select
                showSearch
                optionFilterProp="label"
                options={refs.categories
                  .filter(
                    (c) => c.status === 'ACTIVE' || c.id === p?.category_id,
                  )
                  .map((c) => ({
                    label:
                      c.name + (c.status === 'ACTIVE' ? '' : ' (đã ngừng)'),
                    value: c.id,
                    disabled: c.status !== 'ACTIVE',
                  }))}
              />
            </Form.Item>
            <Form.Item name="description" label="Mô tả">
              <Input.TextArea
                autoSize={{ minRows: 4, maxRows: 12 }}
                maxLength={20000}
              />
            </Form.Item>
            <div className="grid gap-x-4 sm:grid-cols-2">
              <Form.Item name="publisher" label="Nhà xuất bản">
                <Input maxLength={255} />
              </Form.Item>
              <Form.Item name="publication_year" label="Năm xuất bản">
                <InputNumber
                  min={1}
                  max={9999}
                  precision={0}
                  className="!w-full"
                />
              </Form.Item>
              <Form.Item name="edition" label="Lần xuất bản">
                <Input maxLength={100} />
              </Form.Item>
              <Form.Item name="language" label="Ngôn ngữ">
                <Input maxLength={20} />
              </Form.Item>
            </div>
          </section>
          <section className={panel}>
            <h2 className="mb-3 text-lg font-semibold">Tác giả liên kết</h2>
            {p && (
              <p className="mb-3 text-slate-500">
                Để thay đổi liên kết, mở tab Tác giả trong hồ sơ.
              </p>
            )}
            <Links
              refs={refs}
              value={links}
              onChange={setLinks}
              disabled={Boolean(p)}
            />
          </section>
        </div>
        <aside className={panel}>
          <h2 className="mb-4 text-lg font-semibold">Thông tin hệ thống</h2>
          {p ? (
            <Form.Item
              name="slug"
              label="Đường dẫn (slug)"
              rules={[
                {
                  required: true,
                  pattern: /^[a-z0-9]+(-[a-z0-9]+)*$/,
                  message: 'Dùng chữ thường không dấu, số và gạch nối.',
                },
              ]}
            >
              <Input maxLength={255} />
            </Form.Item>
          ) : (
            <p className="mb-4 text-sm text-slate-500">
              Đường dẫn được tạo tự động khi lưu. Thêm biến thể, ảnh và tệp số
              trong hồ sơ sau khi tạo.
            </p>
          )}
          <State value={p?.status ?? 'DRAFT'} />
        </aside>
      </div>
      <div className="flex justify-end gap-2">
        <Button onClick={back}>Hủy bỏ</Button>
        <Button loading={busy} type="primary" htmlType="submit">
          {p ? 'Lưu thay đổi' : 'Lưu bản nháp'}
        </Button>
      </div>
    </Form>
  )
}
