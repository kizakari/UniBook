import { useState } from 'react'
import { Alert, Button, Descriptions, Input, Modal, Select, Tabs } from 'antd'
import {
  ArrowLeftOutlined,
  EditOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import { formatDateTime } from '../../lib/format'
import { path, states, src, type Actions, type Product } from './api'
import { Header, Links, linksInput, panel, State } from './shared'
import { Variants } from './variants'
import { Pictures, Resources } from './media'

function Authors({ p, refs, locked, busy, run }: Actions) {
  const [links, setLinks] = useState(p.authors)
  return (
    <div className="grid gap-4">
      <Links
        refs={refs}
        value={links}
        onChange={setLinks}
        disabled={locked || busy}
      />
      {!locked && (
        <div className="flex justify-end gap-2">
          <Button disabled={busy} onClick={() => setLinks(p.authors)}>
            Đặt lại
          </Button>
          <Button
            type="primary"
            loading={busy}
            disabled={JSON.stringify(links) === JSON.stringify(p.authors)}
            onClick={() =>
              void run({
                method: 'put',
                url: path(p.id) + '/authors',
                body: { authors: linksInput(links) },
              })
            }
          >
            Lưu liên kết
          </Button>
        </div>
      )}
    </div>
  )
}
type Props = Actions & {
  back: () => void
  edit: () => void
  reload: () => void
  version: string
  canManage?: boolean
}
export function Profile(props: Props) {
  const {
    p,
    locked,
    busy,
    back,
    edit,
    reload,
    version,
    run,
    canManage = true,
  } = props
  const [tab, setTab] = useState('summary')
  const [next, setNext] = useState<Product['status']>()
  const [reason, setReason] = useState('')
  const archived = p.status === 'ARCHIVED'
  const cover = p.images.find((x) => !x.variant_id && x.is_primary)
  const choices: Product['status'][] = archived
    ? ['DRAFT']
    : [p.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE', 'ARCHIVED']
  const info = [
    ['Tên ấn phẩm', p.title],
    ['Danh mục', p.category_name],
    ['Nhà xuất bản', p.publisher],
    ['Năm xuất bản', p.publication_year],
    ['Lần xuất bản', p.edition],
    ['Ngôn ngữ', p.language],
    ['Ngày tạo', formatDateTime(p.created_at)],
    ['Cập nhật gần nhất', formatDateTime(p.updated_at)],
    ['Đường dẫn', p.slug],
  ] as const
  async function change() {
    if (!next) return
    const body = archived ? { reason } : { status: next, reason }
    if (
      await run({
        method: 'post',
        url: path(p.id) + (archived ? '/restore' : '/status'),
        body,
      })
    ) {
      setNext(undefined)
      setReason('')
    }
  }
  const summary = (
    <div className="grid gap-6">
      <Descriptions
        bordered
        size="small"
        column={{ xs: 1, sm: 1, md: 2, lg: 2, xl: 2, xxl: 2 }}
        items={info.map(([label, value]) => ({
          key: label,
          label,
          children: <span className="break-words">{value || '—'}</span>,
        }))}
      />
      <div>
        <h3 className="mb-2 font-semibold">Mô tả</h3>
        <p className="whitespace-pre-wrap break-words text-slate-600">
          {p.description || 'Chưa có mô tả.'}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {['authors', 'variants', 'images', 'assets'].map((key, i) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className="cursor-pointer rounded-xl border border-slate-200 p-4 text-left hover:border-teal-600 hover:bg-teal-50"
          >
            <span className="block text-sm text-slate-500">
              {['Tác giả liên kết', 'Biến thể', 'Hình ảnh', 'Tài nguyên số'][i]}
            </span>
            <strong className="text-2xl text-[#006A63]">
              {[p.authors, p.variants, p.images, p.assets][i]?.length}
            </strong>
          </button>
        ))}
      </div>
    </div>
  )
  return (
    <>
      <Header title="Hồ sơ chi tiết ấn phẩm">
        <Button icon={<ArrowLeftOutlined />} onClick={back}>
          Danh sách
        </Button>
        <Button icon={<ReloadOutlined />} onClick={reload} disabled={busy}>
          Tải lại
        </Button>
        {!locked && (
          <Button icon={<EditOutlined />} onClick={edit} disabled={busy}>
            Chỉnh sửa
          </Button>
        )}
        {canManage && (
          <Button
            type="primary"
            disabled={busy}
            onClick={() => {
              setNext(choices[0])
              setReason('')
            }}
          >
            {archived ? 'Khôi phục ấn phẩm' : 'Thay đổi trạng thái'}
          </Button>
        )}
      </Header>
      {archived && (
        <Alert
          type="warning"
          showIcon
          message="Ấn phẩm đã lưu trữ. Khôi phục về bản nháp để chỉnh sửa."
        />
      )}
      <div className={panel}>
        <div className="flex items-center gap-4 pb-4">
          {cover && (
            <img
              src={src(p.id, cover.id)}
              className="h-24 w-16 rounded object-cover"
              alt={cover.alt_text || ''}
            />
          )}
          <div className="min-w-0">
            <State value={p.status} />
            <span className="text-sm text-slate-600">{p.category_name}</span>
            <h2 className="my-2 break-words text-xl font-bold">{p.title}</h2>
            <p className="text-sm text-slate-500">
              {[
                p.publisher,
                p.publication_year,
                p.language,
                p.variants.length + ' biến thể',
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </div>
        <Tabs
          activeKey={tab}
          onChange={setTab}
          items={[
            { key: 'summary', label: 'Tổng quan', children: summary },
            {
              key: 'authors',
              label: 'Tác giả',
              children: <Authors key={version} {...props} />,
            },
            {
              key: 'variants',
              label: 'Biến thể',
              children: <Variants key={version} {...props} />,
            },
            {
              key: 'images',
              label: 'Hình ảnh',
              children: <Pictures key={version} {...props} />,
            },
            {
              key: 'assets',
              label: 'Tài nguyên số',
              children: <Resources key={p.id} {...props} />,
            },
          ]}
        />
      </div>
      {next && (
        <Modal
          open
          centered
          title={archived ? 'Khôi phục ấn phẩm' : 'Thay đổi trạng thái'}
          okButtonProps={{ danger: next === 'ARCHIVED' }}
          confirmLoading={busy}
          onCancel={() => {
            if (!busy) setNext(undefined)
          }}
          onOk={change}
          okText="Xác nhận"
          cancelText="Hủy bỏ"
        >
          <div className="grid gap-4 py-3">
            <strong>{p.title}</strong>
            {archived ? (
              <p>Khôi phục về bản nháp. Các biến thể giữ nguyên trạng thái.</p>
            ) : (
              <Select
                value={next}
                onChange={(val) => setNext(val)}
                options={choices.map((value) => ({
                  value,
                  label: states[value],
                }))}
              />
            )}
            {next === 'ARCHIVED' && (
              <Alert
                type="warning"
                message="Ấn phẩm sẽ chuyển sang chế độ chỉ đọc. Tồn kho và lịch sử được giữ nguyên."
              />
            )}
            <Input.TextArea
              rows={3}
              maxLength={1000}
              placeholder="Lý do (không bắt buộc)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        </Modal>
      )}
    </>
  )
}
