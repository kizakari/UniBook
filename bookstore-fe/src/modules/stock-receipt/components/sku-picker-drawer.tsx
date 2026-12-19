import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button, Drawer, Empty, Input, Spin } from 'antd'
import { CheckOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons'
import { physicalVariantsQuery } from '../queries'
import { FORMAT_LABELS, type PhysicalVariantOption } from '../types'

interface SkuPickerDrawerProps {
  open: boolean
  selectedVariantIds: string[]
  onSelect: (variant: PhysicalVariantOption) => void
  onClose: () => void
}

export function SkuPickerDrawer({
  open,
  selectedVariantIds,
  onSelect,
  onClose,
}: SkuPickerDrawerProps) {
  const [keyword, setKeyword] = useState('')
  const query = useQuery({
    ...physicalVariantsQuery(keyword.trim() || undefined),
    enabled: open,
  })

  const selectedSet = new Set(selectedVariantIds)

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={
        <div>
          <div className="text-base font-bold text-[#0F172A]">
            Chọn SKU vật lý
          </div>
          <div className="mt-0.5 text-xs font-normal text-[#475569]">
            Chỉ hiển thị các biến thể vật lý hợp lệ từ danh mục ấn phẩm.
          </div>
        </div>
      }
      width={500}
    >
      <div className="mb-4">
        <Input
          allowClear
          prefix={<SearchOutlined className="text-slate-400" />}
          placeholder="Tìm theo SKU hoặc tên ấn phẩm..."
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />
      </div>

      {query.isPending ? (
        <div className="py-12 text-center">
          <Spin />
        </div>
      ) : !query.data || query.data.length === 0 ? (
        <Empty description="Không tìm thấy SKU vật lý phù hợp" />
      ) : (
        <div className="space-y-2.5">
          {query.data.map((variant) => {
            const added = selectedSet.has(variant.variant_id)
            return (
              <div
                key={variant.variant_id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5 transition-colors hover:border-slate-300"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-[#0F172A]">
                    {variant.product_title}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#475569]">
                    <span className="mono font-medium text-[#334155]">
                      {variant.sku}
                    </span>
                    <span>•</span>
                    <span>
                      {FORMAT_LABELS[variant.format] ?? variant.format}
                    </span>
                    <span>•</span>
                    <span className="tabular-nums">
                      {variant.price.toLocaleString('vi-VN')}đ
                    </span>
                  </div>
                </div>
                <Button
                  size="small"
                  type={added ? 'default' : 'primary'}
                  icon={added ? <CheckOutlined /> : <PlusOutlined />}
                  disabled={added}
                  onClick={() => onSelect(variant)}
                >
                  {added ? 'Đã chọn' : 'Thêm'}
                </Button>
              </div>
            )
          })}
        </div>
      )}
    </Drawer>
  )
}
