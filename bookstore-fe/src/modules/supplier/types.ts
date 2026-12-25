export const SUPPLIER_STATUSES = ['ACTIVE', 'INACTIVE'] as const
export type SupplierStatus = (typeof SUPPLIER_STATUSES)[number]

export const SUPPLIER_STATUS_LABELS: Record<SupplierStatus, string> = {
  ACTIVE: 'Đang hoạt động',
  INACTIVE: 'Ngừng hoạt động',
}

export const PAGE_SIZE_OPTIONS = [20, 50, 100] as const

export interface Supplier {
  id: string
  code: string
  name: string
  tax_code: string | null
  contact_name: string | null
  phone: string | null
  email: string | null
  address: string | null
  description: string | null
  status: SupplierStatus
  created_at: string
  updated_at: string
}

export interface SupplierListQuery {
  keyword?: string
  status?: SupplierStatus
  page?: number
  limit?: number
}

export interface SupplierCreateInput {
  code?: string
  name: string
  tax_code?: string | null
  contact_name?: string | null
  phone?: string | null
  email?: string | null
  address?: string | null
  description?: string | null
}

export type SupplierUpdateInput = Partial<Omit<SupplierCreateInput, 'code'>>

export interface SupplierStatusInput {
  status: SupplierStatus
  reason: string
}
