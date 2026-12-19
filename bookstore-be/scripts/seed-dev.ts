// Dữ liệu mẫu cho máy dev: kho và tồn kho theo thiết kế Stitch. Chạy lại nhiều lần không tạo trùng
// (bỏ qua mã kho / cặp kho–SKU đã có). Không chạy trên production; tài khoản mẫu: `pnpm user seed-dev`.
//
// Tồn kho mẫu ghi thẳng vào bảng inventory để có dữ liệu xem; thực tế tồn chỉ đổi qua nhập, xuất,
// điều chỉnh (kèm stock_movements), nên lịch sử biến động của các dòng này sẽ trống.
import { readEnv } from '../config/env.js'
import { createDatabase, DATABASE_SCHEMA } from '../config/database.js'

const WAREHOUSES = [
  {
    code: 'WH-LTK01',
    name: 'Kho Trung tâm Lý Thường Kiệt',
    address: 'Khu vực Lý Thường Kiệt, TP.HCM',
    warehouse_type: 'CENTRAL',
    phone: null,
    email: null,
    description: null,
    status: 'ACTIVE',
  },
  {
    code: 'WH-DA02',
    name: 'Kho Cơ sở Dĩ An',
    address: 'Khu vực Dĩ An, TP.HCM',
    warehouse_type: 'BRANCH',
    phone: '0283 724 4270',
    email: 'kho.dian@unibook.vn',
    description: 'Phục vụ sinh viên khu Đại học Quốc gia.',
    status: 'ACTIVE',
  },
  {
    code: 'WH-BK03',
    name: 'Kho Phát hành Bách Khoa',
    address: 'Khu vực Bách Khoa, TP.HCM',
    warehouse_type: 'FULFILLMENT',
    phone: null,
    email: null,
    description: null,
    status: 'ACTIVE',
  },
  {
    code: 'WH-KTX04',
    name: 'Kho Ký túc xá Bách Khoa',
    address: 'Khu vực Hòa Hảo, TP.HCM',
    warehouse_type: 'GENERAL',
    phone: null,
    email: null,
    description: null,
    status: 'ACTIVE',
  },
  {
    code: 'WH-TB05',
    name: 'Kho Hàng trả về Tân Bình',
    address: 'Khu vực Tân Bình, TP.HCM',
    warehouse_type: 'RETURN',
    phone: null,
    email: null,
    description: null,
    status: 'INACTIVE',
  },
]

/** [mã kho, SKU, tồn thực tế, ngưỡng tồn] — có dòng dưới ngưỡng và dòng hết hàng. */
const INVENTORY: [string, string, number, number][] = [
  ['WH-LTK01', 'UB-CTDL-PB', 420, 100],
  ['WH-DA02', 'UB-CTDL-PB', 185, 80],
  ['WH-BK03', 'UB-CTDL-PB', 42, 50],
  ['WH-KTX04', 'UB-CTDL-PB', 0, 30],
  ['WH-LTK01', 'UB-CSDL-PB', 310, 80],
  ['WH-LTK01', 'UB-MMT-HC', 140, 40],
  ['WH-DA02', 'UB-MMT-HC', 28, 30],
  ['WH-BK03', 'UB-KTVM-PB', 520, 120],
]

if (process.env.NODE_ENV === 'production') {
  console.error('Không tạo dữ liệu mẫu trên môi trường production.')
  process.exit(1)
}

const config = readEnv()
const db = createDatabase(config.DATABASE_URL, config.DATABASE_SSL)
try {
  for (const w of WAREHOUSES) {
    const [, affected] = await db.sequelize.query(
      `INSERT INTO ${DATABASE_SCHEMA}.warehouses
         (code, name, address, warehouse_type, phone, email, description, status)
       VALUES (:code, :name, :address, :warehouse_type, :phone, :email, :description, :status)
       ON CONFLICT (code) DO NOTHING`,
      { replacements: w },
    )
    console.info(
      affected ? `Đã tạo kho ${w.code}.` : `Bỏ qua ${w.code}: đã có.`,
    )
  }
  for (const [code, sku, onHand, reorderPoint] of INVENTORY) {
    const [, affected] = await db.sequelize.query(
      `INSERT INTO ${DATABASE_SCHEMA}.inventory (warehouse_id, variant_id, quantity_on_hand, reorder_point)
       SELECT w.id, v.id, :onHand, :reorderPoint
       FROM ${DATABASE_SCHEMA}.warehouses w, ${DATABASE_SCHEMA}.product_variants v
       WHERE w.code = :code AND v.sku = :sku AND v.variant_type = 'PHYSICAL'
       ON CONFLICT (warehouse_id, variant_id) DO NOTHING`,
      { replacements: { code, sku, onHand, reorderPoint } },
    )
    console.info(
      affected
        ? `Đã tạo tồn ${sku} tại ${code}.`
        : `Bỏ qua tồn ${sku} tại ${code}: đã có hoặc thiếu kho/SKU.`,
    )
  }
} finally {
  await db.sequelize.close()
}
