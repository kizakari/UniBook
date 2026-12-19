import { ADJUSTMENT_STATUS_LABELS, type AdjustmentStatus } from '../types'

const STYLES: Record<AdjustmentStatus, { pill: string; dot: string }> = {
  DRAFT: {
    pill: 'border-[#E2E8F0] bg-slate-100 text-[#475569]',
    dot: 'bg-slate-400',
  },
  PENDING_APPROVAL: {
    pill: 'border-amber-200 bg-amber-50 text-amber-800',
    dot: 'bg-amber-500',
  },
  APPROVED: {
    pill: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    dot: 'bg-[#10B981]',
  },
  REJECTED: {
    pill: 'border-red-200 bg-red-50 text-red-700',
    dot: 'bg-[#EF4444]',
  },
  CANCELLED: {
    pill: 'border-slate-200 bg-slate-100 text-slate-600',
    dot: 'bg-slate-400',
  },
}

export function AdjustmentStatusTag({ status }: { status: AdjustmentStatus }) {
  const style = STYLES[status] ?? STYLES.DRAFT
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${style.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {ADJUSTMENT_STATUS_LABELS[status] ?? status}
    </span>
  )
}
