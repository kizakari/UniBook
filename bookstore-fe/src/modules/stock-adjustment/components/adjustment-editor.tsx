// Màn WH-09 (Stitch 06-adjustment-detail): tạo, sửa nháp, gửi duyệt, xét duyệt, hủy và xem kết quả
// đề xuất điều chỉnh tồn kho. Thao tác nào hiện ra phụ thuộc trạng thái đề xuất và người đang đăng nhập.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  App,
  Button,
  Input,
  InputNumber,
  Select,
  Table,
  Tabs,
  Tooltip,
  type TableProps,
} from 'antd'
import {
  ArrowLeftOutlined,
  CheckOutlined,
  CloseCircleOutlined,
  CloseOutlined,
  DeleteOutlined,
  ExportOutlined,
  FallOutlined,
  HistoryOutlined,
  InboxOutlined,
  PlusOutlined,
  RiseOutlined,
  SaveOutlined,
  SendOutlined,
  StopOutlined,
  SwapOutlined,
  UnorderedListOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import { isApiError, isStaleError } from '../../../lib/api/client'
import { formatDateTime } from '../../../lib/format'
import {
  canOperateWarehouse,
  defaultWarehouseId,
  operableWarehouseIds,
  permissions,
  useCurrentUser,
} from '../../admin/current-user'
import { CoverPlaceholder } from '../../inventory/components/stock-level-tag'
import { formatLabel, type InventoryView } from '../../inventory/types'
import {
  MovementTypeTag,
  QuantityChange,
} from '../../stock-movement/components/movement-type-tag'
import type { Movement } from '../../stock-movement/types'
import type { StocktakeDetail } from '../../stocktake/types'
import { warehouseListQuery } from '../../warehouse/queries'
import { adjustmentApi } from '../api'
import { adjustmentKeys, useAdjustmentMutation } from '../queries'
import {
  canCancel,
  canEdit,
  canReview,
  isOwnAdjustment,
  REASON_CODES,
  REASON_LABELS,
  type AdjustmentDetail,
  type ReasonCode,
} from '../types'
import { ActionModal, type ActionModalConfig } from './action-modal'
import { AdjustmentStatusTag } from './adjustment-status-tag'
import { SkuPickerDrawer } from './sku-picker-drawer'

export type EditorTab = 'detail' | 'history' | 'movements'

interface Row {
  variant_id: string
  sku: string
  title: string
  format: string
  /** "Tồn lúc lập": snapshot do server lưu, hoặc tồn hiện tại với dòng mới thêm chưa lưu. */
  base_qty: number
  delta: number | null
  note: string
}

interface Draft {
  warehouse_id: string
  reason_code: ReasonCode | ''
  reason: string
  rows: Row[]
}

const EMPTY: Draft = { warehouse_id: '', reason_code: '', reason: '', rows: [] }

/** Đề xuất lập từ phiếu kiểm kê đã duyệt: mỗi SKU chênh lệch là một dòng, delta = chênh lệch. */
const fromStocktake = (st: StocktakeDetail): Draft => ({
  warehouse_id: st.warehouse_id,
  reason_code: 'STOCKTAKE_VARIANCE',
  reason: `Xử lý chênh lệch theo phiếu kiểm kê ${st.stocktake_code}.`,
  rows: st.items
    .filter((i) => (i.discrepancy_qty ?? 0) !== 0)
    .map((i) => ({
      variant_id: i.variant_id,
      sku: i.sku,
      title: i.title,
      format: i.format,
      base_qty: i.snapshot_qty,
      delta: i.discrepancy_qty,
      note: i.note ?? '',
    })),
})

const fromDoc = (doc: AdjustmentDetail | null): Draft =>
  doc
    ? {
        warehouse_id: doc.warehouse_id,
        reason_code: doc.reason_code as ReasonCode,
        reason: doc.reason,
        rows: doc.items.map((i) => ({
          variant_id: i.variant_id,
          sku: i.sku,
          title: i.title,
          format: i.format,
          base_qty: i.snapshot_qty,
          delta: i.delta,
          note: i.note ?? '',
        })),
      }
    : EMPTY

const sameDraft = (a: Draft, b: Draft) =>
  JSON.stringify({ ...a, rows: a.rows.map(({ base_qty: _, ...r }) => r) }) ===
  JSON.stringify({ ...b, rows: b.rows.map(({ base_qty: _, ...r }) => r) })

/** Kiểm tra giống server để báo lỗi sớm; server vẫn kiểm tra lại. */
function validate(d: Draft): string | null {
  if (!d.warehouse_id) return 'Vui lòng chọn kho điều chỉnh.'
  if (!d.reason_code) return 'Vui lòng chọn mã lý do điều chỉnh.'
  if (!d.reason.trim()) return 'Vui lòng nhập nội dung lý do điều chỉnh.'
  if (d.rows.length === 0)
    return 'Đề xuất phải có ít nhất một dòng SKU điều chỉnh.'
  for (const r of d.rows) {
    if (!r.delta || !Number.isInteger(r.delta))
      return `Số lượng điều chỉnh của SKU ${r.sku} phải là số nguyên khác 0.`
    if (r.base_qty + r.delta < 0)
      return `Tồn kho dự kiến sau điều chỉnh của SKU ${r.sku} không được âm.`
  }
  return null
}

const toItems = (d: Draft) =>
  d.rows.map((r) => ({
    variant_id: r.variant_id,
    delta: r.delta ?? 0,
    note: r.note.trim() || null,
  }))

const qty = (n: number) => n.toLocaleString('vi-VN')

export function AdjustmentEditor({
  doc,
  source,
  tab = 'detail',
  onTabChange,
}: {
  /** null = tạo mới. */
  doc: AdjustmentDetail | null
  /** Tạo mới từ phiếu kiểm kê đã duyệt. */
  source?: StocktakeDetail
  tab?: EditorTab
  onTabChange?: (tab: EditorTab) => void
}) {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const user = useCurrentUser()

  const creating = doc === null
  const canOperate = creating
    ? permissions.manageStockAdjustments(user)
    : canOperateWarehouse(user, doc.warehouse_id)
  const canApprove = doc
    ? permissions.approveStockAdjustments(user, doc.warehouse_id)
    : false
  const editable = (creating || canEdit(doc.status)) && canOperate
  const own = doc ? isOwnAdjustment(doc, user.id) : false

  const allowedWhIds = operableWarehouseIds(user)
  const warehouseLocked = allowedWhIds !== 'ALL' && allowedWhIds.length === 1
  const defaultWhId = defaultWarehouseId(user) ?? ''

  // Lập từ kiểm kê: kho và số điều chỉnh theo phiếu kiểm kê, chỉ được bỏ bớt dòng.
  const linked = Boolean(source || doc?.stocktake_id)
  const stocktakeCode = source?.stocktake_code ?? doc?.stocktake_code ?? null
  const initial = useMemo(() => {
    if (doc === null && source) return fromStocktake(source)
    const base = fromDoc(doc)
    if (doc === null && !base.warehouse_id && defaultWhId) {
      return { ...base, warehouse_id: defaultWhId }
    }
    return base
  }, [doc, source, defaultWhId])
  const [draft, setDraft] = useState<Draft>(initial)
  // Bản mới từ server (sau khi lưu hoặc tải lại) thay cho bản đang sửa.
  useEffect(() => setDraft(initial), [initial])
  const dirty = editable && !creating && !sameDraft(draft, initial)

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
        w.id === doc?.warehouse_id ||
        w.id === source?.warehouse_id,
    )
    .map((w) => ({ value: w.id, label: `${w.code} – ${w.name}` }))
  const warehouseLabel = doc
    ? `${doc.warehouse_code} – ${doc.warehouse_name}`
    : (warehouseOptions.find((o) => o.value === draft.warehouse_id)?.label ??
      '')

  const createMutation = useAdjustmentMutation(adjustmentApi.create)
  const updateMutation = useAdjustmentMutation(
    (input: Parameters<typeof adjustmentApi.update>[1]) =>
      adjustmentApi.update(doc!.id, input),
  )
  const submitMutation = useAdjustmentMutation((version: number) =>
    adjustmentApi.submit(doc!.id, version),
  )
  const reviewMutation = useAdjustmentMutation(
    (input: Parameters<typeof adjustmentApi.review>[1]) =>
      adjustmentApi.review(doc!.id, input),
  )
  const cancelMutation = useAdjustmentMutation(
    (input: Parameters<typeof adjustmentApi.cancel>[1]) =>
      adjustmentApi.cancel(doc!.id, input),
  )

  const patch = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }))
  const patchRow = (variantId: string, p: Partial<Row>) =>
    setDraft((d) => ({
      ...d,
      rows: d.rows.map((r) =>
        r.variant_id === variantId ? { ...r, ...p } : r,
      ),
    }))

  function checkDraft() {
    const problem = validate(draft)
    if (problem) {
      setError(null)
      message.error(problem)
      return false
    }
    return true
  }

  async function create() {
    if (!checkDraft()) return
    setBusy('create')
    setError(null)
    try {
      const created = await createMutation.mutateAsync({
        warehouse_id: draft.warehouse_id,
        stocktake_id: source?.id ?? null,
        reason_code: draft.reason_code as ReasonCode,
        reason: draft.reason.trim(),
        items: toItems(draft),
      })
      message.success(
        `Đã tạo đề xuất ${created.adjustment_code} ở trạng thái Bản nháp.`,
      )
      void navigate({
        to: '/admin/stock-adjustments/$adjustmentId',
        params: { adjustmentId: created.id },
        replace: true,
      })
    } catch (e) {
      setError(e)
    } finally {
      setBusy(null)
    }
  }

  /** Lưu bản nháp; trả version mới để gửi duyệt ngay sau đó. */
  async function save(quiet = false) {
    const saved = await updateMutation.mutateAsync({
      version: doc!.version,
      reason_code: draft.reason_code as ReasonCode,
      reason: draft.reason.trim(),
      items: toItems(draft),
    })
    if (!quiet)
      message.success(`Đã lưu thay đổi bản nháp ${saved.adjustment_code}.`)
    return saved.version
  }

  async function saveDraft() {
    if (!checkDraft()) return
    setBusy('save')
    setError(null)
    try {
      await save()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(null)
    }
  }

  const reload = () => {
    setError(null)
    void queryClient.invalidateQueries({
      queryKey: adjustmentKeys.detail(doc!.id),
    })
  }

  function openSubmit() {
    if (!checkDraft()) return
    const inc = draft.rows.filter((r) => (r.delta ?? 0) > 0).length
    setModal({
      title: 'Xác nhận gửi duyệt đề xuất',
      okText: 'Xác nhận gửi duyệt',
      okKind: 'primary',
      body: (
        <>
          <p>
            Đề xuất sẽ chuyển sang trạng thái{' '}
            <b>Chờ duyệt (PENDING_APPROVAL)</b> và khóa chỉnh sửa dữ liệu. Tồn
            kho chưa thay đổi cho đến khi được phê duyệt.
          </p>
          <SummaryBox
            rows={[
              ['Mã đề xuất', doc!.adjustment_code],
              ['Kho điều chỉnh', warehouseLabel],
              [
                'Tổng số SKU',
                `${draft.rows.length} (${inc} tăng, ${draft.rows.length - inc} giảm)`,
              ],
            ]}
          />
          {dirty && (
            <p className="text-xs text-[#475569]">
              Thay đổi chưa lưu sẽ được lưu trước khi gửi duyệt.
            </p>
          )}
        </>
      ),
      onConfirm: async () => {
        const version = dirty ? await save(true) : doc!.version
        const result = await submitMutation.mutateAsync(version)
        message.success(
          `Đã gửi duyệt đề xuất ${result.adjustment_code}. Dữ liệu đã được khóa chỉnh sửa.`,
        )
      },
    })
  }

  function openApprove() {
    setModal({
      title: 'Phê duyệt đề xuất điều chỉnh',
      okText: 'Xác nhận phê duyệt',
      okKind: 'success',
      body: (
        <>
          <Alert
            type="warning"
            showIcon
            icon={<WarningOutlined />}
            message={
              <span>
                Khi xác nhận phê duyệt, hệ thống sẽ{' '}
                <b>cập nhật trực tiếp số lượng tồn kho</b> tại{' '}
                {doc!.warehouse_code} và ghi nhận biến động{' '}
                <b className="mono">ADJUSTMENT</b>. Thao tác này không thể hoàn
                tác.
              </span>
            }
          />
          <div className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] text-xs">
            {doc!.items.map((i) => (
              <div
                key={i.id}
                className="flex items-center justify-between gap-3 px-3 py-2"
              >
                <span className="mono font-semibold">{i.sku}</span>
                <span className="text-[#475569]">
                  Tồn trước:{' '}
                  <b className="text-[#0F172A]">{qty(i.snapshot_qty)}</b> · ĐC:{' '}
                  <QuantityChange value={i.delta} /> · Tồn sau:{' '}
                  <b className="text-[#0F172A]">
                    {qty(i.snapshot_qty + i.delta)}
                  </b>
                </span>
              </div>
            ))}
          </div>
        </>
      ),
      note: { label: 'Ghi chú phê duyệt (không bắt buộc)' },
      onConfirm: async (note) => {
        const result = await reviewMutation.mutateAsync({
          version: doc!.version,
          decision: 'APPROVED',
          review_note: note || undefined,
        })
        message.success(
          `Đã phê duyệt đề xuất ${result.adjustment_code}, cập nhật tồn kho và ghi nhận biến động ADJUSTMENT.`,
        )
      },
    })
  }

  function openReject() {
    setModal({
      title: 'Từ chối đề xuất điều chỉnh',
      okText: 'Xác nhận từ chối',
      okKind: 'danger',
      body: (
        <p>
          Đề xuất sẽ chuyển sang trạng thái <b>Từ chối (REJECTED)</b> và không
          làm thay đổi tồn kho.
        </p>
      ),
      note: {
        label: 'Lý do từ chối',
        required: true,
        requiredMessage: 'Vui lòng nhập lý do từ chối.',
      },
      onConfirm: async (note) => {
        const result = await reviewMutation.mutateAsync({
          version: doc!.version,
          decision: 'REJECTED',
          review_note: note,
        })
        message.warning(
          `Đã từ chối đề xuất ${result.adjustment_code}. Tồn kho không thay đổi.`,
        )
      },
    })
  }

  function openCancel() {
    setModal({
      title: 'Hủy đề xuất điều chỉnh',
      okText: 'Xác nhận hủy đề xuất',
      okKind: 'danger',
      body: (
        <p>
          Đề xuất sẽ chuyển sang trạng thái <b>Đã hủy (CANCELLED)</b> và không
          thể chỉnh sửa hoặc gửi duyệt lại.
        </p>
      ),
      note: {
        label: 'Lý do hủy đề xuất',
        required: true,
        requiredMessage: 'Vui lòng nhập lý do hủy đề xuất.',
      },
      onConfirm: async (note) => {
        const result = await cancelMutation.mutateAsync({
          version: doc!.version,
          reason: note,
        })
        message.warning(
          `Đã hủy đề xuất ${result.adjustment_code}. Tồn kho không thay đổi.`,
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
          base_qty: r.quantity_on_hand,
          delta: null,
          note: '',
        })),
      ],
    }))
    setPickerOpen(false)
    message.success(`Đã thêm ${rows.length} SKU vào đề xuất điều chỉnh.`)
  }

  // ---------- Nút thao tác trên đầu trang ----------
  let actions: ReactNode = null
  if (creating)
    actions = (
      <>
        <Link to="/admin/stock-adjustments">
          <Button>Hủy bỏ</Button>
        </Link>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          loading={busy === 'create'}
          onClick={create}
        >
          Tạo đề xuất
        </Button>
      </>
    )
  else if (canEdit(doc.status))
    actions = (
      <>
        <Button danger icon={<CloseCircleOutlined />} onClick={openCancel}>
          Hủy đề xuất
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
  else if (canReview(doc.status) && canApprove)
    actions = own ? (
      <Tooltip title="Người lập hoặc người gửi duyệt không được tự duyệt đề xuất.">
        <Button disabled icon={<CheckOutlined />}>
          Phê duyệt
        </Button>
      </Tooltip>
    ) : (
      <>
        <Button danger icon={<CloseOutlined />} onClick={openReject}>
          Từ chối
        </Button>
        <Button
          type="primary"
          icon={<CheckOutlined />}
          style={{ background: '#10B981' }}
          onClick={openApprove}
        >
          Phê duyệt
        </Button>
      </>
    )
  else if (canCancel(doc.status) && canOperate)
    actions = (
      <Button danger icon={<CloseCircleOutlined />} onClick={openCancel}>
        Hủy đề xuất
      </Button>
    )

  const detailTab = (
    <div className="space-y-6">
      <GeneralCard
        doc={doc}
        draft={draft}
        editable={editable}
        creating={creating}
        linked={linked}
        stocktakeCode={stocktakeCode}
        stocktakeId={source?.id ?? doc?.stocktake_id ?? null}
        warehouseOptions={warehouseOptions}
        warehousesLoading={warehouses.isPending}
        warehouseLocked={warehouseLocked}
        onChange={(p) => {
          // Đổi kho: số tồn của dòng đã chọn không còn đúng nên xóa danh sách SKU.
          if (p.warehouse_id !== undefined && draft.rows.length) {
            message.info('Đã đổi kho điều chỉnh. Danh sách SKU được làm mới.')
            p = { ...p, rows: [] }
          }
          patch(p)
        }}
      />
      <SummaryCards rows={draft.rows} />
      <ItemsCard
        rows={draft.rows}
        editable={editable}
        linked={linked}
        canAdd={Boolean(draft.warehouse_id)}
        onAdd={() => setPickerOpen(true)}
        onChangeRow={patchRow}
        onRemove={(id) =>
          patch({ rows: draft.rows.filter((r) => r.variant_id !== id) })
        }
      />
    </div>
  )

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Link
          to="/admin/stock-adjustments"
          className="inline-flex items-center gap-1.5 font-medium text-[#006A63] hover:underline"
        >
          <ArrowLeftOutlined /> Quay lại danh sách đề xuất điều chỉnh
        </Link>
        <span className="text-xs text-[#475569]">
          Chỉ khi đề xuất được duyệt (APPROVED) mới cập nhật tồn kho và ghi nhận
          biến động
        </span>
      </div>

      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            {creating
              ? source
                ? `Tạo đề xuất điều chỉnh từ ${source.stocktake_code}`
                : 'Tạo đề xuất điều chỉnh tồn kho'
              : `Đề xuất điều chỉnh ${doc.adjustment_code}`}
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
        <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>
      </div>

      {error != null && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setError(null)}
          message={isApiError(error) ? error.message : 'Không thể lưu đề xuất.'}
          action={
            isStaleError(error) && !creating ? (
              <Button size="small" onClick={reload}>
                Tải lại dữ liệu
              </Button>
            ) : undefined
          }
        />
      )}
      {doc && canReview(doc.status) && own && (
        <Alert
          type="info"
          showIcon
          message="Bạn là người lập hoặc người gửi duyệt đề xuất này nên không thể tự duyệt. Cần một người khác xét duyệt."
        />
      )}
      {doc && <ResultBox doc={doc} />}
      {creating && source && (
        <Alert
          type="info"
          showIcon
          message={`Đề xuất được lập từ phiếu kiểm kê ${source.stocktake_code} (${source.warehouse_code}). Số điều chỉnh của từng SKU bằng chênh lệch kiểm kê và không sửa được; có thể bỏ bớt dòng.`}
        />
      )}

      {creating ? (
        detailTab
      ) : (
        <Tabs
          activeKey={tab}
          onChange={(k) => onTabChange?.(k as EditorTab)}
          items={[
            {
              key: 'detail',
              label: (
                <span>
                  <UnorderedListOutlined /> Chi tiết điều chỉnh
                </span>
              ),
              children: detailTab,
            },
            {
              key: 'history',
              label: (
                <span>
                  <HistoryOutlined /> Lịch sử xử lý
                </span>
              ),
              children: <Timeline doc={doc} />,
            },
            {
              key: 'movements',
              label: (
                <span>
                  <SwapOutlined /> Biến động tồn kho
                  {doc.movements.length > 0 && ` (${doc.movements.length})`}
                </span>
              ),
              children: <MovementsCard doc={doc} />,
            },
          ]}
        />
      )}

      <SkuPickerDrawer
        open={pickerOpen}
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

