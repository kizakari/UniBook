import { useEffect, useRef, useState } from 'react'

import { Button, Input, Select } from 'antd'

import { ReloadOutlined, SearchOutlined } from '@ant-design/icons'

import { CATEGORY_STATUSES, CATEGORY_STATUS_LABELS } from '../types'

import type { CategoryFilters, CategoryStatus } from '../types'

// ========================================
// 1. Component props
// ========================================

interface CategoryFilterProps {
  filters: CategoryFilters

  onChange: (filters: CategoryFilters) => void

  onReset: () => void
}

// ========================================
// 2. Status options
// ========================================

const STATUS_OPTIONS = [
  {
    label: 'Tất cả trạng thái',
    value: 'ALL' as const,
  },

  ...CATEGORY_STATUSES.map((status) => ({
    label: CATEGORY_STATUS_LABELS[status],
    value: status,
  })),
]

// ========================================
// 3. Debounce configuration
// ========================================

const SEARCH_DEBOUNCE_MS = 300

// ========================================
// 4. Category filter component
// ========================================

export function CategoryFilter({
  filters,
  onChange,
  onReset,
}: CategoryFilterProps) {
  const [keyword, setKeyword] = useState(filters.keyword ?? '')

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // ----------------------------------------
  // Clear pending search
  // ----------------------------------------

  function clearSearchTimer() {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  // ----------------------------------------
  // Synchronize search input with URL
  // ----------------------------------------

  useEffect(() => {
    clearSearchTimer()

    setKeyword(filters.keyword ?? '')
  }, [filters.keyword, filters.status])

  // ----------------------------------------
  // Cleanup debounce timer
  // ----------------------------------------

  useEffect(() => {
    return () => {
      clearSearchTimer()
    }
  }, [])

  // ----------------------------------------
  // Handle keyword change
  // ----------------------------------------

  function handleKeywordChange(value: string) {
    setKeyword(value)

    clearSearchTimer()

    if (!value.trim()) {
      onChange({
        ...filters,
        keyword: undefined,
      })

      return
    }

    timerRef.current = setTimeout(() => {
      onChange({
        ...filters,
        keyword: value.trim(),
      })

      timerRef.current = null
    }, SEARCH_DEBOUNCE_MS)
  }

  // ----------------------------------------
  // Handle Enter key
  // ----------------------------------------

  function handleSearch() {
    clearSearchTimer()

    onChange({
      ...filters,
      keyword: keyword.trim() || undefined,
    })
  }

  // ----------------------------------------
  // Handle status change
  // ----------------------------------------

  function handleStatusChange(value: CategoryStatus | 'ALL') {
    clearSearchTimer()

    onChange({
      keyword: keyword.trim() || undefined,
      status: value === 'ALL' ? undefined : value,
    })
  }

  // ----------------------------------------
  // Reset filters
  // ----------------------------------------

  function handleReset() {
    clearSearchTimer()

    setKeyword('')

    onReset()
  }

  // ========================================
  // 5. Render filter bar
  // ========================================

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        {/* Search input */}

        <div className="min-w-0 flex-1">
          <Input
            value={keyword}
            placeholder="Tìm theo tên danh mục..."
            aria-label="Tìm theo tên danh mục"
            prefix={<SearchOutlined className="mr-1 text-[#64748B]" />}
            allowClear
            maxLength={255}
            onChange={(event) => {
              handleKeywordChange(event.target.value)
            }}
            onPressEnter={handleSearch}
            className="!h-9 !rounded-lg"
          />
        </div>

        {/* Status filter */}

        <div className="w-full lg:w-56">
          <Select<CategoryStatus | 'ALL'>
            value={filters.status ?? 'ALL'}
            options={STATUS_OPTIONS}
            aria-label="Lọc theo trạng thái"
            onChange={handleStatusChange}
            className="!h-9 w-full"
          />
        </div>

        {/* Reset button */}

        <Button
          icon={<ReloadOutlined />}
          onClick={handleReset}
          className="!h-9 !rounded-lg"
        >
          Đặt lại
        </Button>
      </div>
    </div>
  )
}
