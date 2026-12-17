// Dữ liệu mẫu cho máy dev: các kho trong thiết kế Stitch. Chạy lại nhiều lần không tạo trùng
// (bỏ qua mã kho đã có). Không chạy trên production; tài khoản mẫu tạo bằng `pnpm user seed-dev`.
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
} finally {
  await db.sequelize.close()
}
