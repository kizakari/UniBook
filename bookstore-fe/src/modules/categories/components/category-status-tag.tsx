import { CATEGORY_STATUS_LABELS, type CategoryStatus } from '../types'

// ========================================
// 1. Category status styles
// ========================================

const STATUS_STYLES: Record<
  CategoryStatus,
  {
    pill: string
    dot: string
  }
> = {
  ACTIVE: {
    pill: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    dot: 'bg-[#10B981]',
  },

  INACTIVE: {
    pill: 'border-slate-300 bg-slate-200/70 text-slate-700',
    dot: 'bg-slate-500',
  },
}

// ========================================
// 2. Component props
// ========================================

interface CategoryStatusTagProps {
  status: CategoryStatus
}

// ========================================
// 3. Category status tag
// ========================================

export function CategoryStatusTag({ status }: CategoryStatusTagProps) {
  const style = STATUS_STYLES[status]

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${style.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />

      {CATEGORY_STATUS_LABELS[status]}
    </span>
  )
}
