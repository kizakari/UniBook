import { cleanParams, http, type Page } from '../../lib/api/client'
import type {
  Supplier,
  SupplierCreateInput,
  SupplierListQuery,
  SupplierStatusInput,
  SupplierUpdateInput,
} from './types'

export interface SupplierApi {
  list(query: SupplierListQuery): Promise<Page<Supplier>>
  get(id: string): Promise<Supplier>
  create(input: SupplierCreateInput): Promise<Supplier>
  update(
    id: string,
    input: SupplierUpdateInput,
    ifMatch: string,
  ): Promise<Supplier>
  changeStatus(
    id: string,
    input: SupplierStatusInput,
    ifMatch: string,
  ): Promise<Supplier>
}

export const supplierApi: SupplierApi = {
  async list(query) {
    const res = await http.get<Page<Supplier>>('/suppliers', {
      params: cleanParams(query),
    })
    return res.data
  },
  async get(id) {
    const res = await http.get<{ data: Supplier }>(
      `/suppliers/${encodeURIComponent(id)}`,
    )
    return res.data.data
  },
  async create(input) {
    const res = await http.post<{ data: Supplier }>('/suppliers', input)
    return res.data.data
  },
  async update(id, input, ifMatch) {
    const res = await http.patch<{ data: Supplier }>(
      `/suppliers/${encodeURIComponent(id)}`,
      input,
      { headers: { 'If-Match': ifMatch } },
    )
    return res.data.data
  },
  async changeStatus(id, input, ifMatch) {
    const res = await http.post<{ data: Supplier }>(
      `/suppliers/${encodeURIComponent(id)}/status`,
      input,
      { headers: { 'If-Match': ifMatch } },
    )
    return res.data.data
  },
}
