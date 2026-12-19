import { useState } from 'react'
import {
  Button,
  Checkbox,
  Empty,
  Image,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Tag,
} from 'antd'
import { formatDateTime } from '../../lib/format'
import { type Actions, type Asset, type Picture, path, src } from './api'

export function Pictures({ p, locked, run, busy }: Actions) {
  const [rows, setRows] = useState(p.images)
  const [scope, setScope] = useState('')
  const [kind, setKind] = useState('COVER')
  const [file, setFile] = useState<File>()
  const [alt, setAlt] = useState('')
  const [primary, setPrimary] = useState(false)
  const url = path(p.id) + '/images'
  const changed = JSON.stringify(rows) !== JSON.stringify(p.images)
  function set(row: Picture, data: Partial<Picture>) {
    setRows(
      rows.map((r) =>
        r.id === row.id
          ? { ...r, ...data }
          : data.is_primary && r.variant_id === row.variant_id
            ? { ...r, is_primary: false }
            : r,
      ),
    )
  }
  async function upload() {
    if (!file) return
    const body = new FormData()
    body.set('file', file)
    body.set('alt_text', alt)
    body.set('image_type', kind)
    body.set('is_primary', String(primary))
    body.set('sort_order', String(rows.length))
    if (scope) body.set('variant_id', scope)
    await run({ method: 'post', url, body })
  }
  return (
    <div className="grid min-w-0 gap-5">
      {!locked && (
        <section className="grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
          <label className="grid gap-1">
            Phạm vi
            <Select
              value={scope}
              onChange={setScope}
              options={[
                { value: '', label: 'Ảnh chung của ấn phẩm' },
                ...p.variants.map((v) => ({ value: v.id, label: v.sku })),
              ]}
            />
          </label>
          <label className="grid gap-1">
            Loại ảnh
            <Select
              value={kind}
              onChange={setKind}
              options={[
                { value: 'COVER', label: 'Ảnh bìa' },
                { value: 'BACK_COVER', label: 'Bìa sau' },
                { value: 'SPINE', label: 'Gáy sách' },
                { value: 'SAMPLE', label: 'Trang mẫu' },
                { value: 'CONTENTS', label: 'Mục lục' },
                { value: 'OTHER', label: 'Ảnh khác' },
              ]}
            />
          </label>
          <label className="grid gap-1">
            JPEG, PNG, WebP · tối đa 10 MB
            <input
              className="min-w-0 file:mr-2 file:rounded file:border file:p-1"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setFile(e.target.files?.[0])}
            />
          </label>
          <label className="grid gap-1">
            Mô tả ảnh
            <Input
              value={alt}
              maxLength={255}
              onChange={(e) => setAlt(e.target.value)}
            />
          </label>
          <Checkbox
            checked={primary}
            onChange={(e) => setPrimary(e.target.checked)}
          >
            Đặt làm ảnh đại diện
          </Checkbox>
          <Button
            type="primary"
            loading={busy}
            disabled={!file || changed}
            onClick={upload}
          >
            Tải ảnh lên
          </Button>
        </section>
      )}
      {!rows.length && <Empty description="Chưa có hình ảnh" />}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((row) => (
          <article
            key={row.id}
            className="grid min-w-0 gap-2 rounded-xl border border-slate-200 p-4"
          >
            <div className="flex justify-center rounded-lg bg-slate-50 p-2">
              <Image
                height={170}
                className="object-contain"
                alt={row.alt_text || row.file_name}
                src={src(p.id, row.id)}
              />
            </div>
            <strong className="truncate">
              {p.variants.find((v) => v.id === row.variant_id)?.sku ??
                'Ảnh chung'}{' '}
              · {row.image_type}
            </strong>
            <Input
              aria-label="Mô tả ảnh"
              placeholder="Mô tả ảnh"
              maxLength={255}
              value={row.alt_text ?? ''}
              disabled={locked || busy}
              onChange={(e) => set(row, { alt_text: e.target.value || null })}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label>
                Thứ tự{' '}
                <InputNumber
                  className="!w-20"
                  value={row.sort_order}
                  disabled={locked || busy}
                  min={0}
                  max={2147483647}
                  precision={0}
                  onChange={(n) => set(row, { sort_order: n ?? 0 })}
                />
              </label>
              <Checkbox
                checked={row.is_primary}
                disabled={locked || busy}
                onChange={(e) => set(row, { is_primary: e.target.checked })}
              >
                Đại diện
              </Checkbox>
            </div>
            {!locked && (
              <Popconfirm
                title="Gỡ ảnh khỏi ấn phẩm?"
                okText="Gỡ ảnh"
                cancelText="Hủy"
                onConfirm={async () => {
                  await run({ method: 'delete', url: url + '/' + row.id })
                }}
              >
                <Button disabled={busy || changed} danger>
                  Gỡ ảnh
                </Button>
              </Popconfirm>
            )}
          </article>
        ))}
      </div>
      {changed && !locked && (
        <div className="flex justify-end gap-2">
          <Button disabled={busy} onClick={() => setRows(p.images)}>
            Hoàn tác
          </Button>
          <Button
            type="primary"
            loading={busy}
            onClick={() =>
              void run({
                method: 'patch',
                url: url + '/display',
                body: {
                  images: rows.map((r) => ({
                    image_id: r.id,
                    alt_text: r.alt_text,
                    is_primary: r.is_primary,
                    sort_order: r.sort_order,
                  })),
                },
              })
            }
          >
            Lưu hiển thị ảnh
          </Button>
        </div>
      )}
    </div>
  )
}

