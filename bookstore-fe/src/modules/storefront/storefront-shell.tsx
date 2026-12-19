import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import {
  App,
  Avatar,
  Badge,
  Button,
  ConfigProvider,
  Input,
  Tooltip,
  type ThemeConfig,
} from 'antd'
import {
  BookOutlined,
  ClockCircleOutlined,
  MailOutlined,
  PhoneOutlined,
  ReadOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  ShoppingCartOutlined,
  UserOutlined,
} from '@ant-design/icons'

export const STOREFRONT_THEME: ThemeConfig = {
  token: {
    colorPrimary: '#0051d5',
    colorLink: '#0051d5',
    colorTextBase: '#121b2e',
    borderRadius: 8,
    fontFamily:
      "'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif",
  },
}

const NAV_ITEMS = [
  { label: 'Trang chủ', to: '/' as const, match: (p: string) => p === '/' },
  {
    label: 'Ấn phẩm',
    to: '/products' as const,
    match: (p: string) => p.startsWith('/products'),
  },
  { label: 'Giáo trình', to: '/products' as const, match: () => false },
  { label: 'Ấn phẩm số', to: '/products' as const, match: () => false },
]

export function StorefrontShell({ children }: { children: ReactNode }) {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const [keyword, setKeyword] = useState('')

  const handleSearch = () => {
    const q = keyword.trim()
    void navigate({
      to: '/products',
      search: q ? { q } : {},
    })
  }

  return (
    <ConfigProvider theme={STOREFRONT_THEME}>
      <div className="storefront-shell min-h-screen flex flex-col bg-[#f9f9ff] text-[#121b2e] antialiased">
        <header className="fixed top-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-md shadow-[0_1px_8px_rgba(23,59,101,0.06)]">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6">
            <div className="h-20 flex items-center justify-between gap-4 lg:gap-6">
              <Link
                to="/"
                className="flex items-center gap-3 shrink-0 no-underline"
              >
                <div className="w-10 h-10 rounded-lg bg-[#00254a] text-white flex items-center justify-center shadow-sm">
                  <BookOutlined className="text-lg" />
                </div>
                <div className="flex flex-col">
                  <span className="text-base font-bold tracking-tight text-[#00254a] leading-tight">
                    UniBook
                  </span>
                  <span className="text-[11px] font-medium text-[#43474f] leading-tight">
                    Hệ thống Sách &amp; Giáo trình Đại học
                  </span>
                </div>
              </Link>

              <div className="flex-1 max-w-xl mx-2 hidden md:block">
                <div className="relative flex items-center">
                  <Input
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    onPressEnter={handleSearch}
                    prefix={<SearchOutlined className="text-[#73777f]" />}
                    placeholder="Tìm tên giáo trình, mã môn học, tác giả, ISBN..."
                    className="h-10 rounded-lg bg-[#f1f3ff] border-transparent hover:bg-[#e9edff] focus-within:bg-white pr-24"
                  />
                  <Button
                    type="primary"
                    size="small"
                    onClick={handleSearch}
                    className="absolute right-1.5 h-7 px-3 font-medium"
                  >
                    Tìm kiếm
                  </Button>
                </div>
              </div>

              <div className="flex items-center gap-3 sm:gap-4 shrink-0">
                <div className="hidden xl:flex items-center bg-[#f1f3ff] p-1 rounded-lg gap-1">
                  <Link
                    to="/"
                    className="px-2.5 py-1 rounded text-xs font-medium bg-white text-[#00254a] shadow-[0_1px_2px_rgba(0,0,0,0.05)] no-underline"
                  >
                    Cửa hàng
                  </Link>
                  <Link
                    to="/admin/warehouses"
                    className="px-2.5 py-1 rounded text-xs font-medium text-[#43474f] hover:text-[#121b2e] transition-colors no-underline"
                  >
                    Quản trị
                  </Link>
                  <Tooltip title="Tính năng POS Quầy đang được phát triển">
                    <button
                      type="button"
                      onClick={() =>
                        message.info('Chức năng POS Quầy đang được phát triển.')
                      }
                      className="px-2.5 py-1 rounded text-xs font-medium text-[#43474f] hover:text-[#121b2e] bg-transparent border-0 cursor-pointer transition-colors"
                    >
                      POS Quầy
                    </button>
                  </Tooltip>
                </div>

                <Tooltip title="Giỏ hàng">
                  <button
                    type="button"
                    aria-label="Giỏ hàng"
                    onClick={() =>
                      message.info('Chức năng giỏ hàng đang được phát triển.')
                    }
                    className="p-2 rounded-lg text-[#43474f] hover:bg-[#e9edff] hover:text-[#121b2e] bg-transparent border-0 cursor-pointer transition-colors"
                  >
                    <Badge count={0} showZero size="small" color="#0051d5">
                      <ShoppingCartOutlined className="text-xl text-[#43474f]" />
                    </Badge>
                  </button>
                </Tooltip>

                <Link
                  to="/login"
                  className="flex items-center gap-2.5 pl-2 py-1 pr-2 rounded-lg hover:bg-[#f1f3ff] transition-colors no-underline"
                >
                  <Avatar
                    size={34}
                    icon={<UserOutlined />}
                    className="bg-[#e1e8ff] text-[#00254a] shrink-0"
                  />
                  <div className="hidden lg:flex flex-col text-left">
                    <span className="text-sm font-medium text-[#121b2e] leading-none">
                      Đăng nhập
                    </span>
                    <span className="text-[11px] text-[#43474f] leading-tight mt-0.5">
                      Tài khoản khách
                    </span>
                  </div>
                </Link>
              </div>
            </div>

            <div className="border-t border-[#e9edff] flex items-center justify-between gap-4 py-2 overflow-x-auto">
              <nav className="flex items-center gap-6 sm:gap-8 shrink-0">
                {NAV_ITEMS.map((item) => {
                  const active = item.match(pathname)
                  return (
                    <Link
                      key={item.label}
                      to={item.to}
                      className={
                        active
                          ? 'text-sm font-semibold text-[#0051d5] no-underline whitespace-nowrap'
                          : 'text-sm font-medium text-[#43474f] hover:text-[#121b2e] transition-colors no-underline whitespace-nowrap'
                      }
                    >
                      {item.label}
                    </Link>
                  )
                })}
                <button
                  type="button"
                  onClick={() =>
                    message.info(
                      'Chức năng tra cứu đơn hàng đang được phát triển.',
                    )
                  }
                  className="text-sm font-medium text-[#43474f] hover:text-[#121b2e] bg-transparent border-0 p-0 cursor-pointer transition-colors whitespace-nowrap"
                >
                  Tra cứu đơn hàng
                </button>
              </nav>

              <div className="hidden sm:flex items-center gap-2 text-[#43474f] text-xs font-medium shrink-0">
                <ReadOutlined className="text-sm text-[#0051d5]" />
                <span>Học kỳ 2 (2024 - 2025)</span>
              </div>
            </div>
          </div>
        </header>

        <div className="flex-1 pt-[118px]">{children}</div>

        <footer className="w-full bg-[#00254a] text-white">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-10">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 mb-8">
              <div className="space-y-3">
                <span className="text-xl font-bold text-white block">
                  UniBook
                </span>
                <p className="text-[13px] text-[#86a6d6] leading-relaxed m-0">
                  Hệ thống phát hành học liệu, giáo trình chuẩn hóa và phân phối
                  bản quyền ấn phẩm số phục vụ đào tạo và nghiên cứu học thuật
                  cấp đại học.
                </p>
                <div className="flex items-center gap-2 pt-1 text-[#86a6d6] text-[11px] font-medium">
                  <SafetyCertificateOutlined className="text-sm text-[#9cf2e8]" />
                  <span>Ấn phẩm chứng nhận chuẩn VNU</span>
                </div>
              </div>

              <div className="space-y-3">
                <span className="text-base font-semibold text-white block">
                  Nhà Xuất Bản &amp; Thư Viện
                </span>
                <ul className="space-y-2 text-[13px] text-[#86a6d6] list-none p-0 m-0">
                  <li>Nhà xuất bản Đại học Quốc gia</li>
                  <li>Trung tâm Quản trị Thông tin Thư viện</li>
                  <li>Khu Đô thị Đại học, Tòa nhà Tri thức số</li>
                  <li>Mã định danh cơ sở đào tạo: VNU-PUB-04</li>
                </ul>
              </div>

              <div className="space-y-3">
                <span className="text-base font-semibold text-white block">
                  Hỗ Trợ &amp; Chính Sách
                </span>
                <ul className="space-y-2 text-[13px] text-[#86a6d6] list-none p-0 m-0">
                  <li>
                    <Link
                      to="/products"
                      className="text-[#86a6d6] hover:text-white transition-colors no-underline"
                    >
                      Hướng dẫn mua giáo trình số DRM
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/products"
                      className="text-[#86a6d6] hover:text-white transition-colors no-underline"
                    >
                      Chính sách bản quyền &amp; Trích dẫn
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/products"
                      className="text-[#86a6d6] hover:text-white transition-colors no-underline"
                    >
                      Quy định cấp phát Course Pack
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/admin/warehouses"
                      className="text-[#86a6d6] hover:text-white transition-colors no-underline"
                    >
                      Cổng quản trị nội bộ
                    </Link>
                  </li>
                </ul>
              </div>

              <div className="space-y-3">
                <span className="text-base font-semibold text-white block">
                  Tổng Đài Hỗ Trợ Đào Tạo
                </span>
                <div className="space-y-2 text-[13px] text-[#86a6d6]">
                  <p className="flex items-center gap-2 m-0">
                    <PhoneOutlined className="text-sm text-[#9cf2e8]" />
                    <span>Hotline sinh viên: 1900 6886 (Nhánh 2)</span>
                  </p>
                  <p className="flex items-center gap-2 m-0">
                    <MailOutlined className="text-sm text-[#9cf2e8]" />
                    <span>giaotrinh@unibook.edu.vn</span>
                  </p>
                  <p className="flex items-center gap-2 m-0">
                    <ClockCircleOutlined className="text-sm text-[#9cf2e8]" />
                    <span>Thứ 2 - Thứ 7: 07:30 - 18:00</span>
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-[#173b65] flex flex-col md:flex-row items-center justify-between gap-4 text-[11px] font-medium text-[#86a6d6]">
              <div>
                © 2025 UniBook Academic Commerce System. Bản quyền thuộc Nhà
                xuất bản Đại học Quốc gia.
              </div>
              <div className="flex items-center gap-6">
                <span>Điều khoản sử dụng</span>
                <span>Bảo mật thông tin</span>
                <span>Chuẩn dữ liệu thư viện MARC21</span>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </ConfigProvider>
  )
}
