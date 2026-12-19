// Category status
export type CategoryStatus = 'ACTIVE' | 'INACTIVE'

// Category response DTO
export interface CategoryDto {
  id: string
  parent_id: string | null
  name: string
  slug: string
  description: string | null
  status: CategoryStatus
  created_at: string
  updated_at: string
}

// API-006: Get categories
// Query after validation and default values
export interface ListCategoriesQuery {
  keyword?: string
  status?: CategoryStatus
  parent_id?: string
  page: number
  limit: number
}

// API-007: Create category
export interface CreateCategoryInput {
  name: string
  parent_id?: string | null
  description?: string | null
}

// API-008: Update category
export interface UpdateCategoryInput {
  name?: string
  parent_id?: string | null
  description?: string | null
  slug?: string
}

// API-009: Deactivate category
export interface DeactivateCategoryInput {
  reason?: string
}

// Category path parameters
export interface CategoryParams {
  category_id: string
}

// Pagination metadata
export interface PaginationMeta {
  page: number
  limit: number
  total: number
}

// Category list response
export interface CategoryListResponse {
  data: CategoryDto[]
  meta: PaginationMeta
}

// Single category response
export interface CategoryResponse {
  data: CategoryDto
}
