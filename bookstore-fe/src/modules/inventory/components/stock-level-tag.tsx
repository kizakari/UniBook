import { BookOutlined } from '@ant-design/icons'

/** Mức tồn theo thiết kế Stitch: "Dưới ngưỡng" khi khả dụng < ngưỡng tồn. */
export function StockLevelTag({ low }: { low: boolean }) {
  return low ? (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
      Dưới ngưỡng
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
      <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
      Không dưới ngưỡng
    </span>
  )
}

/** Màu số khả dụng: hết hàng đỏ, dưới ngưỡng cam. */
export const availableClass = (available: number, low: boolean) =>
  available === 0 ? 'text-red-600' : low ? 'text-amber-700' : 'text-[#0F172A]'

/** Ô ảnh bìa: dữ liệu chưa có ảnh nên hiện biểu tượng sách. */
export function CoverPlaceholder({ size = 'sm' }: { size?: 'sm' | 'lg' }) {
  return (
    <div
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded border border-[#E2E8F0] bg-slate-100 text-slate-400 ${size === 'lg' ? 'h-24 w-[72px] text-2xl' : 'h-11 w-8 text-base'}`}
    >
      <BookOutlined />
    </div>
  )
}
