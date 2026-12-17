// Dữ liệu giả trong bộ nhớ trình duyệt, mô phỏng đúng response/lỗi của API thật
// (Page<T>, 404, 409 DUPLICATE / INVALID_STATE / STALE_VERSION, 422 VALIDATION_ERROR).
// Tải lại trang sẽ về dữ liệu ban đầu.
import { ApiError } from '../../lib/api/client'
import type { WarehouseApi } from './api'
import type { Warehouse } from './types'

const seed: Warehouse[] = [
  {
    id: '1',
    code: 'WH-LTK01',
    name: 'Kho Trung tâm Lý Thường Kiệt',
    address: 'Khu vực Lý Thường Kiệt, TP.HCM',
    warehouse_type: 'CENTRAL',
    phone: null,
    email: null,
    description: null,
    status: 'ACTIVE',
    created_at: '2025-03-01T01:15:00.000Z',
    updated_at: '2026-05-12T02:30:00.000Z',
  },
  {
    id: '2',
    code: 'WH-DA02',
    name: 'Kho Cơ sở Dĩ An',
    address: 'Khu vực Dĩ An, TP.HCM',
    warehouse_type: 'BRANCH',
    phone: '0283 724 4270',
    email: 'kho.dian@unibook.vn',
    description: 'Phục vụ sinh viên khu Đại học Quốc gia.',
    status: 'ACTIVE',
    created_at: '2025-03-05T02:00:00.000Z',
    updated_at: '2026-05-11T03:10:00.000Z',
  },
  {
    id: '3',
    code: 'WH-BK03',
    name: 'Kho Phát hành Bách Khoa',
    address: 'Khu vực Bách Khoa, TP.HCM',
    warehouse_type: 'FULFILLMENT',
    phone: null,
    email: null,
    description: null,
    status: 'ACTIVE',
    created_at: '2025-04-10T02:00:00.000Z',
    updated_at: '2026-05-10T04:00:00.000Z',
  },
  {
    id: '4',
    code: 'WH-KTX04',
    name: 'Kho Ký túc xá Bách Khoa',
    address: 'Khu vực Hòa Hảo, TP.HCM',
    warehouse_type: 'GENERAL',
    phone: null,
    email: null,
    description: null,
    status: 'ACTIVE',
    created_at: '2025-06-01T02:00:00.000Z',
    updated_at: '2026-05-09T05:00:00.000Z',
  },
  {
    id: '5',
    code: 'WH-TB05',
    name: 'Kho Hàng trả về Tân Bình',
    address: 'Khu vực Tân Bình, TP.HCM',
    warehouse_type: 'RETURN',
    phone: null,
    email: null,
    description: null,
    status: 'INACTIVE',
    created_at: '2025-07-01T02:00:00.000Z',
    updated_at: '2026-04-02T06:00:00.000Z',
  },
]

/** Kho giả lập còn tồn hoặc chứng từ mở: không cho ngừng hoạt động (BR-WH-05). */
const WAREHOUSES_WITH_OPEN_STOCK = new Set(['1'])

let store = seed.map((w) => ({ ...w }))
let nextId = seed.length + 1

const delay = (ms = 350) => new Promise((resolve) => setTimeout(resolve, ms))
const clone = (w: Warehouse): Warehouse => ({ ...w })
const now = () => new Date().toISOString()
const blankToNull = (value: string | null | undefined) =>
  value?.trim() ? value.trim() : null

function find(id: string) {
  const warehouse = store.find((w) => w.id === id)
  if (!warehouse) throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy kho.')
  return warehouse
}

function checkVersion(warehouse: Warehouse, ifMatch: string) {
  if (warehouse.updated_at !== ifMatch)
    throw new ApiError(
      409,
      'STALE_VERSION',
      'Dữ liệu kho đã được người khác thay đổi. Vui lòng tải lại.',
    )
}

export const mockWarehouseApi: WarehouseApi = {
  async list({ keyword, status, warehouse_type, page, limit }) {
    await delay()
    const q = keyword?.trim().toLocaleLowerCase('vi')
    const rows = store
      .filter(
        (w) =>
          !q ||
          w.code.toLocaleLowerCase('vi').includes(q) ||
          w.name.toLocaleLowerCase('vi').includes(q),
      )
      .filter((w) => !status || w.status === status)
      .filter((w) => !warehouse_type || w.warehouse_type === warehouse_type)
      .sort((a, b) => Number(b.id) - Number(a.id))
    const start = (page - 1) * limit
    return {
      data: rows.slice(start, start + limit).map(clone),
      meta: { page, limit, total: rows.length },
    }
  },

  async get(id) {
    await delay()
    return clone(find(id))
  },

  async create(input) {
    await delay()
    const code = input.code.trim()
    if (store.some((w) => w.code.toLowerCase() === code.toLowerCase()))
      throw new ApiError(409, 'DUPLICATE', 'Mã kho đã tồn tại.', [
        { field: 'code', rule: 'unique', message: 'Mã kho đã tồn tại.' },
      ])
    const timestamp = now()
    const warehouse: Warehouse = {
      id: String(nextId++),
      code,
      name: input.name.trim(),
      address: input.address.trim(),
      warehouse_type: input.warehouse_type ?? 'GENERAL',
      phone: blankToNull(input.phone),
      email: blankToNull(input.email),
      description: blankToNull(input.description),
      status: 'ACTIVE',
      created_at: timestamp,
      updated_at: timestamp,
    }
    store = [...store, warehouse]
    return clone(warehouse)
  },

  async update(id, input, ifMatch) {
    await delay()
    const warehouse = find(id)
    checkVersion(warehouse, ifMatch)
    Object.assign(warehouse, {
      ...(input.name !== undefined && { name: input.name.trim() }),
      ...(input.address !== undefined && { address: input.address.trim() }),
      ...(input.warehouse_type !== undefined && {
        warehouse_type: input.warehouse_type,
      }),
      ...(input.phone !== undefined && { phone: blankToNull(input.phone) }),
      ...(input.email !== undefined && { email: blankToNull(input.email) }),
      ...(input.description !== undefined && {
        description: blankToNull(input.description),
      }),
      updated_at: now(),
    })
    return clone(warehouse)
  },

  async changeStatus(id, { status, reason }, ifMatch) {
    await delay()
    const warehouse = find(id)
    checkVersion(warehouse, ifMatch)
    if (!reason.trim())
      throw new ApiError(422, 'VALIDATION_ERROR', 'Thiếu lý do.', [
        { field: 'reason', rule: 'required', message: 'Vui lòng nhập lý do.' },
      ])
    if (warehouse.status === status)
      throw new ApiError(409, 'INVALID_STATE', 'Kho đã ở trạng thái này.')
    if (status === 'INACTIVE' && WAREHOUSES_WITH_OPEN_STOCK.has(id))
      throw new ApiError(
        409,
        'INVALID_STATE',
        'Không thể ngừng hoạt động: kho còn tồn kho hoặc chứng từ đang xử lý.',
      )
    warehouse.status = status
    warehouse.updated_at = now()
    return clone(warehouse)
  },
}
