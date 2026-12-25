// Màn WH-06 (Stitch 09-check-create): tạo phiếu kiểm kê và ghi nhận số thực đếm khi phiếu còn nháp.
// Snapshot tồn do server chốt khi tạo phiếu hoặc khi thêm SKU; số đếm không làm đổi tồn kho.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  App,
  Button,
  Input,
  InputNumber,
  Progress,
  Segmented,
  Select,
  Table,
  Tooltip,
  type TableProps,
} from 'antd'
import {
  ArrowLeftOutlined,
  CloseCircleOutlined,
  DeleteOutlined,
  PlusOutlined,
  SaveOutlined,
  SendOutlined,
} from '@ant-design/icons'
import { isApiError, isStaleError } from '../../../lib/api/client'
import { formatDateTime } from '../../../lib/format'
import {
  defaultWarehouseId,
  operableWarehouseIds,
  useCurrentUser,
} from '../../admin/current-user'
import { CoverPlaceholder } from '../../inventory/components/stock-level-tag'
import { formatLabel, type InventoryView } from '../../inventory/types'
import {
  ActionModal,
  type ActionModalConfig,
} from '../../stock-adjustment/components/action-modal'
import { AdjustmentStatusTag } from '../../stock-adjustment/components/adjustment-status-tag'
import { SkuPickerDrawer } from '../../stock-adjustment/components/sku-picker-drawer'
import { warehouseListQuery } from '../../warehouse/queries'
import { stocktakeApi } from '../api'
import { stocktakeKeys, useStocktakeMutation } from '../queries'
import {
  SCOPE_LABELS,
  type StocktakeDetail,
  type StocktakeScope,
} from '../types'
import { Card, Discrepancy, FieldLabel, qty, Stat } from './parts'

interface Row {
  variant_id: string
  sku: string
  title: string
  format: string
  /** Snapshot do server chốt; null = SKU vừa thêm, chưa lưu. */
  snapshot_qty: number | null
  /** Tồn hiện tại lúc chọn SKU (chỉ để hiển thị khi chưa có snapshot). */
  current_qty: number
  counted: number | null
  note: string
}

interface Draft {
  warehouse_id: string
  scope: StocktakeScope
  note: string
  rows: Row[]
}

const fromDoc = (doc: StocktakeDetail): Draft => ({
  warehouse_id: doc.warehouse_id,
  scope: doc.scope,
  note: doc.note ?? '',
  rows: doc.items.map((i) => ({
    variant_id: i.variant_id,
    sku: i.sku,
    title: i.title,
    format: i.format,
    snapshot_qty: i.snapshot_qty,
    current_qty: i.snapshot_qty,
    counted: i.counted_qty,
    note: i.note ?? '',
  })),
})

/** Giữ số đếm/ghi chú đang nhập khi nhận bản mới từ server (lưu dở hai bước). */
const mergeLocal = (server: Draft, local: Draft): Draft => {
  const mine = new Map(local.rows.map((r) => [r.variant_id, r]))
  return {
    ...server,
    note: local.note,
    rows: server.rows.map((r) => {
      const l = mine.get(r.variant_id)
      return l ? { ...r, counted: l.counted, note: l.note } : r
    }),
  }
}

const fingerprint = (d: Draft) =>
  JSON.stringify({
    note: d.note.trim(),
    rows: d.rows.map((r) => [r.variant_id, r.counted, r.note.trim()]),
  })

const baseQty = (r: Row) => r.snapshot_qty ?? r.current_qty