// ---------- Các phần của màn hình ----------

function Card({
  title,
  subtitle,
  extra,
  children,
  bodyClass = 'p-5',
}: {
  title: string
  subtitle?: string
  extra?: ReactNode
  children: ReactNode
  bodyClass?: string
}) {
  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">{title}</h2>
          {subtitle && (
            <p className="mt-0.5 text-xs text-[#475569]">{subtitle}</p>
          )}
        </div>
        {extra}
      </div>
      <div className={bodyClass}>{children}</div>
    </section>
  )
}

function FieldLabel({
  children,
  required,
}: {
  children: ReactNode
  required?: boolean
}) {
  return (
    <span className="mb-1 block text-xs font-medium text-[#475569]">
      {children}
      {required && <span className="text-red-500"> *</span>}
    </span>
  )
}

function ReadonlyBox({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-8 items-center rounded-md border border-[#E2E8F0] bg-slate-50 px-3 py-1 text-sm text-[#0F172A]">
      {children}
    </div>
  )
}

function SummaryBox({ rows }: { rows: [string, string][] }) {
  return (
    <div className="space-y-1.5 rounded-lg border border-[#E2E8F0] bg-slate-50 p-3 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3">
          <span className="text-[#475569]">{k}:</span>
          <strong className="text-right text-[#0F172A]">{v}</strong>
        </div>
      ))}
    </div>
  )
}

