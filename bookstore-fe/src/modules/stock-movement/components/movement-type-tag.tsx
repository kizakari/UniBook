import { MOVEMENT_TYPE_LABELS, type MovementType } from '../types'

const STYLES: Record<MovementType, string> = {
  RECEIPT: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  ISSUE: 'border-red-200 bg-red-50 text-red-600',
  ADJUSTMENT: 'border-[#E2E8F0] bg-slate-100 text-[#0F172A]',
}

export function MovementTypeTag({ type }: { type: MovementType }) {
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${STYLES[type] ?? STYLES.ADJUSTMENT}`}
    >
      {MOVEMENT_TYPE_LABELS[type] ?? type}
    </span>
  )
}

/** +5 xanh, -3 đỏ. */
export function QuantityChange({ value }: { value: number }) {
  return (
    <span
      className={`font-semibold tabular-nums ${value > 0 ? 'text-[#10B981]' : 'text-red-600'}`}
    >
      {value > 0 ? '+' : ''}
      {value.toLocaleString('vi-VN')}
    </span>
  )
}
