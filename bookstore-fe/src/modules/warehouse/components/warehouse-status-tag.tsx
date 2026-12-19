import { WAREHOUSE_STATUS_LABELS, type WarehouseStatus } from '../types'

const STYLES: Record<WarehouseStatus, { pill: string; dot: string }> = {
  ACTIVE: {
    pill: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-[#10B981]',
  },
  INACTIVE: {
    pill: 'bg-slate-200/70 text-slate-700 border-slate-300',
    dot: 'bg-slate-500',
  },
}

export function WarehouseStatusTag({ status }: { status: WarehouseStatus }) {
  const style = STYLES[status]
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${style.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {WAREHOUSE_STATUS_LABELS[status]}
    </span>
  )
}

export function WarehouseTypeTag({ label }: { label: string }) {
  return (
    <span className="inline-flex whitespace-nowrap rounded-md border border-[#E2E8F0] bg-slate-50 px-2 py-0.5 text-xs font-medium text-[#0F172A]">
      {label}
    </span>
  )
}