function GeneralCard({
  doc,
  draft,
  editable,
  creating,
  linked,
  stocktakeCode,
  stocktakeId,
  warehouseOptions,
  warehousesLoading,
  warehouseLocked,
  onChange,
}: {
  doc: AdjustmentDetail | null
  draft: Draft
  editable: boolean
  creating: boolean
  linked: boolean
  stocktakeCode: string | null
  stocktakeId: string | null
  warehouseOptions: { value: string; label: string }[]
  warehousesLoading: boolean
  warehouseLocked: boolean
  onChange: (p: Partial<Draft>) => void
}) {
  const reviewInfo = !doc
    ? 'Chưa xử lý'
    : doc.reviewed_at
      ? `${doc.status === 'APPROVED' ? 'Phê duyệt' : 'Từ chối'} bởi ${doc.reviewed_by_name} · ${formatDateTime(doc.reviewed_at)}`
      : doc.submitted_at
        ? `Đã gửi duyệt bởi ${doc.submitted_by_name} · ${formatDateTime(doc.submitted_at)}`
        : doc.cancelled_at
          ? `Đã hủy bởi ${doc.cancelled_by_name} · ${formatDateTime(doc.cancelled_at)}`
          : 'Chưa gửi duyệt'
  return (
    <Card
      title="Thông tin chung đề xuất"
      extra={
        <span className="text-xs text-[#475569]">
          {stocktakeCode
            ? `Nguồn: Phiếu kiểm kê ${stocktakeCode}`
            : 'Nguồn: Đề xuất điều chỉnh độc lập'}
        </span>
      }
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <label>
          <FieldLabel>Mã đề xuất</FieldLabel>
          <ReadonlyBox>
            {doc ? (
              <span className="mono font-semibold">{doc.adjustment_code}</span>
            ) : (
              <span className="text-[#475569]">Tự động cấp khi tạo</span>
            )}
          </ReadonlyBox>
        </label>
        <label>
          <FieldLabel required>Kho điều chỉnh</FieldLabel>
          <Select
            className="w-full"
            aria-label="Kho điều chỉnh"
            placeholder="Chọn kho đang hoạt động"
            options={warehouseOptions}
            loading={warehousesLoading}
            value={draft.warehouse_id || undefined}
            disabled={!creating || linked || warehouseLocked}
            onChange={(v: string) => onChange({ warehouse_id: v })}
            showSearch
            optionFilterProp="label"
          />
        </label>
        <label>
          <FieldLabel>Phiếu kiểm kê liên quan</FieldLabel>
          {stocktakeCode && stocktakeId ? (
            <ReadonlyBox>
              <Link
                to="/admin/stocktakes/$stocktakeId"
                params={{ stocktakeId }}
                className="mono font-semibold text-[#006A63] hover:underline"
              >
                {stocktakeCode}
              </Link>
            </ReadonlyBox>
          ) : (
            <Tooltip title="Muốn lập đề xuất từ kiểm kê, mở phiếu kiểm kê đã duyệt và chọn Tạo đề xuất điều chỉnh.">
              <Select
                className="w-full"
                aria-label="Phiếu kiểm kê liên quan"
                disabled
                value=""
                options={[{ value: '', label: 'Không liên kết phiếu kiểm kê' }]}
              />
            </Tooltip>
          )}
        </label>
        <label>
          <FieldLabel required>Mã lý do điều chỉnh</FieldLabel>
          <Select
            className="w-full"
            aria-label="Mã lý do điều chỉnh"
            placeholder="Chọn mã lý do"
            disabled={!editable}
            value={draft.reason_code || undefined}
            onChange={(v: ReasonCode) => onChange({ reason_code: v })}
            options={REASON_CODES.map((code) => ({
              value: code,
              label: `${code} · ${REASON_LABELS[code]}`,
            }))}
          />
          <span className="mt-1 block text-[11px] text-[#475569]">
            Danh mục tạm theo thiết kế; sẽ chuẩn hóa khi chốt danh mục mã lý do.
          </span>
        </label>
        <label>
          <FieldLabel>Người lập &amp; Thời gian lập</FieldLabel>
          <ReadonlyBox>
            {doc
              ? `${doc.created_by_name} · ${formatDateTime(doc.created_at)}`
              : '—'}
          </ReadonlyBox>
        </label>
        <label>
          <FieldLabel>Thông tin xử lý / duyệt</FieldLabel>
          <ReadonlyBox>{reviewInfo}</ReadonlyBox>
        </label>
        <label className="md:col-span-3">
          <FieldLabel required>Nội dung lý do điều chỉnh</FieldLabel>
          <Input.TextArea
            rows={2}
            maxLength={1000}
            aria-label="Nội dung lý do điều chỉnh"
            placeholder="Mô tả lý do cần điều chỉnh tồn kho..."
            readOnly={!editable}
            className={editable ? '' : '!bg-slate-50'}
            value={draft.reason}
            onChange={(e) => onChange({ reason: e.target.value })}
          />
        </label>
      </div>
    </Card>
  )
}

