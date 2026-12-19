import { useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { App, Button, Empty, Progress, Tag } from 'antd'
import {
  ArrowRightOutlined,
  BankOutlined,
  BarChartOutlined,
  BookOutlined,
  CalendarOutlined,
  CheckCircleFilled,
  CloudSyncOutlined,
  CrownOutlined,
  DesktopOutlined,
  EditOutlined,
  ExperimentOutlined,
  GlobalOutlined,
  HighlightOutlined,
  LaptopOutlined,
  LeftOutlined,
  MedicineBoxOutlined,
  ReadOutlined,
  RightOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  ShopOutlined,
  ShoppingCartOutlined,
  TagOutlined,
  TeamOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import type { Book } from '../../lib/types'
import { price } from '../catalog/book-list'
import { StorefrontBookCard } from './book-card'

interface CategoryCardItem {
  title: string
  subtitle: string
  booksCount: string
  coursesCount: string
  accent: 'secondary' | 'primary'
  icon: ReactNode
}

const ACADEMIC_CATEGORIES: CategoryCardItem[] = [
  {
    title: 'Công nghệ Thông tin & AI',
    subtitle: 'Trí tuệ nhân tạo, Khoa học dữ liệu, Mạng máy tính',
    booksCount: '320+ giáo trình',
    coursesCount: '14 khóa học',
    accent: 'secondary',
    icon: <DesktopOutlined className="text-xl" />,
  },
  {
    title: 'Kinh tế & Quản trị Kinh doanh',
    subtitle: 'Tài chính tiền tệ, Kinh tế lượng, Marketing quốc tế',
    booksCount: '450+ giáo trình',
    coursesCount: '22 khóa học',
    accent: 'primary',
    icon: <BarChartOutlined className="text-xl" />,
  },
  {
    title: 'Khoa học Tự nhiên & Ứng dụng',
    subtitle: 'Toán cao cấp, Vật lý lượng tử, Công nghệ Sinh học',
    booksCount: '280+ giáo trình',
    coursesCount: '18 khóa học',
    accent: 'secondary',
    icon: <ExperimentOutlined className="text-xl" />,
  },
  {
    title: 'Khoa học Xã hội & Nhân văn',
    subtitle: 'Xã hội học, Quan hệ quốc tế, Văn học & Ngôn ngữ',
    booksCount: '390+ giáo trình',
    coursesCount: '16 khóa học',
    accent: 'primary',
    icon: <GlobalOutlined className="text-xl" />,
  },
  {
    title: 'Kỹ thuật Công nghệ',
    subtitle: 'Cơ điện tử, Tự động hóa, Vi điện tử và Bán dẫn',
    booksCount: '310+ giáo trình',
    coursesCount: '15 khóa học',
    accent: 'secondary',
    icon: <SettingOutlined className="text-xl" />,
  },
  {
    title: 'Y Dược & Sức khỏe',
    subtitle: 'Giải phẫu học, Hóa dược lâm sàng, Y tế công cộng',
    booksCount: '210+ giáo trình',
    coursesCount: '11 khóa học',
    accent: 'primary',
    icon: <MedicineBoxOutlined className="text-xl" />,
  },
]

const DIGITAL_PUBLICATIONS = [
  {
    accessLabel: 'Quyền truy cập: Theo kỳ (6 Tháng)',
    permanent: false,
    title: 'Pháp luật Đại cương & Nhà nước',
    publisher: 'NXB Tư Pháp • Tái bản 2024',
    summary:
      'Bao gồm 8 chương nội dung số, trích dẫn văn bản quy phạm mới nhất, bộ câu hỏi trắc nghiệm ôn thi cuối kỳ.',
    price: 29000,
  },
  {
    accessLabel: 'Quyền truy cập: Vĩnh viễn (Trọn đời)',
    permanent: true,
    title: 'Cẩm nang Kỹ thuật Vi mạch & VLSI',
    publisher: 'NXB Đại học Quốc gia • Ấn bản Chuyên gia',
    summary:
      'Tài liệu tra cứu học thuật toàn diện kèm file thiết kế mẫu Verilog/VHDL và sơ đồ nguyên lý chuẩn công nghiệp.',
    price: 89000,
  },
  {
    accessLabel: 'Quyền truy cập: Theo kỳ (6 Tháng)',
    permanent: false,
    title: 'Xác suất Thống kê & Phân tích Dữ liệu',
    publisher: 'NXB Bách Khoa • Chuẩn ABET',
    summary:
      'Ấn phẩm số tương tác tích hợp notebook Jupyter chạy code R và Python trực tiếp trong cửa sổ đọc học phần.',
    price: 38000,
  },
]

const PAGE_SIZE = 4

export function HomePage({ books }: { books: Book[] }) {
  const { message } = App.useApp()
  const [page, setPage] = useState(0)
  const [copied, setCopied] = useState(false)

  const totalPages = Math.max(1, Math.ceil(books.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const visibleBooks = books.slice(
    safePage * PAGE_SIZE,
    safePage * PAGE_SIZE + PAGE_SIZE,
  )

  const handleCopyVoucher = async () => {
    try {
      await navigator.clipboard.writeText('UNIBOOK2025')
      setCopied(true)
      message.success('Đã sao chép mã ưu đãi UNIBOOK2025')
      setTimeout(() => setCopied(false), 2500)
    } catch {
      message.info('Mã ưu đãi của bạn là: UNIBOOK2025')
    }
  }

  return (
    <main className="w-full flex flex-col">
      {/* 1. HERO SECTION */}
      <section className="relative w-full overflow-hidden bg-[#f1f3ff] py-10 lg:py-14">
        <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-[#0051d5]/5 blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/4 w-80 h-80 rounded-full bg-[#00254a]/5 blur-3xl pointer-events-none" />

        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-7 flex flex-col items-start gap-4">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#e9edff] text-[#00254a] text-[11px] font-medium shadow-xs">
                <span className="w-2 h-2 rounded-full bg-[#0051d5]" />
                <span className="font-bold tracking-wide uppercase">
                  Cổng Học Liệu Số &amp; Bản In Chuẩn Hóa
                </span>
                <span className="text-[#73777f]">/</span>
                <span className="text-[#43474f]">Học kỳ 2 (2024 - 2025)</span>
              </div>

              <h1 className="text-3xl sm:text-4xl leading-tight font-bold text-[#00254a] tracking-tight max-w-2xl m-0">
                Nền tảng Giáo trình &amp; Ấn phẩm Học thuật Chính thống
              </h1>

              <p className="text-base text-[#43474f] max-w-xl leading-relaxed m-0">
                Tiếp cận hơn 15.000 đầu giáo trình chuẩn hóa từ các trường thành
                viên, hỗ trợ học tập và nghiên cứu với định dạng bản in truyền
                thống và ấn phẩm số tức thì qua DRM bảo mật.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link to="/products">
                  <Button
                    type="primary"
                    size="large"
                    icon={<BookOutlined />}
                    className="h-11 px-6 font-medium bg-[#00254a] hover:bg-[#173b65] border-0 shadow-sm"
                  >
                    Khám phá ấn phẩm
                  </Button>
                </Link>
                <Link to="/products">
                  <Button
                    size="large"
                    icon={<CalendarOutlined />}
                    className="h-11 px-6 font-medium text-[#0051d5] border-[#dbe1ff] bg-white hover:bg-[#e9edff]"
                  >
                    Xem giáo trình mới theo kỳ
                  </Button>
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full pt-3">
                <div className="flex items-center gap-3 p-3 rounded-lg bg-white shadow-xs border border-[#e9edff]">
                  <div className="w-10 h-10 rounded-lg bg-[#e9edff] flex items-center justify-center text-[#00254a] shrink-0">
                    <SafetyCertificateOutlined className="text-lg" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-bold text-[#00254a] leading-tight">
                      100% Bản quyền
                    </span>
                    <span className="text-[11px] text-[#43474f] truncate">
                      NXB Đại học Quốc gia
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3 rounded-lg bg-white shadow-xs border border-[#e9edff]">
                  <div className="w-10 h-10 rounded-lg bg-[#e9edff] flex items-center justify-center text-[#0051d5] shrink-0">
                    <TeamOutlined className="text-lg" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-bold text-[#00254a] leading-tight">
                      45.000+ Sinh viên
                    </span>
                    <span className="text-[11px] text-[#43474f] truncate">
                      Tin dùng thường xuyên
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3 rounded-lg bg-white shadow-xs border border-[#e9edff]">
                  <div className="w-10 h-10 rounded-lg bg-[#e9edff] flex items-center justify-center text-[#00423d] shrink-0">
                    <ReadOutlined className="text-lg" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-bold text-[#00254a] leading-tight">
                      Đọc số trực tuyến
                    </span>
                    <span className="text-[11px] text-[#43474f] truncate">
                      Truy cập DRM tức thì
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Hero Showcase Card */}
            <div className="lg:col-span-5 relative flex items-center justify-center">
              <div className="w-full relative max-w-md">
                <div className="absolute inset-0 bg-[#0051d5]/10 rounded-2xl transform rotate-3 scale-95 pointer-events-none" />
                <div className="relative bg-white p-6 rounded-2xl shadow-xl border border-[#e9edff] flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-[#ba1a1a]" />
                      <span className="w-3 h-3 rounded-full bg-[#316bf3]" />
                      <span className="w-3 h-3 rounded-full bg-[#3f608c]" />
                    </div>
                    <Tag
                      bordered={false}
                      className="m-0 bg-[#e9edff] text-[#00254a] font-semibold text-[11px]"
                    >
                      MÔN CỐT LÕI KỲ 2
                    </Tag>
                  </div>

                  <div className="relative w-full h-60 rounded-xl overflow-hidden bg-gradient-to-br from-[#00254a] via-[#173b65] to-[#0a1d37] p-5 flex flex-col justify-between text-white shadow-inner">
                    <div className="flex items-center justify-between text-[11px] text-[#a8c8fa] uppercase tracking-wider">
                      <span>UNIBOOK ACADEMIC PRESS</span>
                      <span>VNU • 2025</span>
                    </div>
                    <div className="border border-[#a8c8fa]/30 rounded-lg p-4 bg-white/5 backdrop-blur-xs">
                      <span className="text-[11px] uppercase tracking-wider text-[#d9e2fc] block mb-1">
                        Toán - Tin Học Đại Cương
                      </span>
                      <h3 className="text-lg font-bold text-white m-0 leading-snug">
                        Cấu Trúc Rời Rạc &amp; Ứng Dụng
                      </h3>
                      <p className="text-xs text-[#a8c8fa] mt-1.5 mb-0">
                        Mathematics for Computer Science — Ấn bản chuẩn hóa
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[#43474f] text-[11px] bg-[#f1f3ff] p-3 rounded-lg">
                    <div className="flex items-center gap-1.5">
                      <CheckCircleFilled className="text-[#0051d5]" />
                      <span>Mã môn: MAT1092</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <BankOutlined className="text-[#73777f]" />
                      <span>Khoa CNTT chuẩn VNU</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <div>
                      <span className="text-[11px] text-[#43474f] block">
                        Giá sinh viên
                      </span>
                      <span className="text-xl font-bold text-[#00254a]">
                        {price(82000)}
                      </span>
                    </div>
                    <Link to="/products">
                      <Button
                        type="primary"
                        icon={<ShoppingCartOutlined />}
                        className="h-10 px-4 font-medium"
                      >
                        Đăng ký sách
                      </Button>
                    </Link>
                  </div>
                </div>

                <div className="hidden sm:flex absolute -bottom-4 -left-4 bg-[#d9e2fc]/95 backdrop-blur-md p-3.5 rounded-xl shadow-lg items-center gap-3 max-w-[230px]">
                  <div className="w-9 h-9 rounded-lg bg-[#e9edff] flex items-center justify-center text-[#0051d5] shrink-0">
                    <LaptopOutlined className="text-lg" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[11px] font-bold text-[#00254a]">
                      UniReader DRM
                    </span>
                    <span className="text-[11px] text-[#43474f]">
                      Đồng bộ Highlight &amp; Note
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. ACADEMIC CATEGORIES */}
      <section className="w-full py-12 bg-[#f9f9ff]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-6 gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0051d5]" />
                <span className="text-xs font-bold uppercase tracking-wider text-[#0051d5]">
                  Phân loại học thuật
                </span>
              </div>
              <h2 className="text-2xl sm:text-[28px] font-bold text-[#00254a] m-0">
                Danh mục theo Khoa &amp; Lĩnh vực
              </h2>
            </div>

            <Link
              to="/products"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0051d5] hover:text-[#316bf3] no-underline"
            >
              <span>Xem tất cả 18 chuyên ngành</span>
              <ArrowRightOutlined />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {ACADEMIC_CATEGORIES.map((cat) => (
              <Link
                key={cat.title}
                to="/products"
                className="group p-5 rounded-xl bg-white border border-[#e9edff] shadow-xs hover:shadow-md transition-all duration-200 flex items-start gap-4 no-underline"
              >
                <div
                  className={
                    cat.accent === 'secondary'
                      ? 'w-12 h-12 rounded-xl bg-[#f1f3ff] text-[#0051d5] flex items-center justify-center shrink-0 group-hover:bg-[#0051d5] group-hover:text-white transition-colors'
                      : 'w-12 h-12 rounded-xl bg-[#f1f3ff] text-[#00254a] flex items-center justify-center shrink-0 group-hover:bg-[#00254a] group-hover:text-white transition-colors'
                  }
                >
                  {cat.icon}
                </div>
                <div className="flex flex-col min-w-0 flex-1">
                  <h3 className="text-base font-bold text-[#00254a] group-hover:text-[#0051d5] transition-colors m-0">
                    {cat.title}
                  </h3>
                  <p className="text-xs text-[#43474f] mt-1 mb-0 truncate">
                    {cat.subtitle}
                  </p>
                  <div className="mt-3 flex items-center gap-2">
                    <Tag
                      bordered={false}
                      className="m-0 bg-[#e9edff] text-[#00254a] text-[11px] font-medium"
                    >
                      {cat.booksCount}
                    </Tag>
                    <span className="text-[11px] text-[#43474f]">
                      {cat.coursesCount}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 3. FEATURED TEXTBOOKS (REAL SSR DATA FROM POSTGRESQL) */}
      <section className="w-full py-12 bg-[#f1f3ff]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-6 gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <CrownOutlined className="text-[#0051d5] text-base" />
                <span className="text-xs font-bold uppercase tracking-wider text-[#0051d5]">
                  Học liệu trọng điểm
                </span>
              </div>
              <h2 className="text-2xl sm:text-[28px] font-bold text-[#00254a] m-0">
                Giáo trình Nổi bật Học kỳ này
              </h2>
              <p className="text-sm text-[#43474f] mt-1 mb-0">
                Được hội đồng khoa học thẩm định và quy định bắt buộc trong đề
                cương học phần
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                aria-label="Trước"
                icon={<LeftOutlined />}
                disabled={safePage <= 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              />
              <Button
                aria-label="Kế tiếp"
                icon={<RightOutlined />}
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              />
            </div>
          </div>

          {visibleBooks.length === 0 ? (
            <div className="bg-white rounded-xl p-12 border border-[#e9edff]">
              <Empty description="Chưa có giáo trình nào đang hoạt động." />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {visibleBooks.map((book, idx) => (
                <StorefrontBookCard
                  key={book.id}
                  book={book}
                  index={safePage * PAGE_SIZE + idx}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 4. DIGITAL PUBLICATIONS HUB */}
      <section className="w-full py-12 bg-[#f9f9ff]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6">
          <div className="bg-[#00254a] text-white rounded-2xl p-6 sm:p-10 mb-6 relative overflow-hidden shadow-xl">
            <div className="absolute -right-20 -bottom-20 w-80 h-80 rounded-full bg-[#316bf3]/20 blur-3xl pointer-events-none" />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center relative z-10">
              <div className="lg:col-span-7 flex flex-col gap-3">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#173b65] text-[#9cf2e8] text-[11px] font-medium w-fit">
                  <ThunderboltOutlined />
                  <span>Nền Tảng UniReader 4.0</span>
                </div>
                <h2 className="text-2xl sm:text-[28px] font-bold tracking-tight text-white m-0">
                  Ấn phẩm Số Đọc Tức thì – Không Cần Chờ Giao Nhận
                </h2>
                <p className="text-sm text-[#86a6d6] leading-relaxed max-w-xl m-0">
                  Hệ thống đọc trực tuyến chống sao chép bản quyền chuẩn DRM
                  quốc tế. Hỗ trợ ghi chú trực tiếp, đánh dấu trang highlight
                  thông minh và đồng bộ tức thời trên Laptop, iPad và điện thoại
                  cá nhân.
                </p>
                <div className="flex flex-wrap items-center gap-6 pt-2 text-xs font-medium text-white">
                  <span className="inline-flex items-center gap-2">
                    <HighlightOutlined className="text-[#9cf2e8] text-base" />
                    Highlight đa sắc màu
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <CloudSyncOutlined className="text-[#9cf2e8] text-base" />
                    Ghi chú bài giảng đám mây
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <CheckCircleFilled className="text-[#9cf2e8] text-base" />
                    Đọc Offline tiện lợi
                  </span>
                </div>
              </div>

              <div className="lg:col-span-5 flex justify-center">
                <div className="bg-white text-[#121b2e] p-4 rounded-xl shadow-2xl w-full max-w-sm">
                  <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#f1f3ff]">
                    <div className="flex items-center gap-2">
                      <ReadOutlined className="text-[#0051d5] text-base" />
                      <span className="text-xs font-bold text-[#00254a]">
                        UniReader Web App
                      </span>
                    </div>
                    <Tag
                      bordered={false}
                      className="m-0 bg-[#e9edff] text-[#43474f] text-[11px]"
                    >
                      Trang 48 / 312
                    </Tag>
                  </div>

                  <div className="bg-[#f1f3ff] p-3 rounded-lg mb-3">
                    <p className="text-[11px] text-[#43474f] leading-relaxed m-0">
                      <span className="bg-[#0051d5]/15 px-1 rounded text-[#00254a] font-medium">
                        Định lý 3.2 (Hội tụ chuỗi số):
                      </span>{' '}
                      Giả sử chuỗi số thỏa điều kiện D’Alembert mở rộng, khi đó
                      với mọi bán kính lân cận...
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[#0051d5] text-[11px]">
                      <span className="inline-flex items-center gap-1">
                        <EditOutlined /> Note của bạn (3)
                      </span>
                      <span className="font-bold">Đã đồng bộ</span>
                    </div>
                  </div>

                  <Progress
                    percent={48}
                    showInfo={false}
                    size="small"
                    strokeColor="#0051d5"
                    trailColor="#e9edff"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {DIGITAL_PUBLICATIONS.map((item) => (
              <div
                key={item.title}
                className="p-5 rounded-xl bg-white border border-[#e9edff] shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <Tag
                      bordered={false}
                      className={
                        item.permanent
                          ? 'm-0 bg-[#00423d] text-white text-[11px] font-semibold'
                          : 'm-0 bg-[#d9e2fc] text-[#0051d5] text-[11px] font-semibold'
                      }
                    >
                      {item.accessLabel}
                    </Tag>
                    {item.permanent ? (
                      <CrownOutlined className="text-[#5cb2a9] text-base" />
                    ) : (
                      <BookOutlined className="text-[#0051d5] text-base" />
                    )}
                  </div>
                  <h3 className="text-base font-bold text-[#00254a] mb-1 mt-0">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[#43474f] mb-4 mt-0">
                    {item.publisher}
                  </p>
                  <div className="p-3 bg-[#f1f3ff] rounded-lg text-xs text-[#43474f] mb-4 leading-relaxed">
                    {item.summary}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <div>
                    <span className="text-[11px] text-[#73777f] block">
                      Giá bản số
                    </span>
                    <span className="text-xl font-bold text-[#0051d5]">
                      {price(item.price)}
                    </span>
                  </div>
                  <Button
                    icon={<ReadOutlined />}
                    onClick={() =>
                      message.info(
                        'Tính năng đọc thử ấn phẩm số DRM đang được phát triển.',
                      )
                    }
                    className="bg-[#e9edff] text-[#00254a] border-0 font-semibold hover:bg-[#0051d5] hover:text-white"
                  >
                    Đọc thử chương 1
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. CAMPUS BOOK FAIR 2025 BANNER */}
      <section className="w-full py-12 bg-[#f1f3ff]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6">
          <div className="relative bg-white rounded-2xl p-6 sm:p-10 shadow-md border border-[#e9edff] overflow-hidden">
            <div className="absolute top-0 left-0 w-2.5 h-full bg-[#0051d5]" />
            <div className="absolute -right-16 -top-16 w-60 h-60 bg-[#e9edff] rounded-full blur-2xl pointer-events-none" />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center relative z-10 pl-2">
              <div className="lg:col-span-8 flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Tag
                    bordered={false}
                    className="m-0 px-3 py-1 bg-[#d9e2fc] text-[#0051d5] text-xs font-bold uppercase tracking-wide"
                  >
                    Hội Sách Sinh Viên VNU 2025
                  </Tag>
                  <Tag
                    bordered={false}
                    className="m-0 px-2.5 py-1 bg-[#ffdad6] text-[#93000a] text-[11px] font-semibold"
                  >
                    Giảm 20% Chuyên Ngành
                  </Tag>
                </div>

                <h2 className="text-2xl sm:text-[28px] font-bold text-[#00254a] tracking-tight m-0">
                  Tuần Lễ Trao Đổi Giáo Trình &amp; Khởi Động Niên Khóa Mới
                </h2>

                <p className="text-sm text-[#43474f] max-w-2xl leading-relaxed m-0">
                  Chương trình thường niên hỗ trợ sinh viên đổi giáo trình cũ
                  lấy điểm voucher mua sách mới, đồng thời áp dụng chính sách
                  trợ giá học tập 20% cho toàn bộ giáo trình chuyên ngành thuộc
                  danh mục ĐHQG.
                </p>

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <div className="flex items-center bg-[#f1f3ff] px-4 py-2 rounded-lg gap-2">
                    <TagOutlined className="text-[#0051d5]" />
                    <span className="text-xs text-[#43474f]">
                      Mã ưu đãi độc quyền:
                    </span>
                    <span className="text-sm font-bold text-[#00254a] tracking-wider select-all">
                      UNIBOOK2025
                    </span>
                    <Button
                      type="link"
                      size="small"
                      onClick={() => void handleCopyVoucher()}
                      className="px-1 font-semibold"
                    >
                      {copied ? 'Đã chép!' : 'Sao chép'}
                    </Button>
                  </div>

                  <span className="text-xs text-[#43474f] inline-flex items-center gap-1.5">
                    <CheckCircleFilled className="text-[#0051d5]" />
                    Dành riêng cho sinh viên xác thực email{' '}
                    <strong>@vnu.edu.vn</strong>
                  </span>
                </div>
              </div>

              <div className="lg:col-span-4 flex flex-col gap-3 justify-center">
                <div className="bg-[#f1f3ff] p-4 rounded-xl flex flex-col gap-2.5">
                  <div className="flex items-center justify-between text-xs text-[#43474f]">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarOutlined className="text-[#00254a]" />
                      Thời gian áp dụng
                    </span>
                    <span className="font-semibold text-[#00254a]">
                      15/02 – 28/02/2025
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#43474f]">
                    <span className="inline-flex items-center gap-1.5">
                      <ShopOutlined className="text-[#0051d5]" />
                      Địa điểm quy đổi
                    </span>
                    <span className="font-semibold text-[#00254a]">
                      Sảnh Nhà A1 &amp; Online
                    </span>
                  </div>
                </div>

                <Button
                  type="primary"
                  size="large"
                  block
                  icon={<ArrowRightOutlined />}
                  iconPosition="end"
                  onClick={() =>
                    message.info('Cổng đăng ký gian hàng sẽ mở vào 01/02/2025.')
                  }
                  className="h-11 font-semibold"
                >
                  Đăng ký tham gia gian hàng
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
