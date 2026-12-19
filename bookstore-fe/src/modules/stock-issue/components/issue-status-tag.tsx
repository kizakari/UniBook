import {
  ISSUE_STATUS_LABELS,
  ISSUE_TYPE_LABELS,
  type IssueStatus,
  type IssueType,
} from '../types'

const STATUS_STYLES: Record<IssueStatus, { pill: string; dot: string }> = {
  DRAFT: {
    pill: 'bg-slate-100 text-[#475569] border-[#E2E8F0]',
    dot: 'bg-slate-400',
  },
  PENDING_APPROVAL: {
    pill: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
  },
  APPROVED: {
    pill: 'bg-blue-50 text-blue-700 border-blue-200',
    dot: 'bg-blue-500',
  },
  REJECTED: {
    pill: 'bg-red-50 text-red-700 border-red-200',
    dot: 'bg-[#EF4444]',
  },
  PARTIAL: {
    pill: 'bg-orange-50 text-orange-700 border-orange-200',
    dot: 'bg-orange-500',
  },
  COMPLETED: {
    pill: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-[#10B981]',
  },
  CLOSED: {
    pill: 'bg-slate-200 text-slate-800 border-slate-300',
    dot: 'bg-slate-600',
  },
  CANCELLED: {
    pill: 'bg-slate-100 text-slate-500 border-slate-200',
    dot: 'bg-slate-400',
  },
}

export function IssueStatusTag({ status }: { status: IssueStatus }) {
  const s = STATUS_STYLES[status]
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${s.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {ISSUE_STATUS_LABELS[status]}
    </span>
  )
}

export function IssueTypeTag({ type }: { type: IssueType }) {
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-md border border-[#E2E8F0] bg-slate-50 px-2 py-0.5 text-xs font-medium text-[#334155]">
      {ISSUE_TYPE_LABELS[type]}
    </span>
  )
}
