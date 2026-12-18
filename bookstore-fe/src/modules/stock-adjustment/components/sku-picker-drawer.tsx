import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button, Checkbox, Drawer, Empty, Input, Spin } from 'antd'
import { SearchOutlined } from '@ant-design/icons'
import { inventoryListQuery } from '../../inventory/queries'
import { formatLabel, type InventoryView } from '../../inventory/types'

/**
 * Chọn SKU để thêm vào đề xuất điều chỉnh hoặc phiếu kiểm kê, từ tồn kho của kho đang chọn (API-031).
 * SKU đã có trong phiếu hiện mờ, không chọn lại được.
 */
export function SkuPickerDrawer({
  open,
  warehouseId,
  warehouseLabel,
  existing,
  onClose,
  onAdd,
  title = 'Chọn SKU điều chỉnh',
  addText = 'Thêm vào đề xuất',
}: {
  open: boolean
  warehouseId: string
  warehouseLabel: string
  existing: Set<string>
  onClose: () => void
  onAdd: (rows: InventoryView[]) => void
  title?: string
  addText?: string
}) {
  const [keyword, setKeyword] = useState('')
  const [debounced, setDebounced] = useState('')
  const [selected, setSelected] = useState<Map<string, InventoryView>>(
    new Map(),
  )
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(keyword.trim()), 300)
    return () => clearTimeout(timer)
  }, [keyword])
  useEffect(() => {
    if (!open) {
      setKeyword('')
      setSelected(new Map())
    }
  }, [open])

  const query = useQuery({
    ...inventoryListQuery({
      warehouse_id: warehouseId,
      keyword: debounced || undefined,
      page: 1,
      limit: 100,
    }),
    enabled: open && Boolean(warehouseId),
  })
  const rows = query.data?.data ?? []

  const toggle = (row: InventoryView, checked: boolean) =>
    setSelected((prev) => {
      const next = new Map(prev)
      if (checked) next.set(row.variant_id, row)
      else next.delete(row.variant_id)
      return next
    })

  return (
    <Drawer
      title={title}
      open={open}
      onClose={onClose}
      width={480}
      destroyOnHidden
      footer={
        <div className="flex items-center justify-between">
          <span className="text-sm text-[#475569]">
            Đã chọn {selected.size} SKU
          </span>
          <div className="flex gap-2">
            <Button onClick={onClose}>Hủy</Button>
            <Button
              type="primary"
              disabled={selected.size === 0}
              onClick={() => onAdd([...selected.values()])}
            >
              {addText}
            </Button>
          </div>
        </div>
      }
    >
      <p className="mb-3 text-xs text-[#475569]">
        Kho hiện tại: <b className="text-[#0F172A]">{warehouseLabel}</b>
      </p>
      <Input
        allowClear
        autoFocus
        prefix={<SearchOutlined className="text-slate-400" />}
        placeholder="Tìm theo SKU hoặc tên ấn phẩm..."
        aria-label="Tìm SKU"
        value={keyword}
        onChange={(e) => setKeyword(e.target.value)}
        maxLength={100}
      />
      <div className="mt-3 divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0]">
        {query.isPending ? (
          <div className="py-10 text-center">
            <Spin />
          </div>
        ) : rows.length === 0 ? (
          <Empty
            className="py-6"
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="Không tìm thấy SKU phù hợp tại kho đã chọn."
          />
        ) : (
          rows.map((row) => {
            const added = existing.has(row.variant_id)
            return (
              <label
                key={row.variant_id}
                className={`flex items-center gap-3 px-3 py-2.5 ${added ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-slate-50'}`}
              >
                <Checkbox
                  disabled={added}
                  checked={added || selected.has(row.variant_id)}
                  onChange={(e) => toggle(row, e.target.checked)}
                />
                <div className="min-w-0 flex-1">
                  <div className="mono text-xs font-bold text-[#1E293B]">
                    {row.sku}
                    {added && (
                      <span className="ml-1 font-sans font-normal text-[#475569]">
                        (Đã có trong phiếu)
                      </span>
                    )}
                  </div>
                  <div className="truncate text-xs text-[#0F172A]">
                    {row.title}
                  </div>
                  <div className="text-[11px] text-[#475569]">
                    {formatLabel(row.format)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-[#475569]">Tồn hiện tại</div>
                  <div className="text-sm font-semibold tabular-nums text-[#0F172A]">
                    {row.quantity_on_hand.toLocaleString('vi-VN')}
                  </div>
                </div>
              </label>
            )
          })
        )}
      </div>
    </Drawer>
  )
}
