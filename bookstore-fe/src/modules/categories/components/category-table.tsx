import { Button, Empty, Table, Tooltip } from 'antd'
import type { TableProps } from 'antd'
import type { Key } from 'react'

import {
  CheckCircleOutlined,
  DeleteOutlined,
  DownOutlined,
  EditOutlined,
  FolderAddOutlined,
  FolderOpenOutlined,
  FolderOutlined,
  RightOutlined,
  StopOutlined,
} from '@ant-design/icons'

import { formatDate, formatDateTime } from '../../../lib/format'
import type { CategoryFilters, CategoryTreeNode } from '../types'
import { hasCategoryFilters, matchesCategoryFilters } from '../utils'
import { CategoryStatusTag } from './category-status-tag'

// ========================================
// 1. Component props
// ========================================

interface CategoryTableProps {
  data: CategoryTreeNode[]
  filters?: CategoryFilters
  loading?: boolean
  parentIdsWithChildren?: ReadonlySet<string>
  expandedRowKeys: Key[]
  onExpandedRowsChange: (keys: Key[]) => void
  onCreateChild?: (category: CategoryTreeNode) => void
  onEdit?: (category: CategoryTreeNode) => void
  onReactivate?: (category: CategoryTreeNode) => void
  onDeactivate?: (category: CategoryTreeNode) => void
  onDelete?: (category: CategoryTreeNode) => void
}

// ========================================
// 2. Category table
// ========================================