function SummaryCards({ rows }: { rows: Row[] }) {
  const inc = rows.filter((r) => (r.delta ?? 0) > 0).length
  const dec = rows.filter((r) => (r.delta ?? 0) < 0).length
  const cards = [
    {
      label: 'Tổng số SKU điều chỉnh',
      value: rows.length,
      icon: <InboxOutlined />,
      cls: 'text-[#0F172A]',
      iconCls: 'bg-slate-100 text-[#475569]',
    },
    {
      label: 'Số SKU điều chỉnh tăng',
      value: inc,
      icon: <RiseOutlined />,
      cls: 'text-[#006A63]',
      iconCls: 'bg-emerald-50 text-[#10B981]',
    },
    {
      label: 'Số SKU điều chỉnh giảm',
      value: dec,
      icon: <FallOutlined />,
      cls: 'text-red-600',
      iconCls: 'bg-red-50 text-red-500',
    },
  ]
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {cards.map((c) => (
        <section
          key={c.label}
          className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm"
        >
          <div>
            <div className="text-xs font-medium text-[#475569]">{c.label}</div>
            <div className={`mt-1 text-2xl font-bold tabular-nums ${c.cls}`}>
              {c.value}
            </div>
          </div>
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-lg text-lg ${c.iconCls}`}
          >
            {c.icon}
          </div>
        </section>
      ))}
    </div>
  )
}

function ItemsCard({
  rows,
  editable,
  linked,
  canAdd,
  onAdd,
  onChangeRow,
  onRemove,
}: {
  rows: Row[]
  editable: boolean
  linked: boolean
  canAdd: boolean
  onAdd: () => void
  onChangeRow: (variantId: string, p: Partial<Row>) => void
  onRemove: (variantId: string) => void
}) {
  const columns: TableProps<Row>['columns'] = [
    {
      title: 'Mã SKU & tên ấn phẩm',
      key: 'sku',
      render: (_, r) => (
        <div className="flex items-center gap-3">
          <CoverPlaceholder />
          <div className="min-w-0">
            <div className="mono text-xs font-bold text-[#1E293B]">{r.sku}</div>
            <div
              className="max-w-[280px] truncate text-sm font-medium text-[#0F172A]"
              title={r.title}
            >
              {r.title}
            </div>
            <div className="text-[11px] text-[#475569]">
              Sách in · {formatLabel(r.format)}
            </div>
          </div>
        </div>
      ),
    },
    {
      title: 'Tồn lúc lập',
      dataIndex: 'base_qty',
      align: 'right',
      width: 110,
      render: (n: number) => (
        <span className="font-semibold tabular-nums">{qty(n)}</span>
      ),
    },
    {
      title: 'SL điều chỉnh',
      dataIndex: 'delta',
      align: 'right',
      width: 140,
      render: (delta: number | null, r) =>
        editable && !linked ? (
          <InputNumber
            className="!w-24"
            aria-label={`Số lượng điều chỉnh ${r.sku}`}
            precision={0}
            min={-1_000_000}
            max={1_000_000}
            placeholder="±"
            value={delta}
            status={delta === 0 ? 'error' : undefined}
            onChange={(v) => onChangeRow(r.variant_id, { delta: v })}
          />
        ) : (
          delta !== null && <QuantityChange value={delta} />
        ),
    },
    {
      title: 'Tồn sau ĐC',
      key: 'after',
      align: 'right',
      width: 110,
      render: (_, r) => {
        if (!r.delta) return <span className="text-[#475569]">—</span>
        const after = r.base_qty + r.delta
        return after < 0 ? (
          <span className="font-bold text-red-600">{qty(after)} (Âm)</span>
        ) : (
          <span className="font-bold tabular-nums">{qty(after)}</span>
        )
      },
    },
    {
      title: 'Ghi chú',
      dataIndex: 'note',
      width: 300,
      render: (note: string, r) =>
        editable ? (
          <Input
            size="small"
            aria-label={`Ghi chú ${r.sku}`}
            placeholder="Ghi chú..."
            maxLength={500}
            value={note}
            onChange={(e) =>
              onChangeRow(r.variant_id, { note: e.target.value })
            }
          />
        ) : (
          <span className="text-xs text-[#475569]">{note || '—'}</span>
        ),
    },
  ]
  if (editable)
    columns.push({
      title: 'Thao tác',
      key: 'remove',
      align: 'right',
      width: 80,
      render: (_, r) => (
        <Tooltip title="Xóa dòng">
          <Button
            type="text"
            danger
            icon={<DeleteOutlined />}
            aria-label={`Xóa dòng ${r.sku}`}
            onClick={() => onRemove(r.variant_id)}
          />
        </Tooltip>
      ),
    })

  return (
    <Card
      title="Danh sách SKU điều chỉnh"
      subtitle={
        !editable
          ? 'Danh sách SKU ở chế độ chỉ đọc.'
          : linked
            ? 'Số điều chỉnh bằng chênh lệch kiểm kê; chỉ được bỏ bớt dòng.'
            : 'Số lượng điều chỉnh là số nguyên khác 0; tồn dự kiến sau điều chỉnh không được âm.'
      }
      extra={
        editable &&
        !linked && (
          <Tooltip title={canAdd ? '' : 'Chọn kho điều chỉnh trước.'}>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              style={canAdd ? { background: '#006A63' } : undefined}
              disabled={!canAdd}
              onClick={onAdd}
            >
              Thêm SKU điều chỉnh
            </Button>
          </Tooltip>
        )
      }
      bodyClass=""
    >
      <Table<Row>
        rowKey="variant_id"
        size="small"
        columns={columns}
        dataSource={rows}
        pagination={false}
        scroll={{ x: 900 }}
        locale={{
          emptyText: (
            <div className="py-8 text-sm text-[#475569]">
              Chưa có SKU nào trong đề xuất.
              {editable && (
                <>
                  {' '}
                  Nhấn <b>Thêm SKU điều chỉnh</b> để chọn từ kho hiện tại.
                </>
              )}
            </div>
          ),
        }}
      />
    </Card>
  )
}

/** Kết quả xử lý: duyệt, từ chối hoặc hủy. */
function ResultBox({ doc }: { doc: AdjustmentDetail }) {
  if (doc.status === 'APPROVED')
    return (
      <Alert
        type="success"
        showIcon
        message={
          <span>
            <b>Kết quả phê duyệt:</b> Đề xuất đã được{' '}
            <b>{doc.reviewed_by_name}</b> phê duyệt lúc{' '}
            {formatDateTime(doc.reviewed_at!)}, tồn kho đã được cập nhật.
            {doc.review_note && ` Ghi chú: ${doc.review_note}`}
          </span>
        }
      />
    )
  if (doc.status === 'REJECTED')
    return (
      <Alert
        type="error"
        showIcon
        message={
          <span>
            <b>
              Lý do từ chối ({doc.reviewed_by_name} ·{' '}
              {formatDateTime(doc.reviewed_at!)}):
            </b>{' '}
            {doc.review_note}
          </span>
        }
      />
    )
  if (doc.status === 'CANCELLED')
    return (
      <Alert
        type="warning"
        showIcon
        icon={<StopOutlined />}
        message={
          <span>
            <b>
              Lý do hủy đề xuất ({doc.cancelled_by_name} ·{' '}
              {formatDateTime(doc.cancelled_at!)}):
            </b>{' '}
            {doc.cancellation_reason}
          </span>
        }
      />
    )
  return null
}

function Timeline({ doc }: { doc: AdjustmentDetail }) {
  const events = [
    {
      at: doc.created_at,
      action: 'Tạo đề xuất',
      actor: doc.created_by_name,
      note: doc.reason,
      icon: <PlusOutlined />,
      cls: 'bg-slate-200 text-[#475569]',
    },
    doc.submitted_at && {
      at: doc.submitted_at,
      action: 'Gửi duyệt',
      actor: doc.submitted_by_name,
      note: 'Gửi duyệt đề xuất điều chỉnh tồn kho',
      icon: <SendOutlined />,
      cls: 'bg-[#006A63] text-white',
    },
    doc.reviewed_at && {
      at: doc.reviewed_at,
      action: doc.status === 'APPROVED' ? 'Phê duyệt' : 'Từ chối',
      actor: doc.reviewed_by_name,
      note:
        doc.review_note ??
        (doc.status === 'APPROVED'
          ? 'Phê duyệt và cập nhật tồn kho theo đề xuất.'
          : null),
      icon: doc.status === 'APPROVED' ? <CheckOutlined /> : <CloseOutlined />,
      cls:
        doc.status === 'APPROVED'
          ? 'bg-[#10B981] text-white'
          : 'bg-red-600 text-white',
    },
    doc.cancelled_at && {
      at: doc.cancelled_at,
      action: 'Hủy đề xuất',
      actor: doc.cancelled_by_name,
      note: doc.cancellation_reason,
      icon: <StopOutlined />,
      cls: 'bg-slate-500 text-white',
    },
  ].filter(Boolean) as {
    at: string
    action: string
    actor: string
    note: string | null
    icon: ReactNode
    cls: string
  }[]
  // Từ chối rồi hủy: mốc hủy sau mốc từ chối, nên sắp theo thời gian.
  events.sort((a, b) => a.at.localeCompare(b.at))

  return (
    <Card
      title="Lịch sử xử lý đề xuất"
      subtitle="Hiển thị các mốc thao tác thực tế đã phát sinh trên đề xuất điều chỉnh."
    >
      <ol className="relative space-y-6 border-l border-[#E2E8F0] pl-6">
        {events.map((ev) => (
          <li key={ev.action + ev.at} className="relative">
            <span
              className={`absolute -left-[37px] flex h-6 w-6 items-center justify-center rounded-full text-xs ${ev.cls}`}
            >
              {ev.icon}
            </span>
            <div className="flex flex-wrap items-baseline gap-x-3">
              <span className="text-sm font-semibold text-[#0F172A]">
                {ev.action}
              </span>
              <span className="text-xs tabular-nums text-[#475569]">
                {formatDateTime(ev.at)}
              </span>
            </div>
            <div className="mt-0.5 text-xs text-[#475569]">
              Người thực hiện:{' '}
              <span className="text-[#0F172A]">{ev.actor}</span>
            </div>
            {ev.note && (
              <p className="mt-1 text-sm text-[#0F172A]">{ev.note}</p>
            )}
          </li>
        ))}
      </ol>
    </Card>
  )
}

function MovementsCard({ doc }: { doc: AdjustmentDetail }) {
  const columns: TableProps<Movement>['columns'] = [
    {
      title: 'Mã SKU',
      dataIndex: 'sku',
      render: (sku: string, m) => (
        <div>
          <div className="mono text-xs font-bold text-[#1E293B]">{sku}</div>
          <div className="max-w-[260px] truncate text-xs text-[#475569]">
            {m.title}
          </div>
        </div>
      ),
    },
    {
      title: 'Tồn trước ĐC',
      dataIndex: 'quantity_before',
      align: 'right',
      render: (n: number) => <span className="tabular-nums">{qty(n)}</span>,
    },
    {
      title: 'Số lượng thay đổi',
      dataIndex: 'quantity_change',
      align: 'right',
      render: (n: number) => <QuantityChange value={n} />,
    },
    {
      title: 'Tồn sau ĐC',
      dataIndex: 'quantity_after',
      align: 'right',
      render: (n: number) => (
        <span className="font-semibold tabular-nums">{qty(n)}</span>
      ),
    },
    {
      title: 'Loại biến động',
      dataIndex: 'movement_type',
      render: (t: Movement['movement_type']) => <MovementTypeTag type={t} />,
    },
    { title: 'Người thực hiện', dataIndex: 'created_by_name' },
    {
      title: 'Thời gian thực hiện',
      dataIndex: 'created_at',
      render: (iso: string) => (
        <span className="whitespace-nowrap text-xs tabular-nums text-[#475569]">
          {formatDateTime(iso)}
        </span>
      ),
    },
  ]
  return (
    <Card
      title="Biến động tồn kho phát sinh"
      subtitle="Ghi nhận các bút toán ADJUSTMENT sau khi đề xuất được phê duyệt."
      extra={
        <Link
          to="/admin/stock-movements"
          search={{
            warehouse_id: Number(doc.warehouse_id),
            movement_type: 'ADJUSTMENT',
          }}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#006A63] hover:underline"
        >
          Xem lịch sử biến động kho <ExportOutlined />
        </Link>
      }
      bodyClass=""
    >
      {doc.movements.length === 0 ? (
        <div className="px-6 py-10 text-center">
          <div className="text-sm font-semibold text-[#0F172A]">
            Chưa phát sinh biến động tồn kho
          </div>
          <p className="mx-auto mt-1 max-w-md text-xs text-[#475569]">
            Biến động tồn kho loại ADJUSTMENT chỉ được tạo ra sau khi đề xuất
            được phê duyệt (APPROVED).
          </p>
        </div>
      ) : (
        <Table<Movement>
          rowKey="id"
          size="small"
          columns={columns}
          dataSource={doc.movements}
          pagination={false}
          scroll={{ x: 900 }}
        />
      )}
    </Card>
  )
}