export function Resources({ p, locked, run, busy }: Actions) {
  const digital = p.variants.filter((r) => r.variant_type === 'DIGITAL')
  const [selected, select] = useState(digital[0]?.id)
  const [target, setTarget] = useState<{
    mode: 'upload' | 'replace' | 'edit'
    asset?: Asset
  }>()
  const [file, setFile] = useState<File>()
  const [notes, setNotes] = useState('')
  if (!digital.length)
    return (
      <Empty description="Cần thêm biến thể số PDF hoặc EPUB để quản lý tệp." />
    )
  const variant = digital.find((v) => v.id === selected) ?? digital[0]!
  const url = '/variants/' + variant.id + '/digital-assets'
  function open(mode: 'upload' | 'replace' | 'edit', asset?: Asset) {
    setTarget({ mode, asset })
    setFile(undefined)
    setNotes(mode === 'edit' ? (asset?.version_notes ?? '') : '')
  }
  async function submit() {
    if (!target) return
    const item = target.asset
    if (target.mode === 'edit' && item) {
      if (
        await run({
          method: 'patch',
          url: url + '/' + item.id,
          body: { version_notes: notes.trim() || null },
        })
      )
        setTarget(undefined)
    } else if (file) {
      const body = new FormData()
      body.set('file', file)
      body.set('version_notes', notes.trim())
      if (
        await run({
          method: 'post',
          url: item ? url + '/' + item.id + '/replace' : url,
          body,
        })
      )
        setTarget(undefined)
    }
  }
  const assets = p.assets.filter((a) => a.variant_id === variant.id)
  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex flex-wrap justify-between gap-2">
        <Select
          className="min-w-56"
          value={variant.id}
          disabled={busy}
          onChange={(id) => select(id)}
          options={digital.map((v) => ({
            label: v.sku + ' · ' + v.format,
            value: v.id,
          }))}
        />
        {!locked && (
          <Button type="primary" onClick={() => open('upload')}>
            Tải phiên bản mới
          </Button>
        )}
      </div>
      {!assets.length && (
        <Empty description="Chưa có tài nguyên số cho biến thể này." />
      )}
      {assets.map((a) => (
        <section
          className="grid gap-2 rounded-xl border border-slate-200 p-4"
          key={a.id}
        >
          <div className="flex flex-wrap gap-2">
            <strong className="break-all">
              v{a.version} · {a.file_name}
            </strong>
            <Tag color={a.is_active ? 'green' : 'default'}>
              {a.is_active ? 'Đang hoạt động' : 'Chưa kích hoạt'}
            </Tag>
          </div>
          <div className="text-sm text-slate-500">
            {a.mime_type} · {Number(a.file_size_bytes).toLocaleString('vi-VN')}{' '}
            byte · {formatDateTime(a.created_at)}
          </div>
          <p className="whitespace-pre-wrap break-words">
            {a.version_notes || 'Chưa có ghi chú'}
          </p>
          {!locked && (
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy} onClick={() => open('edit', a)}>
                Sửa ghi chú
              </Button>
              {a.is_active && (
                <Button disabled={busy} onClick={() => open('replace', a)}>
                  Thay thế tệp
                </Button>
              )}
              <Popconfirm
                title={
                  a.is_active
                    ? 'Ngừng phiên bản này?'
                    : 'Kích hoạt phiên bản này và ngừng phiên bản đang dùng?'
                }
                okText="Xác nhận"
                cancelText="Hủy"
                onConfirm={async () => {
                  await run({
                    method: 'patch',
                    url: url + '/' + a.id,
                    body: { is_active: !a.is_active },
                  })
                }}
              >
                <Button disabled={busy} danger={a.is_active}>
                  {a.is_active ? 'Ngừng sử dụng' : 'Kích hoạt'}
                </Button>
              </Popconfirm>
            </div>
          )}
        </section>
      ))}
      {target && (
        <Modal
          open
          centered
          title={
            {
              upload: 'Tải phiên bản mới',
              edit: 'Cập nhật ghi chú',
              replace: 'Thay thế tài nguyên số',
            }[target.mode]
          }
          okText="Lưu"
          cancelText="Hủy bỏ"
          confirmLoading={busy}
          okButtonProps={{ disabled: target.mode !== 'edit' && !file }}
          onCancel={() => {
            if (!busy) setTarget(undefined)
          }}
          onOk={submit}
        >
          <div className="grid gap-4 py-3">
            {target.mode !== 'edit' && (
              <>
                <p>
                  {target.mode === 'replace'
                    ? 'Phiên bản mới sẽ hoạt động ngay. Tệp cũ được giữ trong lịch sử.'
                    : 'Tệp mới sẽ ở trạng thái chưa kích hoạt.'}
                </p>
                <label>
                  Tệp {variant.format} · tối đa 100 MB
                  <input
                    className="mt-2 block w-full file:mr-2 file:rounded file:border file:p-2"
                    type="file"
                    accept={'.' + variant.format.toLowerCase()}
                    onChange={(e) => setFile(e.target.files?.[0])}
                  />
                </label>
              </>
            )}
            <label>
              Ghi chú phiên bản
              <Input.TextArea
                rows={4}
                value={notes}
                maxLength={5000}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>
          </div>
        </Modal>
      )}
    </div>
  )
}
