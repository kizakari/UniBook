import { SUPPLIER_STATUS_LABELS, type SupplierStatus } from '../types'

export function SupplierStatusTag({ status }: { status: SupplierStatus }) {
  const active = status === 'ACTIVE'
  return (
    <span
      className={
        active
          ? 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700'
          : 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-300 bg-slate-200/70 px-2.5 py-0.5 text-xs font-semibold text-slate-700'
      }
    >
      <span
        className={
          active
            ? 'h-1.5 w-1.5 rounded-full bg-[#10B981]'
            : 'h-1.5 w-1.5 rounded-full bg-slate-500'
        }
      />
      {SUPPLIER_STATUS_LABELS[status]}
    </span>
  )
}
