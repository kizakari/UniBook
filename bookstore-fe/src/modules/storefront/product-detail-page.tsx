import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  App,
  Breadcrumb,
  Button,
  Descriptions,
  InputNumber,
  Progress,
  Radio,
  Rate,
  Tabs,
  Tag,
} from 'antd'
import {
  ArrowRightOutlined,
  BankOutlined,
  BookOutlined,
  CalendarOutlined,
  CheckCircleFilled,
  CodeOutlined,
  DownloadOutlined,
  FileTextOutlined,
  HeartOutlined,
  HomeOutlined,
  MinusOutlined,
  PlusOutlined,
  ReadOutlined,
  SafetyCertificateOutlined,
  ShoppingCartOutlined,
  ShoppingOutlined,
  StarOutlined,
  SwapOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  TruckOutlined,
  UnorderedListOutlined,
  UserOutlined,
} from '@ant-design/icons'
import type { Book } from '../../lib/types'
import { price } from '../catalog/book-list'
import { StorefrontBookCard } from './book-card'

const PREVIEW_SLIDES = [
  { id: 'front', label: 'Bìa trước', subtitle: 'Ấn bản chính thức' },
  { id: 'back', label: 'Bìa sau', subtitle: 'Tóm tắt & mã lưu chiểu' },
  { id: 'toc', label: 'Mục lục', subtitle: 'Cấu trúc 8 chương học phần' },
  { id: 'sample', label: 'Trang đọc thử', subtitle: 'Trích đoạn chương 1' },
  { id: 'diagram', label: 'Sơ đồ', subtitle: 'Minh họa thuật toán' },
] as const

const CHAPTERS = [
  {
    code: 'CHƯƠNG 01',
    pages: 'Trang 01 - 48',
    title: 'Tổng quan & Phân tích Độ phức tạp Thuật toán',
    desc: 'Định lý Thợ (Master Theorem), phân tích độ phức tạp tiệm cận, phương pháp thế và cây đệ quy.',
    extra: '12 bài tập thực hành + Bộ câu hỏi trắc nghiệm lý thuyết',
  },
  {
    code: 'CHƯƠNG 02',
    pages: 'Trang 49 - 96',
    title: 'Cấu trúc Cây Cân bằng & Tổ chức Dữ liệu',
    desc: 'Các phép xoay cây, chèn và xóa nút Red-Black Tree, cấu trúc B-Tree, B+ Tree tối ưu truy vấn.',
    extra: 'Đồ án mẫu: Hiện thực bộ nhớ đệm B-Tree chuẩn hóa',
  },
  {
    code: 'CHƯƠNG 03',
    pages: 'Trang 97 - 152',
    title: 'Cấu trúc Dữ liệu Đoạn & Điểm: Segment Tree & BIT',
    desc: 'Truy vấn khoảng đa chiều, kỹ thuật Lazy Propagation, Interval Tree và bài toán ứng dụng.',
    extra: 'Bộ kiểm thử tự động: 15 Test cases chuẩn hóa',
  },
  {
    code: 'CHƯƠNG 04',
    pages: 'Trang 153 - 210',
    title: 'Thuật toán Đồ thị Nâng cao & Luồng Cực đại',
    desc: 'Thuật toán Edmonds-Karp, Dinic, lát cắt cực tiểu (Min-Cut), ghép cặp cực đại trên đồ thị hai phía.',
    extra: 'Ứng dụng thực tế: Tối ưu mạng phân phối và hạ tầng',
  },
  {
    code: 'CHƯƠNG 05',
    pages: 'Trang 211 - 264',
    title: 'Quy hoạch Động Chuyên sâu & Tối ưu hóa',
    desc: 'Kỹ thuật Bitmask, chia để trị cho quy hoạch động, quy hoạch động trên cây và đồ thị có hướng.',
    extra: '8 bài tập nâng cao chuẩn đề cương học phần',
  },
  {
    code: 'CHƯƠNG 06',
    pages: 'Trang 265 - 320',
    title: 'Thuật toán Xử lý Chuỗi & Đối sánh Mẫu',
    desc: 'Suffix Automaton, Mảng Hậu tố (Suffix Array), thuật toán KMP mở rộng và cấu trúc Aho-Corasick.',
    extra: 'Ví dụ mã nguồn đối sánh đa chuỗi thực tế',
  },
  {
    code: 'CHƯƠNG 07',
    pages: 'Trang 321 - 378',
    title: 'Thuật toán Xấp xỉ & Bài toán NP-Đầy đủ',
    desc: 'Quy dẫn đa thức, lớp bài toán P, NP, NP-Complete, chiến lược xấp xỉ cho TSP và Vertex Cover.',
    extra: 'Mô phỏng Heuristic tối ưu lộ trình',
  },
  {
    code: 'CHƯƠNG 08',
    pages: 'Trang 379 - 428',
    title: 'Cấu trúc Dữ liệu Xác suất & Ứng dụng Thực tiễn',
    desc: 'Skip List, bảng băm cuckoo, bộ lọc Bloom (Bloom Filter) và đếm phần tử xấp xỉ HyperLogLog.',
    extra: 'Case study tối ưu truy vấn trong hệ thống phân tán',
  },
]

