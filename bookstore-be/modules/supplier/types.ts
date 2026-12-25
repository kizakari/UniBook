// DTO Supplier theo bảng `unibook.suppliers` (database.sql).

export const SUPPLIER_STATUSES = ['ACTIVE', 'INACTIVE'] as const
export type SupplierStatus = (typeof SUPPLIER_STATUSES)[number]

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
  /** ISO 8601 UTC đủ micro giây của PostgreSQL, dùng làm token If-Match. */
  updated_at: string
}

export interface SupplierListQuery {
  keyword?: string
  status?: SupplierStatus
  page: number
  limit: number
}

export interface SupplierCreateInput {
  code?: string
  name: string
  tax_code: string | null
  contact_name: string | null
  phone: string | null
  email: string | null
  address: string | null
  description: string | null
}

export type SupplierUpdateInput = Partial<Omit<SupplierCreateInput, 'code'>>

export type SupplierDeactivationBlocker = 'RECEIPT'
