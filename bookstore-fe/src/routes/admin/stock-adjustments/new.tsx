import { createFileRoute } from '@tanstack/react-router'
import { AdjustmentEditor } from '../../../modules/stock-adjustment/components/adjustment-editor'

export const Route = createFileRoute('/admin/stock-adjustments/new')({
  staticData: {
    crumbs: ['Quản lý kho', 'Điều chỉnh tồn kho', 'Tạo đề xuất'],
  },
  head: () => ({ meta: [{ title: 'Tạo đề xuất điều chỉnh | UniBook' }] }),
  component: () => <AdjustmentEditor doc={null} />,
})