export function CategoryTable({
  data,
  filters = {},
  loading = false,
  parentIdsWithChildren,
  expandedRowKeys,
  onExpandedRowsChange,
  onCreateChild,
  onEdit,
  onReactivate,
  onDeactivate,
  onDelete,
}: CategoryTableProps) {
  const isFiltering = hasCategoryFilters(filters)

  // ----------------------------------------
  // Table columns
  // ----------------------------------------

  const columns: TableProps<CategoryTreeNode>['columns'] = [
    // Category name
    {
      title: 'Tên danh mục',
      dataIndex: 'name',
      key: 'name',
      width: 300,
      render: (name: string, record) => {
        const isRoot = record.parent_id === null
        const isActive = record.status === 'ACTIVE'
        const isExpanded = expandedRowKeys.includes(record.id)
        const hasChildren = Boolean(record.children?.length)
        const isContextOnly =
          isFiltering && hasChildren && !matchesCategoryFilters(record, filters)

        return (
          <span className="inline-flex max-w-full items-center gap-2 align-middle">
            {isExpanded && hasChildren ? (
              <FolderOpenOutlined
                className={`shrink-0 text-lg ${isActive ? 'text-[#006A63]' : 'text-slate-400'}`}
              />
            ) : (
              <FolderOutlined
                className={`shrink-0 text-lg ${isActive ? 'text-[#006A63]' : 'text-slate-400'}`}
              />
            )}

            <span
              className={`min-w-0 break-words ${isRoot ? 'font-semibold' : 'font-medium'} ${isActive ? 'text-[#0F172A]' : 'text-[#64748B]'}`}
            >
              {name}
              {isContextOnly && (
                <span className="ml-2 inline-block whitespace-nowrap rounded bg-slate-100 px-1.5 py-0.5 align-middle text-[11px] font-medium text-[#475569]">
                  Danh mục cha
                </span>
              )}
            </span>
          </span>
        )
      },
    },

    // Slug
    {
      title: 'Slug',
      dataIndex: 'slug',
      key: 'slug',
      width: 190,
      render: (slug: string) => (
        <Tooltip title={slug}>
          <div className="truncate font-mono text-xs text-[#475569]">
            {slug}
          </div>
        </Tooltip>
      ),
    },

    // Description
    {
      title: 'Mô tả',
      dataIndex: 'description',
      key: 'description',
      width: 260,
      render: (description: string | null) => {
        if (!description?.trim()) {
          return <span className="text-slate-400">—</span>
        }
        return (
          <Tooltip title={description}>
            <div className="line-clamp-2 text-sm leading-5 text-[#475569]">
              {description}
            </div>
          </Tooltip>
        )
      },
    },

    // Status
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 160,
      align: 'center',
      render: (_, record) => <CategoryStatusTag status={record.status} />,
    },

    // Updated date
    {
      title: 'Cập nhật',
      dataIndex: 'updated_at',
      key: 'updated_at',
      width: 130,
      render: (value: string) => (
        <Tooltip title={formatDateTime(value)}>
          <span className="whitespace-nowrap text-sm text-[#475569]">
            {formatDate(value)}
          </span>
        </Tooltip>
      ),
    },

    // Actions
    {
      title: 'Thao tác',
      key: 'actions',
      width: 170,
      align: 'right',
      fixed: 'right',
      render: (_, record) => {
        const isActive = record.status === 'ACTIVE'
        const hasAnyChildren =
          Boolean(record.children?.length) ||
          Boolean(parentIdsWithChildren?.has(record.id))
        return (
          <div className="flex items-center justify-end gap-1">
            {isActive && (
              <Tooltip title="Thêm danh mục con">
                <Button
                  type="text"
                  size="small"
                  aria-label={`Thêm danh mục con cho ${record.name}`}
                  icon={<FolderAddOutlined />}
                  disabled={!onCreateChild}
                  onClick={() => onCreateChild?.(record)}
                  className="!h-8 !w-8 !rounded-lg"
                />
              </Tooltip>
            )}
            <Tooltip title="Chỉnh sửa">
              <Button
                type="text"
                size="small"
                aria-label={`Chỉnh sửa ${record.name}`}
                icon={<EditOutlined />}
                disabled={!onEdit}
                onClick={() => onEdit?.(record)}
                className="!h-8 !w-8 !rounded-lg"
              />
            </Tooltip>
            {!isActive && (
              <Tooltip title="Kích hoạt lại">
                <Button
                  type="text"
                  size="small"
                  aria-label={`Kích hoạt lại ${record.name}`}
                  icon={<CheckCircleOutlined style={{ color: '#15803D' }} />}
                  disabled={!onReactivate}
                  onClick={() => onReactivate?.(record)}
                  className="!h-8 !w-8 !rounded-lg"
                />
              </Tooltip>
            )}
            {isActive && (
              <Tooltip title="Ngừng sử dụng">
                <Button
                  type="text"
                  size="small"
                  danger
                  aria-label={`Ngừng sử dụng ${record.name}`}
                  icon={<StopOutlined />}
                  disabled={!onDeactivate}
                  onClick={() => onDeactivate?.(record)}
                  className="!h-8 !w-8 !rounded-lg"
                />
              </Tooltip>
            )}
            {onDelete && !isActive && !hasAnyChildren && (
              <Tooltip title="Xóa danh mục rỗng">
                <Button
                  type="text"
                  size="small"
                  danger
                  aria-label={`Xóa ${record.name}`}
                  icon={<DeleteOutlined />}
                  onClick={() => onDelete(record)}
                  className="!h-8 !w-8 !rounded-lg"
                />
              </Tooltip>
            )}
          </div>
        )
      },
    },
  ]

  // ========================================
  // 3. Render table
  // ========================================

  return (
    <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-sm">
      <Table<CategoryTreeNode>
        rowKey="id"
        columns={columns}
        dataSource={data}
        loading={loading}
        pagination={false}
        size="middle"
        tableLayout="fixed"
        scroll={{ x: 1180 }}
        expandable={{
          childrenColumnName: 'children',
          expandedRowKeys,
          indentSize: 24,
          onExpandedRowsChange: (keys) => {
            onExpandedRowsChange([...keys])
          },
          expandIcon: ({ expanded, onExpand, record }) => {
            if (!record.children?.length) {
              return <span className="mr-1 inline-block w-5" />
            }
            return (
              <button
                type="button"
                aria-label={
                  expanded ? `Thu gọn ${record.name}` : `Mở rộng ${record.name}`
                }
                aria-expanded={expanded}
                onClick={(event) => {
                  onExpand(record, event)
                }}
                className="mr-1 inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded text-xs text-[#475569] transition-colors hover:bg-slate-200"
              >
                {expanded ? <DownOutlined /> : <RightOutlined />}
              </button>
            )
          },
        }}
        locale={{
          emptyText: (
            <div className="py-10">
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">
                      Chưa có danh mục ấn phẩm
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Danh sách danh mục hiện đang trống.
                    </p>
                  </div>
                }
              />
            </div>
          ),
        }}
      />
    </div>
  )
}