const REVIEWS = [
  {
    author: 'Lê Hoàng Nam',
    meta: 'Mã SV: 22022814 (K67 CLC)',
    badge: 'Đã mua Bản in',
    badgeColor: '#00423d',
    time: '3 ngày trước',
    content:
      'Giáo trình trình bày rất rõ ràng, mạch lạc, các ví dụ minh họa và bài tập cuối chương bám sát đề cương học phần. Chất lượng giấy in chống lóa đọc lâu không mỏi mắt.',
  },
  {
    author: 'ThS. Đặng Tuấn Vũ',
    meta: 'Giảng viên / Trợ giảng học phần',
    badge: 'Giảng viên xác thực',
    badgeColor: '#00254a',
    time: '1 tuần trước',
    content:
      'Nội dung được cập nhật đầy đủ các kiến thức thực tiễn và bài tập lab, rất phù hợp làm tài liệu học tập chính thức cho sinh viên trong học kỳ.',
  },
]

interface ProductDetailPageProps {
  book: Book
  relatedBooks: Book[]
}

export function ProductDetailPage({
  book,
  relatedBooks,
}: ProductDetailPageProps) {
  const { message } = App.useApp()
  const [activeSlide, setActiveSlide] = useState<string>('front')
  const [quantity, setQuantity] = useState<number>(1)

  const currentSlide =
    PREVIEW_SLIDES.find((s) => s.id === activeSlide) ?? PREVIEW_SLIDES[0]

  const handleAddToCart = () => {
    message.info(
      `Chức năng giỏ hàng đang được phát triển (${quantity} cuốn "${book.title}").`,
    )
  }

  const handleBuyNow = () => {
    message.info(
      `Chức năng đặt mua đang được phát triển (${quantity} cuốn "${book.title}").`,
    )
  }

  return (
    <main className="w-full bg-[#f9f9ff] min-h-[calc(100vh-280px)]">
      {/* Breadcrumb Bar */}
      <section className="w-full bg-[#f1f3ff] border-b border-[#e9edff]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-2.5">
          <Breadcrumb
            className="text-xs"
            items={[
              {
                title: (
                  <Link
                    to="/"
                    className="inline-flex items-center gap-1 text-[#43474f] hover:text-[#0051d5] no-underline"
                  >
                    <HomeOutlined />
                    <span>Trang chủ</span>
                  </Link>
                ),
              },
              {
                title: (
                  <Link
                    to="/products"
                    className="text-[#43474f] hover:text-[#0051d5] no-underline"
                  >
                    Ấn phẩm &amp; Giáo trình
                  </Link>
                ),
              },
              {
                title: (
                  <span className="text-[#00254a] font-semibold">
                    {book.title}
                  </span>
                ),
              },
            ]}
          />
        </div>
      </section>

      {/* Main Product Detail Canvas */}
      <section className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 py-6 lg:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* LEFT COLUMN: Cover Gallery & Identification (5 cols) */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div className="relative bg-white rounded-xl p-6 shadow-xs border border-[#e9edff] flex flex-col items-center">
              <div className="w-full flex items-center justify-between gap-2 mb-4">
                <Tag
                  color="#00254a"
                  icon={<BookOutlined />}
                  className="m-0 rounded-full px-3 py-0.5 text-xs font-medium border-0"
                >
                  Giáo trình bắt buộc
                </Tag>
                <Tag
                  bordered={false}
                  icon={<SafetyCertificateOutlined />}
                  className="m-0 rounded-full bg-[#d9e2fc] text-[#00254a] text-[11px] font-medium px-2.5 py-0.5"
                >
                  Chuẩn ABET / CDIO
                </Tag>
              </div>

              {/* 3:4 Academic Book Cover Showcase */}
              <div className="relative w-64 sm:w-72 aspect-[3/4] rounded-lg overflow-hidden shadow-xl bg-gradient-to-br from-[#00254a] via-[#173b65] to-[#0a1d37] p-5 flex flex-col justify-between text-white">
                <div className="flex items-center justify-between text-[10px] uppercase tracking-widest text-[#a8c8fa]">
                  <span>UNIBOOK PRESS</span>
                  <span>{currentSlide.label}</span>
                </div>

                <div className="border border-[#a8c8fa]/35 rounded-lg p-4 bg-white/5 backdrop-blur-xs">
                  <span className="text-[10px] uppercase tracking-wider text-[#dbe1ff] block mb-1.5">
                    {currentSlide.subtitle}
                  </span>
                  <div className="text-xl font-bold text-white leading-snug">
                    {book.title}
                  </div>
                  <div className="text-xs text-[#a8c8fa] mt-2">
                    {book.author || 'Hội đồng biên soạn'}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[10px] text-white/70 uppercase tracking-wider">
                  <span>NXB Đại học Quốc gia</span>
                  <span>Mã #{book.id}</span>
                </div>
              </div>

              {/* Action Tool Strip */}
              <div className="w-full grid grid-cols-2 gap-2.5 mt-6">
                <Button
                  size="large"
                  icon={<ReadOutlined />}
                  onClick={() =>
                    message.info(
                      'Tính năng đọc thử 20 trang đang được cập nhật.',
                    )
                  }
                  className="bg-[#e1e8ff] text-[#00254a] border-0 font-medium hover:bg-[#d9e2fc]"
                >
                  Đọc thử 20 trang
                </Button>
                <Button
                  size="large"
                  icon={<DownloadOutlined className="text-[#0051d5]" />}
                  onClick={() =>
                    message.info('Tệp đề cương môn học đang được cập nhật.')
                  }
                  className="bg-[#f1f3ff] text-[#121b2e] border-0 font-medium hover:bg-[#e9edff]"
                >
                  Tải đề cương môn
                </Button>
              </div>

              {/* Thumbnails Row */}
              <div className="w-full mt-5 pt-4 border-t border-[#f1f3ff]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] text-[#43474f] font-medium uppercase tracking-wider">
                    Hình ảnh chi tiết &amp; sơ đồ
                  </span>
                  <span className="text-[11px] text-[#0051d5] font-medium">
                    5 bản xem trước
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {PREVIEW_SLIDES.map((slide) => {
                    const active = slide.id === activeSlide
                    return (
                      <button
                        key={slide.id}
                        type="button"
                        onClick={() => setActiveSlide(slide.id)}
                        className={
                          active
                            ? 'aspect-[3/4] rounded-md p-1.5 bg-[#00254a] text-white border-2 border-[#0051d5] flex flex-col justify-center items-center text-center cursor-pointer transition-all'
                            : 'aspect-[3/4] rounded-md p-1.5 bg-[#f1f3ff] text-[#00254a] border border-[#e9edff] opacity-80 hover:opacity-100 flex flex-col justify-center items-center text-center cursor-pointer transition-all'
                        }
                      >
                        <BookOutlined className="text-sm mb-1" />
                        <span className="text-[10px] font-medium leading-tight">
                          {slide.label}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Academic Identification Card */}
            <div className="bg-white rounded-xl p-4 shadow-xs border border-[#e9edff]">
              <div className="flex items-center gap-2 mb-3">
                <SafetyCertificateOutlined className="text-[#0051d5] text-lg" />
                <span className="text-base font-semibold text-[#00254a]">
                  Chỉ số Định danh Học thuật
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs text-[#43474f]">
                <div>
                  <span className="block text-[#73777f]">Mã định danh:</span>
                  <span className="font-semibold text-[#121b2e]">
                    UNIBOOK-{book.id.padStart(4, '0')}
                  </span>
                </div>
                <div>
                  <span className="block text-[#73777f]">Đường dẫn mẫu:</span>
                  <span className="font-semibold text-[#121b2e] break-all">
                    {book.slug}
                  </span>
                </div>
                <div>
                  <span className="block text-[#73777f]">
                    Đơn vị thẩm định:
                  </span>
                  <span className="font-medium text-[#121b2e]">
                    HĐKH Đại học Quốc gia
                  </span>
                </div>
                <div>
                  <span className="block text-[#73777f]">Chuẩn thư viện:</span>
                  <span className="font-medium text-[#121b2e]">
                    MARC21 / DDC Chuẩn hóa
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Metadata, Print Edition & Purchase Actions (7 cols) */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            <div className="bg-white rounded-xl p-6 shadow-xs border border-[#e9edff]">
              {/* Top Tags */}
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <Tag
                  bordered={false}
                  className="m-0 rounded-full bg-[#9cf2e8] text-[#00201d] text-xs font-medium px-2.5 py-0.5"
                >
                  Giáo trình chính thức HK2 (2024 - 2025)
                </Tag>
                <Tag
                  bordered={false}
                  className="m-0 rounded-full bg-[#e1e8ff] text-[#00254a] text-xs font-medium px-2.5 py-0.5"
                >
                  Ấn phẩm #{book.id}
                </Tag>
                <Tag
                  bordered={false}
                  className="m-0 rounded-full bg-[#f1f3ff] text-[#43474f] text-xs px-2.5 py-0.5"
                >
                  Bản in chính quy
                </Tag>
              </div>

              {/* Title & Subtitle */}
              <h1 className="text-2xl sm:text-4xl font-bold text-[#00254a] tracking-tight leading-snug m-0 mb-2">
                {book.title}
              </h1>
              {book.description && (
                <p className="text-sm text-[#43474f] italic leading-relaxed mt-0 mb-4">
                  {book.description}
                </p>
              )}

              {/* Author & Publisher Cluster */}
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 py-2.5 mb-3 text-[13px] text-[#43474f] border-y border-[#f1f3ff]">
                <span className="inline-flex items-center gap-1.5">
                  <UserOutlined className="text-[#73777f]" />
                  <span>
                    Tác giả:{' '}
                    <strong className="text-[#121b2e]">
                      {book.author || 'Đang cập nhật'}
                    </strong>
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <BankOutlined className="text-[#73777f]" />
                  <span>
                    NXB:{' '}
                    <span className="text-[#121b2e]">Đại học Quốc gia</span>
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CalendarOutlined className="text-[#73777f]" />
                  <span>
                    Năm xuất bản: <span className="text-[#121b2e]">2024</span>
                  </span>
                </span>
              </div>

              {/* Rating & Circulation Telemetry */}
              <div className="flex flex-wrap items-center gap-4 py-2.5 px-3.5 bg-[#f1f3ff] rounded-lg mb-6">
                <div className="flex items-center gap-2">
                  <Rate
                    disabled
                    allowHalf
                    defaultValue={4.9}
                    className="text-sm"
                  />
                  <span className="text-sm font-bold text-[#00254a]">4.9</span>
                  <span className="text-xs text-[#43474f]">
                    (1,248 lượt đánh giá học thuật)
                  </span>
                </div>
                <div className="h-4 w-px bg-[#c3c6d0] hidden sm:block" />
                <span className="inline-flex items-center gap-1.5 text-[13px] text-[#43474f]">
                  <TruckOutlined className="text-[#0051d5]" />
                  <span>
                    Đã phát hành:{' '}
                    <strong className="text-[#00254a]">4,850+ bản</strong>
                  </span>
                </span>
              </div>

              {/* Edition Selector: Print Edition ONLY (no digital / combo at this stage) */}
              <div className="space-y-2.5 mb-6">
                <div className="flex items-center justify-between">
                  <span className="text-base font-semibold text-[#00254a]">
                    Phiên Bản Phát Hành
                  </span>
                  <span className="text-xs text-[#43474f]">
                    Chỉ áp dụng bản in giấy trong giai đoạn hiện tại
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-white border-2 border-[#0051d5] shadow-xs flex items-start gap-3">
                  <Radio checked className="mt-1" />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-semibold text-[#00254a]">
                          Bản in truyền thống
                        </span>
                        <Tag
                          bordered={false}
                          className="m-0 bg-[#e9edff] text-[#0051d5] text-[11px] font-medium"
                        >
                          Bìa mềm cao cấp
                        </Tag>
                      </div>
                      <span className="text-2xl font-bold text-[#00254a]">
                        {price(book.price)}
                      </span>
                    </div>
                    <p className="text-[13px] text-[#43474f] mt-1.5 mb-2 leading-relaxed">
                      Giấy in Bãi Bằng 80gsm chống lóa, bìa bọc bóng dập nổi,
                      đóng gáy keo nhiệt PUR bền đẹp phục vụ học tập và ôn thi.
                    </p>
                    <div className="inline-flex items-center gap-2 text-xs text-teal-700 font-medium">
                      <span className="w-2 h-2 rounded-full bg-teal-600" />
                      <span>
                        Sẵn sàng phát hành tại hệ thống Kho &amp; Hiệu sách
                        UniBook
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Delivery & Policy Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-[#f1f3ff] rounded-lg mb-6">
                <div className="flex items-center gap-2.5">
                  <ThunderboltOutlined className="text-[#0051d5] text-lg shrink-0" />
                  <div>
                    <strong className="block text-xs font-semibold text-[#121b2e]">
                      Giao nhanh 2h
                    </strong>
                    <span className="text-[11px] text-[#43474f]">
                      Ký túc xá &amp; Giảng đường
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <SwapOutlined className="text-[#0051d5] text-lg shrink-0" />
                  <div>
                    <strong className="block text-xs font-semibold text-[#121b2e]">
                      Đổi trả 7 ngày
                    </strong>
                    <span className="text-[11px] text-[#43474f]">
                      Lỗi in ấn kỹ thuật
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <BookOutlined className="text-[#0051d5] text-lg shrink-0" />
                  <div>
                    <strong className="block text-xs font-semibold text-[#121b2e]">
                      Chuẩn đề cương
                    </strong>
                    <span className="text-[11px] text-[#43474f]">
                      Thẩm định bởi Khoa/Viện
                    </span>
                  </div>
                </div>
              </div>

              {/* Quantity Picker & Action Buttons */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                <div className="flex items-center justify-between bg-[#f1f3ff] rounded-lg p-1 gap-1 shrink-0">
                  <Button
                    type="text"
                    aria-label="Giảm số lượng"
                    icon={<MinusOutlined />}
                    disabled={quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  />
                  <InputNumber
                    min={1}
                    max={50}
                    controls={false}
                    value={quantity}
                    onChange={(val) => setQuantity(val ?? 1)}
                    className="w-14 text-center font-bold"
                  />
                  <Button
                    type="text"
                    aria-label="Tăng số lượng"
                    icon={<PlusOutlined />}
                    disabled={quantity >= 50}
                    onClick={() => setQuantity((q) => Math.min(50, q + 1))}
                  />
                </div>

                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Button
                    size="large"
                    icon={<ShoppingCartOutlined />}
                    onClick={handleAddToCart}
                    className="h-11 font-semibold text-[#00254a] border-[#d9e2fc] hover:bg-[#e9edff]"
                  >
                    Thêm vào giỏ
                  </Button>
                  <Button
                    type="primary"
                    size="large"
                    icon={<ShoppingOutlined />}
                    onClick={handleBuyNow}
                    className="h-11 font-bold"
                  >
                    Mua ngay
                  </Button>
                </div>
              </div>

              {/* Subsidy & Bulk Order Actions */}
              <div className="mt-5 pt-4 border-t border-[#f1f3ff] flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="link"
                  size="small"
                  icon={<HeartOutlined />}
                  onClick={() =>
                    message.info(
                      'Chương trình trợ giá sinh viên chính sách sẽ mở đăng ký đầu học kỳ.',
                    )
                  }
                  className="p-0 text-xs font-medium"
                >
                  Đăng ký cấp giáo trình trợ giá cho Sinh viên diện Chính sách
                </Button>
                <Button
                  type="link"
                  size="small"
                  icon={<TeamOutlined />}
                  onClick={() =>
                    message.info(
                      'Liên hệ Hotline 1900 6886 (Nhánh 2) để đặt mua số lượng lớn cho lớp.',
                    )
                  }
                  className="p-0 text-xs font-medium text-[#00254a]"
                >
                  Đặt mua số lượng lớn cho Lớp môn học (Chiết khấu tới 25%)
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Scholarly Tabs Section */}
      <section className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 py-4">
        <div className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#e9edff]">
          <Tabs
            defaultActiveKey="contents"
            items={[
              {
                key: 'contents',
                label: (
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <UnorderedListOutlined />
                    Mục lục &amp; Nội dung đào tạo (8 Chương)
                  </span>
                ),
                children: (
                  <div className="space-y-4 pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-bold text-[#00254a] m-0">
                          Khung Đào tạo Chi tiết — {book.title}
                        </h3>
                        <p className="text-[13px] text-[#43474f] mt-0.5 mb-0">
                          Giáo trình chuẩn hóa theo chuẩn đầu ra CDIO — Cập nhật
                          đề cương học phần
                        </p>
                      </div>
                      <Button
                        type="link"
                        icon={<DownloadOutlined />}
                        onClick={() =>
                          message.info(
                            'Mục lục PDF mở rộng đang được cập nhật.',
                          )
                        }
                        className="font-semibold px-0"
                      >
                        Tải mục lục mở rộng (PDF)
                      </Button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {CHAPTERS.map((ch) => (
                        <div
                          key={ch.code}
                          className="p-4 rounded-lg bg-[#f1f3ff] border border-[#e9edff]"
                        >
                          <div className="flex items-center justify-between mb-2">
                            <Tag
                              color="#00254a"
                              className="m-0 font-bold text-[11px] border-0"
                            >
                              {ch.code}
                            </Tag>
                            <span className="text-[11px] text-[#43474f]">
                              {ch.pages}
                            </span>
                          </div>
                          <h4 className="text-sm font-semibold text-[#00254a] mt-0 mb-1">
                            {ch.title}
                          </h4>
                          <p className="text-[13px] text-[#43474f] mt-0 mb-2 leading-relaxed">
                            {ch.desc}
                          </p>
                          <div className="inline-flex items-center gap-1.5 text-xs text-[#0051d5]">
                            <CodeOutlined />
                            <span>{ch.extra}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ),
              },
              {
                key: 'specifications',
                label: (
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <FileTextOutlined />
                    Thông số xuất bản &amp; Đề cương môn học
                  </span>
                ),
                children: (
                  <div className="pt-2 space-y-4">
                    <h3 className="text-lg font-bold text-[#00254a] m-0">
                      Quy Cách Ấn Phẩm &amp; Thông Tin Học Thuật
                    </h3>
                    <Descriptions
                      bordered
                      size="small"
                      column={{ xs: 1, md: 2 }}
                      items={[
                        {
                          key: 'title',
                          label: 'Tên ấn phẩm',
                          children: book.title,
                        },
                        {
                          key: 'author',
                          label: 'Tác giả / Nhóm biên soạn',
                          children: book.author || 'Đang cập nhật',
                        },
                        {
                          key: 'pages',
                          label: 'Số trang tiêu chuẩn',
                          children: '428 trang',
                        },
                        {
                          key: 'size',
                          label: 'Khổ sách tiêu chuẩn',
                          children: '19 × 27 cm (Khổ sách chuyên ngành)',
                        },
                        {
                          key: 'binding',
                          label: 'Hình thức đóng cuốn',
                          children: 'Bìa mềm dán gáy keo nhiệt PUR cao cấp',
                        },
                        {
                          key: 'language',
                          label: 'Ngôn ngữ',
                          children: 'Tiếng Việt (Kèm thuật ngữ đối chiếu)',
                        },
                        {
                          key: 'publisher',
                          label: 'Đơn vị phát hành',
                          children: 'Nhà xuất bản Đại học Quốc gia',
                        },
                        {
                          key: 'price',
                          label: 'Giá phát hành bản in',
                          children: (
                            <strong className="text-[#00254a]">
                              {price(book.price)}
                            </strong>
                          ),
                        },
                      ]}
                    />
                  </div>
                ),
              },
              {
                key: 'reviews',
                label: (
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <StarOutlined />
                    Đánh giá học thuật (1,248)
                  </span>
                ),
                children: (
                  <div className="space-y-4 pt-2">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center bg-[#f1f3ff] p-5 rounded-xl">
                      <div className="md:col-span-4 text-center">
                        <div className="text-4xl font-bold text-[#00254a]">
                          4.9
                        </div>
                        <Rate
                          disabled
                          allowHalf
                          defaultValue={4.9}
                          className="my-1"
                        />
                        <div className="text-xs text-[#43474f]">
                          Dựa trên 1,248 lượt xác thực sinh viên
                        </div>
                      </div>
                      <div className="md:col-span-8 space-y-2">
                        {[
                          { label: '5 sao', percent: 91 },
                          { label: '4 sao', percent: 7 },
                          { label: '3 sao', percent: 2 },
                        ].map((row) => (
                          <div
                            key={row.label}
                            className="flex items-center gap-3 text-xs text-[#43474f]"
                          >
                            <span className="w-10 shrink-0">{row.label}</span>
                            <Progress
                              percent={row.percent}
                              showInfo={false}
                              size="small"
                              strokeColor="#0051d5"
                              trailColor="#d9e2fc"
                              className="flex-1 m-0"
                            />
                            <span className="w-9 text-right shrink-0">
                              {row.percent}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-3">
                      {REVIEWS.map((rv) => (
                        <div
                          key={rv.author}
                          className="p-4 rounded-lg bg-[#f1f3ff] border border-[#e9edff]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-[#00254a]">
                                {rv.author}
                              </span>
                              <span className="text-xs text-[#43474f]">
                                • {rv.meta}
                              </span>
                              <Tag
                                color={rv.badgeColor}
                                className="m-0 rounded-full text-[11px] border-0"
                              >
                                {rv.badge}
                              </Tag>
                            </div>
                            <span className="text-xs text-[#73777f]">
                              {rv.time}
                            </span>
                          </div>
                          <p className="text-sm text-[#121b2e] m-0 leading-relaxed">
                            {rv.content}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ),
              },
              {
                key: 'copyright',
                label: (
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <SafetyCertificateOutlined />
                    Bản quyền &amp; Quy định xuất bản
                  </span>
                ),
                children: (
                  <div className="space-y-3 pt-2">
                    <h3 className="text-lg font-bold text-[#00254a] m-0">
                      Chính Sách Sở Hữu Trí Tuệ &amp; Xuất Bản Giáo Trình
                    </h3>
                    <p className="text-sm text-[#43474f] leading-relaxed m-0">
                      Toàn bộ nội dung, sơ đồ minh họa và hệ thống bài tập trong
                      giáo trình thuộc quyền sở hữu trí tuệ của Nhà xuất bản Đại
                      học Quốc gia và nhóm tác giả.
                    </p>
                    <ul className="list-disc pl-5 space-y-2 text-[13px] text-[#121b2e] m-0">
                      <li>
                        Mỗi bản in chính quy đều có tem chống giả và mã lưu
                        chiểu xác thực nguồn gốc xuất bản.
                      </li>
                      <li>
                        Hỗ trợ đổi mới miễn phí trong vòng{' '}
                        <strong>07 ngày</strong> nếu phát hiện lỗi in ấn, thiếu
                        trang hoặc bung gáy.
                      </li>
                      <li>
                        Nghiêm cấm sao chụp, in lậu hoặc phát tán nội dung trái
                        phép dưới mọi hình thức theo Quy chế Đào tạo.
                      </li>
                    </ul>
                    <div className="pt-2 inline-flex items-center gap-2 text-xs text-[#0051d5] font-medium">
                      <CheckCircleFilled />
                      <span>Ấn phẩm đạt chuẩn kiểm định học liệu ĐHQG</span>
                    </div>
                  </div>
                ),
              },
            ]}
          />
        </div>
      </section>

      {/* Related Books Section */}
      {relatedBooks.length > 0 && (
        <section className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 py-8">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
            <div>
              <h2 className="text-2xl font-bold text-[#00254a] tracking-tight m-0">
                Tài Liệu &amp; Giáo Trình Cùng Chương Trình Đào Tạo
              </h2>
              <p className="text-[13px] text-[#43474f] mt-1 mb-0">
                Các học liệu khác hiện có trên hệ thống UniBook
              </p>
            </div>
            <Link
              to="/products"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0051d5] hover:text-[#316bf3] no-underline"
            >
              <span>Xem tất cả học liệu</span>
              <ArrowRightOutlined />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {relatedBooks.map((item, idx) => (
              <StorefrontBookCard key={item.id} book={item} index={idx + 1} />
            ))}
          </div>
        </section>
      )}
    </main>
  )
}
