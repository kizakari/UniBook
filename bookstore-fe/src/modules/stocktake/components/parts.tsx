// Các phần giao diện dùng chung cho màn ghi nhận (WH-06) và đối chiếu (WH-07) kiểm kê.
import type { ReactNode } from 'react'
import { Alert } from 'antd'
import {
  CheckOutlined,
  CloseOutlined,
  PlusOutlined,
  SendOutlined,
  StopOutlined,
} from '@ant-design/icons'
import { formatDateTime } from '../../../lib/format'
import type { StocktakeDetail } from '../types'

export const qty = (n: number) => n.toLocaleString('vi-VN')

export function Card({
  title,
  subtitle,
  extra,
  children,
  bodyClass = 'p-5',
}: {
  title?: string
  subtitle?: string
  extra?: ReactNode
  children: ReactNode
  bodyClass?: string
}) {
  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-white shadow-sm">
      {(title || extra) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
          <div>
            {title && (
              <h2 className="text-base font-semibold text-[#0F172A]">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#475569]">{subtitle}</p>
            )}
          </div>
          {extra}
        </div>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  )
}

export function FieldLabel({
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

export function Stat({
  label,
  value,
  tone = 'default',
  icon,
}: {
  label: string
  value: number
  tone?: 'default' | 'success' | 'danger' | 'warning' | 'primary'
  icon?: ReactNode
}) {
  const color = {
    default: 'text-[#0F172A]',
    success: 'text-[#006A63]',
    danger: 'text-red-600',
    warning: 'text-amber-700',
    primary: 'text-[#006A63]',
  }[tone]
  const iconCls = {
    default: 'bg-slate-100 text-[#475569]',
    success: 'bg-emerald-50 text-[#10B981]',
    danger: 'bg-red-50 text-red-500',
    warning: 'bg-amber-50 text-amber-600',
    primary: 'bg-emerald-50 text-[#006A63]',
  }[tone]
  return (
    <section className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
      <div>
        <div className="text-xs font-medium text-[#475569]">{label}</div>
        <div className={`mt-1 text-2xl font-bold tabular-nums ${color}`}>
          {value}
        </div>
      </div>
      {icon && (
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-lg text-lg ${iconCls}`}
        >
          {icon}
        </div>
      )}
    </section>
  )
}

/** Chênh lệch = thực đếm − snapshot; null (chưa đếm) hiện "—". */
export function Discrepancy({ value }: { value: number | null }) {
  if (value === null) return <span className="text-[#475569]">—</span>
  if (value === 0) return <span className="font-semibold tabular-nums">0</span>
  return (
    <span
      className={`font-bold tabular-nums ${value < 0 ? 'text-red-600' : 'text-[#006A63]'}`}
    >
      {value > 0 ? '+' : ''}
      {qty(value)}
    </span>
  )
}

export function ResultBox({ doc }: { doc: StocktakeDetail }) {
  if (doc.status === 'APPROVED')
    return (
      <Alert
        type="success"
        showIcon
        message={
          <span>
            <b>Kết quả phê duyệt:</b> Phiếu kiểm kê đã được{' '}
            <b>{doc.reviewed_by_name}</b> phê duyệt lúc{' '}
            {formatDateTime(doc.reviewed_at!)}. Tồn kho chưa thay đổi; chênh
            lệch được xử lý qua đề xuất điều chỉnh tồn kho.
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
              Lý do hủy phiếu ({doc.cancelled_by_name} ·{' '}
              {formatDateTime(doc.cancelled_at!)}):
            </b>{' '}
            {doc.cancellation_reason}
          </span>
        }
      />
    )
  return null
}

/** Các mốc xử lý suy ra từ trường của phiếu (không có log từng lần lưu nháp). */
export function StocktakeTimeline({ doc }: { doc: StocktakeDetail }) {
  const events = [
    {
      at: doc.created_at,
      action: 'Tạo phiếu kiểm kê',
      actor: doc.created_by_name,
      note: doc.note,
      icon: <PlusOutlined />,
      cls: 'bg-slate-200 text-[#475569]',
    },
    doc.submitted_at && {
      at: doc.submitted_at,
      action: 'Gửi duyệt',
      actor: doc.submitted_by_name,
      note: `Đã kiểm đếm ${doc.counted_count}/${doc.item_count} SKU, ${doc.discrepancy_count} SKU có chênh lệch.`,
      icon: <SendOutlined />,
      cls: 'bg-[#006A63] text-white',
    },
    doc.reviewed_at && {
      at: doc.reviewed_at,
      action: doc.status === 'APPROVED' ? 'Phê duyệt' : 'Từ chối',
      actor: doc.reviewed_by_name,
      note: doc.review_note,
      icon: doc.status === 'APPROVED' ? <CheckOutlined /> : <CloseOutlined />,
      cls:
        doc.status === 'APPROVED'
          ? 'bg-[#10B981] text-white'
          : 'bg-red-600 text-white',
    },
    doc.cancelled_at && {
      at: doc.cancelled_at,
      action: 'Hủy phiếu',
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
  events.sort((a, b) => a.at.localeCompare(b.at))

  return (
    <ol className="relative ml-3 space-y-6 border-l border-[#E2E8F0] py-2 pl-6">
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
            Người thực hiện: <span className="text-[#0F172A]">{ev.actor}</span>
          </div>
          {ev.note && <p className="mt-1 text-sm text-[#0F172A]">{ev.note}</p>}
        </li>
      ))}
    </ol>
  )
}