export function StocktakeEditor({
  doc,
  initialScope = 'PARTIAL',
}: {
  /** null = tạo mới. */
  doc: StocktakeDetail | null
  initialScope?: StocktakeScope
}) {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const user = useCurrentUser()
  const creating = doc === null
  const allowedWhIds = operableWarehouseIds(user)
  const warehouseLocked = allowedWhIds !== 'ALL' && allowedWhIds.length === 1
  const defaultWhId = defaultWarehouseId(user) ?? ''

  const initial = useMemo<Draft>(
    () =>
      doc
        ? fromDoc(doc)
        : {
            warehouse_id: defaultWhId,
            scope: initialScope,
            note: '',
            rows: [],
          },
    [doc, initialScope, defaultWhId],
  )
  const [draft, setDraft] = useState<Draft>(initial)
  // Đang lưu nhiều bước: không để bản trung gian từ server ghi đè số đang nhập.
  const saving = useRef(false)
  useEffect(() => {
    if (!saving.current) setDraft(initial)
  }, [initial])
  const dirty = !creating && fingerprint(draft) !== fingerprint(initial)

  const [pickerOpen, setPickerOpen] = useState(false)
  const [modal, setModal] = useState<ActionModalConfig | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState<'create' | 'save' | null>(null)

  const warehouses = useQuery(warehouseListQuery({ page: 1, limit: 100 }))
  const warehouseOptions = (warehouses.data?.data ?? [])
    .filter(
      (w) =>
        (w.status === 'ACTIVE' &&
          (allowedWhIds === 'ALL' || allowedWhIds.includes(w.id))) ||
        w.id === doc?.warehouse_id,
    )
    .map((w) => ({ value: w.id, label: `${w.code} – ${w.name}` }))
  const warehouseLabel = doc
    ? `${doc.warehouse_code} – ${doc.warehouse_name}`
    : (warehouseOptions.find((o) => o.value === draft.warehouse_id)?.label ??
      '')

  const createMutation = useStocktakeMutation(stocktakeApi.create)
  const updateMutation = useStocktakeMutation(
    (input: Parameters<typeof stocktakeApi.update>[1]) =>
      stocktakeApi.update(doc!.id, input),
  )
  const countsMutation = useStocktakeMutation(
    (input: Parameters<typeof stocktakeApi.counts>[1]) =>
      stocktakeApi.counts(doc!.id, input),
  )
  const submitMutation = useStocktakeMutation((version: number) =>
    stocktakeApi.submit(doc!.id, version),
  )
  const cancelMutation = useStocktakeMutation(
    (input: Parameters<typeof stocktakeApi.cancel>[1]) =>
      stocktakeApi.cancel(doc!.id, input),
  )

  const patch = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }))
  const patchRow = (variantId: string, p: Partial<Row>) =>
    setDraft((d) => ({
      ...d,
      rows: d.rows.map((r) =>
        r.variant_id === variantId ? { ...r, ...p } : r,
      ),
    }))

  const counted = draft.rows.filter((r) => r.counted !== null).length
  const discrepancies = draft.rows.filter(
    (r) =>
      r.counted !== null &&
      r.snapshot_qty !== null &&
      r.counted !== r.snapshot_qty,
  ).length

  function fail(problem: string) {
    setError(null)
    message.error(problem)
    return false
  }

  function checkDraft() {
    if (!draft.warehouse_id) return fail('Vui lòng chọn kho kiểm kê.')
    if (draft.scope === 'PARTIAL' && draft.rows.length === 0)
      return fail('Kiểm kê theo SKU cần chọn ít nhất một SKU.')
    return true
  }

  async function create() {
    if (!checkDraft()) return
    setBusy('create')
    setError(null)
    try {
      const created = await createMutation.mutateAsync({
        warehouse_id: draft.warehouse_id,
        scope: draft.scope,
        variant_ids:
          draft.scope === 'PARTIAL'
            ? draft.rows.map((r) => r.variant_id)
            : undefined,
        note: draft.note.trim() || null,
      })
      message.success(
        `Đã tạo phiếu ${created.stocktake_code} với ${created.item_count} SKU, mốc snapshot ${formatDateTime(created.snapshot_at!)}.`,
      )
      void navigate({
        to: '/admin/stocktakes/$stocktakeId',
        params: { stocktakeId: created.id },
        replace: true,
      })
    } catch (e) {
      setError(e)
    } finally {
      setBusy(null)
    }
  }

  /**
   * Lưu nháp: (1) đổi danh sách SKU hoặc ghi chú phiếu qua API-046, (2) số đếm và ghi chú dòng
   * qua API-035. Trả bản mới nhất để gửi duyệt ngay sau đó.
   */
  async function save(): Promise<StocktakeDetail> {
    let current = doc!
    saving.current = true
    try {
      const ids = draft.rows.map((r) => r.variant_id)
      const membershipChanged =
        current.scope === 'PARTIAL' &&
        [...ids].sort().join() !==
          current.items
            .map((i) => i.variant_id)
            .sort()
            .join()
      const note = draft.note.trim()
      const noteChanged = note !== (current.note ?? '')
      if (membershipChanged || noteChanged)
        current = await updateMutation.mutateAsync({
          version: current.version,
          ...(membershipChanged && { variant_ids: ids }),
          ...(noteChanged && { note: note || null }),
        })
      const byId = new Map(current.items.map((i) => [i.variant_id, i]))
      const items = draft.rows.flatMap((r) => {
        const item = byId.get(r.variant_id)
        if (!item) return []
        const rowNote = r.note.trim()
        if (item.counted_qty === r.counted && (item.note ?? '') === rowNote)
          return []
        return [
          {
            variant_id: r.variant_id,
            counted_qty: r.counted,
            note: rowNote || null,
          },
        ]
      })
      if (items.length)
        current = await countsMutation.mutateAsync({
          version: current.version,
          items,
        })
      setDraft(fromDoc(current))
      return current
    } catch (e) {
      // Bước 1 đã lưu mà bước 2 lỗi: nhận version mới nhưng giữ số đang nhập.
      if (current !== doc)
        setDraft((local) => mergeLocal(fromDoc(current), local))
      throw e
    } finally {
      saving.current = false
    }
  }

  async function saveDraft() {
    if (!checkDraft()) return
    setBusy('save')
    setError(null)
    try {
      const saved = await save()
      message.success(
        `Đã lưu phiếu ${saved.stocktake_code}: đã đếm ${saved.counted_count}/${saved.item_count} SKU.`,
      )
    } catch (e) {
      setError(e)
    } finally {
      setBusy(null)
    }
  }

  const reload = () => {
    setError(null)
    void queryClient.invalidateQueries({
      queryKey: stocktakeKeys.detail(doc!.id),
    })
  }

  function openSubmit() {
    if (!checkDraft()) return
    const missing = draft.rows.filter((r) => r.counted === null)
    if (missing.length)
      return fail(
        `Còn ${missing.length} SKU chưa kiểm đếm (${missing
          .slice(0, 3)
          .map((r) => r.sku)
          .join(
            ', ',
          )}${missing.length > 3 ? '…' : ''}). Nhập 0 nếu không có hàng.`,
      )
    setModal({
      title: 'Xác nhận gửi duyệt phiếu kiểm kê',
      okText: 'Xác nhận gửi duyệt',
      okKind: 'primary',
      body: (
        <>
          <p>
            Phiếu sẽ chuyển sang trạng thái <b>Chờ duyệt (PENDING_APPROVAL)</b>{' '}
            và khóa ghi nhận kiểm đếm. Tồn kho không thay đổi.
          </p>
          <div className="space-y-1.5 rounded-lg border border-[#E2E8F0] bg-slate-50 p-3">
            {(
              [
                ['Mã phiếu', doc!.stocktake_code],
                ['Kho kiểm kê', warehouseLabel],
                ['Đã kiểm đếm', `${counted}/${draft.rows.length} SKU`],
                ['SKU có chênh lệch', String(discrepancies)],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3">
                <span className="text-[#475569]">{k}:</span>
                <strong className="text-right">{v}</strong>
              </div>
            ))}
          </div>
          {dirty && (
            <p className="text-xs text-[#475569]">
              Thay đổi chưa lưu sẽ được lưu trước khi gửi duyệt.
            </p>
          )}
        </>
      ),
      onConfirm: async () => {
        const version = dirty ? (await save()).version : doc!.version
        const result = await submitMutation.mutateAsync(version)
        message.success(
          `Đã gửi duyệt phiếu ${result.stocktake_code}. Số liệu kiểm đếm đã được khóa.`,
        )
      },
    })
  }

  function openCancel() {
    setModal({
      title: 'Hủy phiếu kiểm kê',
      okText: 'Xác nhận hủy phiếu',
      okKind: 'danger',
      body: (
        <p>
          Phiếu sẽ chuyển sang trạng thái <b>Đã hủy (CANCELLED)</b>, không thể
          ghi nhận hoặc gửi duyệt lại. Tồn kho không thay đổi.
        </p>
      ),
      note: {
        label: 'Lý do hủy phiếu',
        required: true,
        requiredMessage: 'Vui lòng nhập lý do hủy phiếu.',
      },
      onConfirm: async (note) => {
        const result = await cancelMutation.mutateAsync({
          version: doc!.version,
          reason: note,
        })
        message.warning(`Đã hủy phiếu ${result.stocktake_code}.`)
      },
    })
  }

  function changeScope(next: StocktakeScope) {
    if (next === draft.scope) return
    if (creating) {
      patch({ scope: next, rows: [] })
      return
    }
    setModal({
      title: `Đổi phạm vi sang ${SCOPE_LABELS[next]}`,
      okText: 'Xác nhận đổi phạm vi',
      okKind: 'danger',
      body: (
        <>
          <p>
            Đổi phạm vi sẽ <b>chốt lại snapshot tồn</b> và{' '}
            <b>xóa toàn bộ số đã kiểm đếm</b> trên phiếu.
          </p>
          <p className="text-[#475569]">
            {next === 'FULL'
              ? 'Danh sách SKU sẽ là toàn bộ SKU đang có tồn tại kho.'
              : 'Danh sách SKU hiện tại được giữ lại; bạn có thể thêm hoặc bớt SKU sau đó.'}
          </p>
          {dirty && (
            <p className="text-xs text-red-600">
              Các thay đổi chưa lưu cũng sẽ bị bỏ.
            </p>
          )}
        </>
      ),
      onConfirm: async () => {
        const result = await updateMutation.mutateAsync({
          version: doc!.version,
          scope: next,
          ...(next === 'PARTIAL' && {
            variant_ids: doc!.items.map((i) => i.variant_id),
          }),
        })
        message.success(
          `Đã đổi phạm vi phiếu ${result.stocktake_code} sang ${SCOPE_LABELS[next]}.`,
        )
      },
    })
  }

  function addRows(rows: InventoryView[]) {
    setDraft((d) => ({
      ...d,
      rows: [
        ...d.rows,
        ...rows.map((r) => ({
          variant_id: r.variant_id,
          sku: r.sku,
          title: r.title,
          format: r.format,
          snapshot_qty: null,
          current_qty: r.quantity_on_hand,
          counted: null,
          note: '',
        })),
      ],
    }))
    setPickerOpen(false)
    message.success(`Đã thêm ${rows.length} SKU vào phiếu kiểm kê.`)
  }

  const actions: ReactNode = creating ? (
    <>
      <Link to="/admin/stocktakes">
        <Button>Hủy bỏ</Button>
      </Link>
      <Button
        type="primary"
        icon={<PlusOutlined />}
        loading={busy === 'create'}
        onClick={create}
      >
        Tạo phiếu kiểm kê
      </Button>
    </>
  ) : (
    <>
      <Button danger icon={<CloseCircleOutlined />} onClick={openCancel}>
        Hủy phiếu
      </Button>
      <Button
        icon={<SaveOutlined />}
        loading={busy === 'save'}
        disabled={!dirty}
        onClick={saveDraft}
      >
        Lưu nháp
      </Button>
      <Button
        type="primary"
        icon={<SendOutlined />}
        style={{ background: '#006A63' }}
        onClick={openSubmit}
      >
        Gửi duyệt
      </Button>
    </>
  )

  const partial = draft.scope === 'PARTIAL'

  const columns: TableProps<Row>['columns'] = [
    {
      title: 'Mã SKU và tên ấn phẩm',
      key: 'sku',
      render: (_, r) => (
        <div className="flex items-center gap-3">
          <CoverPlaceholder />
          <div className="min-w-0">
            <div
              className="max-w-[260px] truncate text-sm font-semibold text-[#0F172A]"
              title={r.title}
            >
              {r.title}
            </div>
            <div className="text-[11px] text-[#475569]">
              <span className="mono font-semibold text-[#1E293B]">{r.sku}</span>{' '}
              · {formatLabel(r.format)}
            </div>
          </div>
        </div>
      ),
    },
    {
      title: 'Tồn snapshot',
      key: 'snapshot',
      align: 'right',
      width: 120,
      render: (_, r) =>
        r.snapshot_qty !== null ? (
          <span className="font-semibold tabular-nums">
            {qty(r.snapshot_qty)}
          </span>
        ) : (
          <Tooltip title="Tồn hiện tại. Snapshot được chốt khi lưu phiếu.">
            <span className="tabular-nums text-[#475569]">
              {qty(r.current_qty)}*
            </span>
          </Tooltip>
        ),
    },
    {
      title: <span className="whitespace-normal">Số lượng thực đếm</span>,
      dataIndex: 'counted',
      align: 'right',
      width: 130,
      render: (value: number | null, r) =>
        creating ? (
          <span className="text-xs text-[#475569]">Sau khi tạo</span>
        ) : (
          <InputNumber
            className="!w-24"
            aria-label={`Số lượng thực đếm ${r.sku}`}
            precision={0}
            min={0}
            max={1_000_000}
            placeholder="Chưa đếm"
            value={value}
            onChange={(v) => patchRow(r.variant_id, { counted: v ?? null })}
          />
        ),
    },
    {
      title: 'Chênh lệch',
      key: 'diff',
      align: 'right',
      width: 100,
      render: (_, r) => (
        <Discrepancy
          value={r.counted === null ? null : r.counted - baseQty(r)}
        />
      ),
    },
    {
      title: 'Ghi chú từng dòng',
      dataIndex: 'note',
      width: 260,
      render: (note: string, r) => (
        <Input
          size="small"
          aria-label={`Ghi chú ${r.sku}`}
          placeholder="Ghi chú..."
          maxLength={1000}
          disabled={creating}
          value={note}
          onChange={(e) => patchRow(r.variant_id, { note: e.target.value })}
        />
      ),
    },
    {
      title: 'Trạng thái',
      key: 'state',
      align: 'center',
      width: 100,
      render: (_, r) =>
        r.counted !== null ? (
          <span className="whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
            Đã đếm
          </span>
        ) : (
          <span className="whitespace-nowrap rounded-full border border-[#E2E8F0] bg-slate-100 px-2 py-0.5 text-xs font-semibold text-[#475569]">
            Chưa đếm
          </span>
        ),
    },
  ]
  if (partial)
    columns.push({
      title: 'Xóa',
      key: 'remove',
      align: 'center',
      width: 60,
      render: (_, r) => (
        <Tooltip title="Xóa SKU khỏi phiếu">
          <Button
            type="text"
            danger
            icon={<DeleteOutlined />}
            aria-label={`Xóa SKU ${r.sku}`}
            onClick={() =>
              patch({
                rows: draft.rows.filter((x) => x.variant_id !== r.variant_id),
              })
            }
          />
        </Tooltip>
      ),
    })

  const percent = draft.rows.length
    ? Math.round((counted / draft.rows.length) * 1000) / 10
    : 0

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
        <div className="flex items-start gap-3">
          <Link
            to="/admin/stocktakes"
            aria-label="Quay lại danh sách phiếu kiểm kê"
          >
            <Button icon={<ArrowLeftOutlined />} />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                {creating
                  ? draft.scope === 'FULL'
                    ? 'Tạo phiếu kiểm kê toàn kho'
                    : 'Tạo phiếu kiểm kê theo SKU'
                  : `Phiếu kiểm kê ${doc.stocktake_code}`}
              </h1>
              {creating ? (
                <span className="rounded-full border border-[#E2E8F0] bg-slate-100 px-2 py-0.5 text-xs font-semibold text-[#475569]">
                  Khởi tạo mới
                </span>
              ) : (
                <AdjustmentStatusTag status={doc.status} />
              )}
              {dirty && (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
                  Chưa lưu thay đổi
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-[#475569]">
              Ghi nhận số lượng thực đếm tại kho dựa trên tồn snapshot tại thời
              điểm tạo phiếu.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>
      </div>

      {error != null && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setError(null)}
          message={
            isApiError(error) ? error.message : 'Không thể lưu phiếu kiểm kê.'
          }
          action={
            isStaleError(error) && !creating ? (
              <Button size="small" onClick={reload}>
                Tải lại dữ liệu
              </Button>
            ) : undefined
          }
        />
      )}

      <Card>
        {doc && (
          <div className="mb-4 flex flex-wrap gap-x-8 gap-y-1 border-b border-[#E2E8F0] pb-4 text-xs text-[#475569]">
            <span>
              Mã phiếu:{' '}
              <b className="mono text-[#0F172A]">{doc.stocktake_code}</b>
            </span>
            <span>
              Người lập: <b className="text-[#0F172A]">{doc.created_by_name}</b>
            </span>
            <span>
              Thời gian lập:{' '}
              <b className="text-[#0F172A]">{formatDateTime(doc.created_at)}</b>
            </span>
            <span>
              Mốc snapshot:{' '}
              <b className="text-[#0F172A]">
                {doc.snapshot_at ? formatDateTime(doc.snapshot_at) : '—'}
              </b>
            </span>
          </div>
        )}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <label>
            <FieldLabel required>Kho kiểm kê</FieldLabel>
            <Select
              className="w-full"
              aria-label="Kho kiểm kê"
              placeholder="Chọn kho đang hoạt động"
              options={warehouseOptions}
              loading={warehouses.isPending}
              value={draft.warehouse_id || undefined}
              disabled={!creating || warehouseLocked}
              showSearch
              optionFilterProp="label"
              onChange={(v: string) => {
                if (draft.rows.length)
                  message.info(
                    'Đã đổi kho kiểm kê. Danh sách SKU được làm mới.',
                  )
                patch({ warehouse_id: v, rows: [] })
              }}
            />
            {!creating && (
              <span className="mt-1 block text-[11px] text-[#475569]">
                Đã khóa kho vì phiếu đã có danh sách SKU và mốc snapshot.
              </span>
            )}
          </label>
          <div>
            <FieldLabel required>Phạm vi kiểm kê</FieldLabel>
            <Segmented<StocktakeScope>
              block
              aria-label="Phạm vi kiểm kê"
              value={draft.scope}
              onChange={changeScope}
              options={[
                { value: 'FULL', label: 'Toàn kho' },
                { value: 'PARTIAL', label: 'Theo SKU' },
              ]}
            />
          </div>
          <label>
            <FieldLabel>Ghi chú đợt kiểm kê</FieldLabel>
            <Input
              aria-label="Ghi chú đợt kiểm kê"
              placeholder="VD: Kiểm kê định kỳ nhóm giáo trình CNTT"
              maxLength={1000}
              value={draft.note}
              onChange={(e) => patch({ note: e.target.value })}
            />
          </label>
        </div>
      </Card>

      <Card bodyClass="">
        <div className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Tổng số SKU" value={draft.rows.length} />
            <Stat label="Đã kiểm đếm" value={counted} tone="success" />
            <Stat label="Chưa kiểm đếm" value={draft.rows.length - counted} />
            <Stat
              label="SKU có chênh lệch"
              value={discrepancies}
              tone="warning"
            />
          </div>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="w-full max-w-md">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-[#0F172A]">
                  Tiến độ kiểm đếm
                </span>
                <span className="font-semibold text-[#006A63]">
                  {counted} / {draft.rows.length} SKU (
                  {percent.toLocaleString('vi-VN')}%)
                </span>
              </div>
              <Progress
                percent={percent}
                showInfo={false}
                strokeColor="#006A63"
                size="small"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-[#475569]">
                Ô trống = chưa đếm · Nhập 0 = đã đếm và không có hàng
              </span>
              {partial && (
                <Tooltip
                  title={draft.warehouse_id ? '' : 'Chọn kho kiểm kê trước.'}
                >
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    style={
                      draft.warehouse_id ? { background: '#006A63' } : undefined
                    }
                    disabled={!draft.warehouse_id}
                    onClick={() => setPickerOpen(true)}
                  >
                    Chọn thêm SKU
                  </Button>
                </Tooltip>
              )}
            </div>
          </div>
          {creating && draft.scope === 'FULL' && (
            <Alert
              type="info"
              showIcon
              message="Khi tạo phiếu, hệ thống lấy toàn bộ SKU đang có trong tồn kho của kho đã chọn và chốt snapshot tồn tại thời điểm đó."
            />
          )}
          {!creating && draft.rows.some((r) => r.snapshot_qty === null) && (
            <Alert
              type="warning"
              showIcon
              message="Có SKU mới thêm chưa có snapshot (đánh dấu *). Lưu nháp để chốt tồn snapshot cho các SKU này."
            />
          )}
        </div>
        <Table<Row>
          rowKey="variant_id"
          size="small"
          columns={columns}
          dataSource={draft.rows}
          scroll={{ x: 960 }}
          pagination={
            draft.rows.length > 50
              ? { pageSize: 50, showSizeChanger: false, className: '!px-4' }
              : false
          }
          locale={{
            emptyText: (
              <div className="py-8 text-sm text-[#475569]">
                {draft.scope === 'FULL'
                  ? 'Danh sách SKU sẽ được lấy tự động khi tạo phiếu.'
                  : 'Chưa có SKU nào. Nhấn "Chọn thêm SKU" để chọn từ tồn kho của kho đã chọn.'}
              </div>
            ),
          }}
        />
        <div className="flex flex-col gap-3 border-t border-[#E2E8F0] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-xs text-[#475569]">
            Ghi nhận kiểm đếm không tự động thay đổi số lượng tồn kho cho đến
            khi phiếu được duyệt và điều chỉnh.
          </span>
          <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>
        </div>
      </Card>

      <SkuPickerDrawer
        open={pickerOpen}
        title="Chọn SKU kiểm kê"
        addText="Thêm vào phiếu"
        warehouseId={draft.warehouse_id}
        warehouseLabel={warehouseLabel}
        existing={new Set(draft.rows.map((r) => r.variant_id))}
        onClose={() => setPickerOpen(false)}
        onAdd={addRows}
      />
      <ActionModal config={modal} onClose={() => setModal(null)} />
    </div>
  )
}
