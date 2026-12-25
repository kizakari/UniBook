import type { Page } from '../../lib/api/client'

// ========================================
// 1. Category status
// ========================================

export const CATEGORY_STATUSES = ['ACTIVE', 'INACTIVE'] as const

export type CategoryStatus = (typeof CATEGORY_STATUSES)[number]

export const CATEGORY_STATUS_LABELS: Record<CategoryStatus, string> = {
  ACTIVE: 'Đang sử dụng',
  INACTIVE: 'Ngừng sử dụng',
}

// ========================================
// 2. Category entity
// ========================================

export interface Category {
  id: string
  parent_id: string | null
  name: string
  slug: string
  description: string | null
  status: CategoryStatus
  created_at: string
  updated_at: string
}

// ========================================
// 3. Category tree
// ========================================

export interface CategoryTreeNode extends Category {
  children?: CategoryTreeNode[]
}

// ========================================
// 4. Category select option
// ========================================

export interface CategorySelectOption {
  value: string
  label: string
  disabled?: boolean
  children?: CategorySelectOption[]
}

// ========================================
// 5. API-006: Category list query
// ========================================

export interface CategoryListQuery {
  keyword?: string
  status?: CategoryStatus
  parent_id?: string
  page?: number
  limit?: number
}

// ========================================
// 6. Category list response
// ========================================

export type CategoryListResponse = Page<Category>

// ========================================
// 7. Category detail response
// ========================================

export interface CategoryDetail {
  data: Category
  etag: string
}

// ========================================
// 8. API-007: Create category
// ========================================

export interface CategoryCreateInput {
  name: string
  parent_id?: string | null
  description?: string | null
}

// ========================================
// 9. API-008: Update category
// ========================================

export interface CategoryUpdateInput {
  name?: string
  parent_id?: string | null
  description?: string | null
  slug?: string
}

// ========================================
// 10. API-009: Deactivate category
// ========================================

export interface CategoryDeactivateInput {
  reason?: string
}

// ========================================
// 11. Mutation parameters
// ========================================

export interface CategoryUpdateParams {
  id: string
  input: CategoryUpdateInput
  ifMatch: string
}

export interface CategoryDeactivateParams {
  id: string
  input: CategoryDeactivateInput
  ifMatch: string
}

export interface CategoryDeleteParams {
  id: string
  ifMatch: string
}

// ========================================
// 12. Category form
// ========================================

export interface CategoryFormValues {
  name: string
  parent_id?: string | null
  description?: string | null
}

export type CategoryFormMode = 'create' | 'edit'

// ========================================
// 13. Category filters
// ========================================

export interface CategoryFilters {
  keyword?: string
  status?: CategoryStatus
}

// ========================================
// 14. Pagination constants
// ========================================

export const CATEGORY_DEFAULT_PAGE = 1

export const CATEGORY_DEFAULT_LIMIT = 20

export const CATEGORY_MAX_LIMIT = 100

export const CATEGORY_PAGE_SIZE_OPTIONS = [10, 20, 50, 100]
