import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  App,
  Breadcrumb,
  Button,
  Checkbox,
  Empty,
  Input,
  InputNumber,
  Pagination,
  Radio,
  Segmented,
  Select,
  Tag,
} from 'antd'
import {
  AppstoreOutlined,
  BankOutlined,
  BookOutlined,
  CheckCircleFilled,
  ControlOutlined,
  CustomerServiceOutlined,
  DollarOutlined,
  DownOutlined,
  FilterOutlined,
  HomeOutlined,
  InboxOutlined,
  PrinterOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  TagsOutlined,
  UnorderedListOutlined,
  UpOutlined,
} from '@ant-design/icons'
import type { Book } from '../../lib/types'
import { StorefrontBookCard } from './book-card'

const QUICK_FILTERS = [
  'Tất cả',
  'Giáo trình bắt buộc',
  'Mới xuất bản 2024',
  'Bản số DRM đọc ngay',
  'Sách tham khảo mở rộng',
  'Combo Tiết kiệm 30%',
] as const

const FACULTIES = [
  { value: 'all', label: 'Tất cả khoa viện' },
  { value: 'cntt', label: 'CNTT & Trí tuệ Nhân tạo', count: 52 },
  { value: 'kinh-te', label: 'Kinh tế & Quản trị Kinh doanh', count: 48 },
  { value: 'khtn', label: 'Khoa học Tự nhiên & Ứng dụng', count: 36 },
  { value: 'khxh', label: 'Khoa học Xã hội & Nhân văn', count: 29 },
  { value: 'ky-thuat', label: 'Kỹ thuật & Công nghệ Điện tử', count: 31 },
  { value: 'y-duoc', label: 'Y Dược & Sức khỏe', count: 18 },
]

const PUBLICATION_TYPES = [
  { value: 'textbook', label: 'Giáo trình chính thức', count: 94 },
  { value: 'reference', label: 'Sách tham khảo & Chuyên khảo', count: 182 },
  { value: 'research', label: 'Đề tài & Kỷ yếu nghiên cứu', count: 45 },
  {
    value: 'syllabus',
    label: 'Tuyển tập bài giảng (Syllabus Pack)',
    count: 67,
  },
]

const KEY_SUBJECTS = [
  {
    value: 'ctdl',
    label: 'Lập trình & Cấu trúc DL',
    code: 'INT1008, INT2204',
  },
  { value: 'csdl', label: 'Cơ sở dữ liệu & Quản trị', code: 'INT2211' },
  { value: 'mmt', label: 'Mạng MT & An toàn thông tin', code: 'INT2207' },
  {
    value: 'ai',
    label: 'Trí tuệ nhân tạo & Machine Learning',
    code: 'INT3401',
  },
  { value: 'toan', label: 'Toán rời rạc & ĐSTT', code: 'MAT1092' },
]

const PRICE_PRESETS = [
  { label: 'Dưới 50k', min: 0, max: 50000 },
  { label: '50k - 100k', min: 50000, max: 100000 },
  { label: '100k - 200k', min: 100000, max: 200000 },
  { label: 'Trên 200k', min: 200000, max: null },
] as const

type SortKey = 'newest' | 'title-asc' | 'price-asc' | 'price-desc'

interface ProductsPageProps {
  books: Book[]
  initialQuery?: string
}

export function ProductsPage({ books, initialQuery = '' }: ProductsPageProps) {
  const { message } = App.useApp()

  const [showSidebar, setShowSidebar] = useState(true)
  const [facultiesOpen, setFacultiesOpen] = useState(true)
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [sortBy, setSortBy] = useState<SortKey>('newest')

  const [searchInput, setSearchInput] = useState(initialQuery)
  const [appliedSearch, setAppliedSearch] = useState(initialQuery)

  useEffect(() => {
    setSearchInput(initialQuery)
    setAppliedSearch(initialQuery)
    setPage(1)
  }, [initialQuery])
  const [selectedFaculty, setSelectedFaculty] = useState<string>('all')
  const [quickFilter, setQuickFilter] = useState<string>('Tất cả')

  const [selectedTypes, setSelectedTypes] = useState<string[]>(['textbook'])
  const [selectedFaculties, setSelectedFaculties] = useState<string[]>([])
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([])
  const [selectedFormat, setSelectedFormat] = useState<string>('all')
  const [selectedAvailability, setSelectedAvailability] = useState<string[]>([
    'in-stock',
    'digital',
  ])
  const [minPrice, setMinPrice] = useState<number | null>(null)
  const [maxPrice, setMaxPrice] = useState<number | null>(null)

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(12)
  const [podQuery, setPodQuery] = useState('')

  const filteredBooks = useMemo(() => {
    const q = appliedSearch.trim().toLowerCase()
    const list = books.filter((book) => {
      if (q) {
        const haystack =
          `${book.title} ${book.author} ${book.slug} ${book.description}`.toLowerCase()
        if (!haystack.includes(q)) return false
      }
      if (minPrice !== null && book.price < minPrice) return false
      if (maxPrice !== null && book.price > maxPrice) return false
      return true
    })

    if (sortBy === 'title-asc') {
      return [...list].sort((a, b) => a.title.localeCompare(b.title, 'vi'))
    }
    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => a.price - b.price)
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.price - a.price)
    }
    return list
  }, [books, appliedSearch, minPrice, maxPrice, sortBy])

  const total = filteredBooks.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.min(page, totalPages)
  const pagedBooks = filteredBooks.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  )

  const handleResetFilters = () => {
    setSearchInput('')
    setAppliedSearch('')
    setSelectedFaculty('all')
    setQuickFilter('Tất cả')
    setSelectedTypes(['textbook'])
    setSelectedFaculties([])
    setSelectedSubjects([])
    setSelectedFormat('all')
    setSelectedAvailability(['in-stock', 'digital'])
    setMinPrice(null)
    setMaxPrice(null)
    setPage(1)
  }

  const hasActiveFilters =
    appliedSearch.trim().length > 0 ||
    selectedFaculty !== 'all' ||
    quickFilter !== 'Tất cả' ||
    selectedFaculties.length > 0 ||
    selectedSubjects.length > 0 ||
    selectedFormat !== 'all' ||
    minPrice !== null ||
    maxPrice !== null

  const handlePodSubmit = () => {
    if (!podQuery.trim()) {
      message.warning('Vui lòng nhập mã ISBN hoặc tên học phần cần tìm.')
      return
    }
    message.success(
      `Đã ghi nhận yêu cầu tìm học liệu "${podQuery.trim()}". Thư viện sẽ phản hồi sớm.`,
    )
    setPodQuery('')
  }

  return (
    <main className="w-full bg-[#f9f9ff] min-h-[calc(100vh-280px)]">
      <div className="max-w-[1360px] w-full mx-auto px-4 sm:px-6 pb-10">
        {/* Section 1: Breadcrumb, Headline & Quick Search */}
        <section className="pt-4 pb-6">
          <Breadcrumb
            className="mb-3 text-xs"
            items={[
              {
                title: (
                  <Link
                    to="/"
                    className="inline-flex items-center gap-1 text-[#43474f] hover:text-[#00254a] no-underline"
                  >
                    <HomeOutlined />
                    <span>Trang chủ</span>
                  </Link>
                ),
              },
              { title: 'Ấn phẩm & Giáo trình' },
              {
                title: (
                  <span className="text-[#00254a] font-medium">
                    Danh mục giáo trình
                  </span>
                ),
              },
            ]}
          />

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl sm:text-4xl font-bold text-[#00254a] tracking-tight m-0">
                  Kho Giáo trình &amp; Ấn phẩm Học thuật
                </h1>
                <Tag
                  bordered={false}
                  className="m-0 px-2.5 py-1 bg-[#dbe1ff] text-[#00174b] text-xs font-semibold"
                >
                  Hiển thị {total} / {books.length} ấn phẩm
                </Tag>
              </div>
              <p className="text-sm text-[#43474f] mt-1.5 mb-0">
                Học liệu chuẩn hóa thuộc ĐHQG &amp; các trường đại học thành
                viên – Hỗ trợ bản in chất lượng cao và định dạng số DRM
                UniReader bản quyền.
              </p>
            </div>

            <div className="shrink-0">
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#e9edff] text-[#43474f] text-[11px] font-medium">
                <span className="w-2 h-2 rounded-full bg-[#0051d5]" />
                Cập nhật đề cương HK2: 25/02/2025
              </span>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl shadow-xs border border-[#e9edff] space-y-3">
            <div className="flex flex-col md:flex-row items-stretch gap-2.5">
              <Input
                size="large"
                allowClear
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value)
                  if (!e.target.value) {
                    setAppliedSearch('')
                    setPage(1)
                  }
                }}
                onPressEnter={() => {
                  setAppliedSearch(searchInput)
                  setPage(1)
                }}
                prefix={<SearchOutlined className="text-[#73777f]" />}
                placeholder="Tên giáo trình, mã môn học (VD: INT2204, MAT1092), tác giả, từ khóa chuyên ngành..."
                className="flex-1 bg-[#f1f3ff] border-transparent hover:bg-[#e9edff] focus-within:bg-white"
              />
              <div className="flex items-center gap-2 shrink-0">
                <Select
                  size="large"
                  value={selectedFaculty}
                  onChange={(value) => {
                    setSelectedFaculty(value)
                    setPage(1)
                  }}
                  options={FACULTIES.map((f) => ({
                    value: f.value,
                    label: f.label,
                  }))}
                  className="w-full sm:w-60"
                />
                <Button
                  type="primary"
                  size="large"
                  icon={<ControlOutlined />}
                  onClick={() => {
                    setAppliedSearch(searchInput)
                    setPage(1)
                  }}
                  className="font-semibold px-5"
                >
                  Tìm giáo trình
                </Button>
              </div>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <span className="text-[11px] text-[#73777f] uppercase tracking-wider font-semibold shrink-0">
                Lọc nhanh:
              </span>
              {QUICK_FILTERS.map((label) => {
                const active = quickFilter === label
                return (
                  <Button
                    key={label}
                    size="small"
                    type={active ? 'primary' : 'default'}
                    onClick={() => {
                      setQuickFilter(label)
                      setPage(1)
                    }}
                    className={
                      active
                        ? 'font-medium shrink-0'
                        : 'bg-[#f1f3ff] border-0 text-[#121b2e] hover:bg-[#e9edff] font-medium shrink-0'
                    }
                  >
                    {label}
                  </Button>
                )
              })}
            </div>
          </div>
        </section>

        {/* Section 2: Catalog Toolbar */}
        <div className="bg-white px-4 py-3 rounded-xl shadow-xs border border-[#e9edff] mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              icon={<FilterOutlined />}
              onClick={() => setShowSidebar((v) => !v)}
              className="bg-[#f1f3ff] border-0 text-[#00254a] font-semibold hover:bg-[#e9edff]"
            >
              Ẩn / Hiện Bộ lọc
            </Button>

            <span className="text-[13px] font-semibold text-[#00254a] pl-1 pr-2">
              {total} ấn phẩm phù hợp
            </span>

            {appliedSearch.trim() && (
              <Tag
                closable
                bordered={false}
                onClose={() => {
                  setSearchInput('')
                  setAppliedSearch('')
                  setPage(1)
                }}
                className="m-0 bg-[#e9edff] text-[#00254a] text-xs"
              >
                Từ khóa: {appliedSearch.trim()}
              </Tag>
            )}

            {selectedFaculty !== 'all' && (
              <Tag
                closable
                bordered={false}
                onClose={() => setSelectedFaculty('all')}
                className="m-0 bg-[#e9edff] text-[#00254a] text-xs"
              >
                Khoa:{' '}
                {FACULTIES.find((f) => f.value === selectedFaculty)?.label}
              </Tag>
            )}

            {(minPrice !== null || maxPrice !== null) && (
              <Tag
                closable
                bordered={false}
                onClose={() => {
                  setMinPrice(null)
                  setMaxPrice(null)
                  setPage(1)
                }}
                className="m-0 bg-[#e9edff] text-[#00254a] text-xs"
              >
                Giá: {(minPrice ?? 0).toLocaleString('vi-VN')}đ –{' '}
                {maxPrice !== null
                  ? `${maxPrice.toLocaleString('vi-VN')}đ`
                  : 'Trở lên'}
              </Tag>
            )}

            {hasActiveFilters && (
              <Button
                type="link"
                size="small"
                onClick={handleResetFilters}
                className="px-1 font-medium"
              >
                Xóa tất cả bộ lọc
              </Button>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0 self-end lg:self-center">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#73777f] font-medium">
                Sắp xếp:
              </span>
              <Select<SortKey>
                value={sortBy}
                onChange={(v) => setSortBy(v)}
                className="w-56"
                options={[
                  { value: 'newest', label: 'Mới nhất (Năm học 2024 - 2025)' },
                  { value: 'title-asc', label: 'Tên giáo trình (A → Z)' },
                  { value: 'price-asc', label: 'Giá tăng dần' },
                  { value: 'price-desc', label: 'Giá giảm dần' },
                ]}
              />
            </div>

            <Segmented
              value={viewMode}
              onChange={(val) => setViewMode(val as 'grid' | 'list')}
              options={[
                {
                  value: 'grid',
                  icon: <AppstoreOutlined />,
                  title: 'Lưới 4 cột',
                },
                {
                  value: 'list',
                  icon: <UnorderedListOutlined />,
                  title: 'Dạng danh sách',
                },
              ]}
            />
          </div>
        </div>

        {/* Section 3: Dual Column Catalog Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {showSidebar && (
            <aside className="lg:col-span-3 flex flex-col gap-4">
              {/* Loại ấn phẩm */}
              <div className="bg-white p-4 rounded-xl shadow-xs border border-[#e9edff]">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-[#00254a] flex items-center gap-2 m-0">
                    <TagsOutlined className="text-[#0051d5]" />
                    Loại ấn phẩm
                  </h3>
                  <span className="text-[11px] text-[#73777f]">
                    4 phân loại
                  </span>
                </div>
                <Checkbox.Group
                  value={selectedTypes}
                  onChange={(vals) => setSelectedTypes(vals as string[])}
                  className="flex flex-col gap-2.5 w-full"
                >
                  {PUBLICATION_TYPES.map((item) => (
                    <div
                      key={item.value}
                      className="flex items-center justify-between gap-2 w-full"
                    >
                      <Checkbox value={item.value} className="text-[13px]">
                        {item.label}
                      </Checkbox>
                      <Tag
                        bordered={false}
                        className="m-0 bg-[#e9edff] text-[#43474f] text-[11px]"
                      >
                        {item.count}
                      </Tag>
                    </div>
                  ))}
                </Checkbox.Group>
              </div>

              {/* Khoa & Viện đào tạo */}
              <div className="bg-white p-4 rounded-xl shadow-xs border border-[#e9edff]">
                <button
                  type="button"
                  onClick={() => setFacultiesOpen((v) => !v)}
                  className="w-full flex items-center justify-between mb-2 bg-transparent border-0 p-0 cursor-pointer"
                >
                  <span className="text-sm font-bold text-[#00254a] flex items-center gap-2">
                    <BankOutlined className="text-[#0051d5]" />
                    Khoa &amp; Viện đào tạo
                  </span>
                  {facultiesOpen ? (
                    <UpOutlined className="text-xs text-[#73777f]" />
                  ) : (
                    <DownOutlined className="text-xs text-[#73777f]" />
                  )}
                </button>
                {facultiesOpen && (
                  <Checkbox.Group
                    value={selectedFaculties}
                    onChange={(vals) => setSelectedFaculties(vals as string[])}
                    className="flex flex-col gap-2 w-full mt-2"
                  >
                    {FACULTIES.filter((f) => f.value !== 'all').map((f) => {
                      const active = selectedFaculties.includes(f.value)
                      return (
                        <div
                          key={f.value}
                          className={
                            active
                              ? 'flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[#e9edff]'
                              : 'flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[#f1f3ff]'
                          }
                        >
                          <Checkbox value={f.value} className="text-[13px]">
                            {f.label}
                          </Checkbox>
                          <span
                            className={
                              active
                                ? 'text-[11px] font-bold text-[#0051d5]'
                                : 'text-[11px] text-[#73777f]'
                            }
                          >
                            {f.count}
                          </span>
                        </div>
                      )
                    })}
                  </Checkbox.Group>
                )}
              </div>

              {/* Môn học trọng điểm */}
              <div className="bg-white p-4 rounded-xl shadow-xs border border-[#e9edff]">
                <h3 className="text-sm font-bold text-[#00254a] flex items-center gap-2 mb-3 mt-0">
                  <BookOutlined className="text-[#0051d5]" />
                  Môn học trọng điểm (CNTT)
                </h3>
                <Checkbox.Group
                  value={selectedSubjects}
                  onChange={(vals) => setSelectedSubjects(vals as string[])}
                  className="flex flex-col gap-2.5 w-full"
                >
                  {KEY_SUBJECTS.map((subj) => (
                    <Checkbox
                      key={subj.value}
                      value={subj.value}
                      className="items-start text-[13px]"
                    >
                      <div className="leading-tight">
                        <div>{subj.label}</div>
                        <span className="text-[11px] text-[#73777f]">
                          {subj.code}
                        </span>
                      </div>
                    </Checkbox>
                  ))}
                </Checkbox.Group>
              </div>

              {/* Hình thức ấn phẩm */}
              <div className="bg-white p-4 rounded-xl shadow-xs border border-[#e9edff]">
                <h3 className="text-sm font-bold text-[#00254a] flex items-center gap-2 mb-3 mt-0">
                  <InboxOutlined className="text-[#0051d5]" />
                  Hình thức ấn phẩm
                </h3>
                <Radio.Group
                  value={selectedFormat}
                  onChange={(e) => setSelectedFormat(e.target.value)}
                  className="flex flex-col gap-2.5"
                >
                  <Radio value="all" className="text-[13px]">
                    Tất cả hình thức
                  </Radio>
                  <Radio value="physical" className="text-[13px]">
                    Bản in truyền thống (Bìa mềm/cứng)
                  </Radio>
                  <Radio value="digital" className="text-[13px]">
                    <span className="inline-flex items-center gap-1.5">
                      Bản số UniReader DRM
                      <Tag
                        bordered={false}
                        className="m-0 bg-[#9cf2e8] text-[#00201d] text-[10px] font-semibold"
                      >
                        Đọc ngay
                      </Tag>
                    </span>
                  </Radio>
                  <Radio value="combo" className="text-[13px]">
                    <span className="inline-flex items-center gap-1.5">
                      Combo Bản in + Bản số
                      <Tag
                        bordered={false}
                        className="m-0 bg-[#ffdad6] text-[#93000a] text-[10px] font-bold"
                      >
                        -30%
                      </Tag>
                    </span>
                  </Radio>
                </Radio.Group>
              </div>

              {/* Tình trạng & Sẵn sàng */}
              <div className="bg-white p-4 rounded-xl shadow-xs border border-[#e9edff]">
                <h3 className="text-sm font-bold text-[#00254a] flex items-center gap-2 mb-3 mt-0">
                  <CheckCircleFilled className="text-[#0051d5]" />
                  Tình trạng &amp; Sẵn sàng
                </h3>
                <Checkbox.Group
                  value={selectedAvailability}
                  onChange={(vals) => setSelectedAvailability(vals as string[])}
                  className="flex flex-col gap-2"
                >
                  <Checkbox value="in-stock" className="text-[13px]">
                    Còn hàng tại hiệu sách trường
                  </Checkbox>
                  <Checkbox value="digital" className="text-[13px]">
                    Có bản số tức thì (ePub/PDF DRM)
                  </Checkbox>
                  <Checkbox value="library" className="text-[13px]">
                    Cho mượn tại thư viện trung tâm
                  </Checkbox>
                </Checkbox.Group>
              </div>

              {/* Khoảng giá (VND) */}
              <div className="bg-white p-4 rounded-xl shadow-xs border border-[#e9edff]">
                <h3 className="text-sm font-bold text-[#00254a] flex items-center gap-2 mb-3 mt-0">
                  <DollarOutlined className="text-[#0051d5]" />
                  Khoảng giá (VND)
                </h3>
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <InputNumber
                      min={0}
                      step={10000}
                      value={minPrice}
                      onChange={(val) => {
                        setMinPrice(val)
                        setPage(1)
                      }}
                      placeholder="Từ"
                      className="flex-1"
                    />
                    <span className="text-[#73777f]">–</span>
                    <InputNumber
                      min={0}
                      step={10000}
                      value={maxPrice}
                      onChange={(val) => {
                        setMaxPrice(val)
                        setPage(1)
                      }}
                      placeholder="Đến"
                      className="flex-1"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PRICE_PRESETS.map((preset) => {
                      const active =
                        minPrice === preset.min && maxPrice === preset.max
                      return (
                        <Button
                          key={preset.label}
                          size="small"
                          type={active ? 'primary' : 'default'}
                          onClick={() => {
                            if (active) {
                              setMinPrice(null)
                              setMaxPrice(null)
                            } else {
                              setMinPrice(preset.min)
                              setMaxPrice(preset.max)
                            }
                            setPage(1)
                          }}
                          className={
                            active
                              ? 'text-xs font-semibold'
                              : 'bg-[#f1f3ff] border-0 text-xs text-[#121b2e] hover:bg-[#e9edff]'
                          }
                        >
                          {preset.label}
                        </Button>
                      )
                    })}
                  </div>
                </div>
              </div>

              {/* Sidebar Reset Action */}
              <Button
                size="large"
                block
                icon={<ReloadOutlined />}
                disabled={!hasActiveFilters}
                onClick={handleResetFilters}
                className="bg-[#e9edff] border-0 text-[#00254a] font-semibold hover:bg-[#d9e2fc]"
              >
                Đặt lại bộ lọc
              </Button>

              {/* Chính sách Bản quyền VNU */}
              <div className="bg-[#f1f3ff] p-4 rounded-xl space-y-2 border border-[#e9edff]">
                <div className="flex items-center gap-2 text-[#00254a] font-semibold text-[13px]">
                  <SafetyCertificateOutlined className="text-[#0051d5]" />
                  <span>Chính sách Bản quyền VNU</span>
                </div>
                <p className="text-[11px] text-[#43474f] leading-relaxed m-0">
                  100% giáo trình được bảo vệ bản quyền số MARC21 &amp; cấp
                  chứng nhận phát hành chính quy cho giảng viên, sinh viên toàn
                  hệ thống.
                </p>
              </div>
            </aside>
          )}

          {/* RIGHT COLUMN: Books Grid + Pagination + Print-on-Demand Banner */}
          <section
            className={
              showSidebar
                ? 'lg:col-span-9 flex flex-col gap-6'
                : 'lg:col-span-12 flex flex-col gap-6'
            }
          >
            {pagedBooks.length === 0 ? (
              <div className="bg-white rounded-xl p-12 border border-[#e9edff] text-center">
                <Empty description="Không tìm thấy ấn phẩm phù hợp với bộ lọc hiện tại.">
                  <Button type="primary" onClick={handleResetFilters}>
                    Đặt lại bộ lọc
                  </Button>
                </Empty>
              </div>
            ) : (
              <div
                className={
                  viewMode === 'list'
                    ? 'flex flex-col gap-4'
                    : showSidebar
                      ? 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4'
                      : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4'
                }
              >
                {pagedBooks.map((book, idx) => (
                  <StorefrontBookCard
                    key={book.id}
                    book={book}
                    index={(safePage - 1) * pageSize + idx}
                    viewMode={viewMode}
                  />
                ))}
              </div>
            )}

            {/* Pagination Bar */}
            <div className="bg-white p-4 rounded-xl shadow-xs border border-[#e9edff] flex flex-col sm:flex-row items-center justify-between gap-4">
              <span className="text-[13px] text-[#43474f]">
                Tổng cộng <strong>{total}</strong> kết quả ({totalPages} trang)
              </span>
              <Pagination
                current={safePage}
                pageSize={pageSize}
                total={total}
                showSizeChanger
                pageSizeOptions={['12', '24', '48']}
                onChange={(nextPage, nextPageSize) => {
                  setPage(nextPage)
                  setPageSize(nextPageSize)
                }}
              />
            </div>

            {/* Print-on-Demand Assistance Banner */}
            <div className="relative overflow-hidden bg-[#173b65] text-white rounded-xl p-6 shadow-sm">
              <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-8 space-y-2">
                  <Tag
                    bordered={false}
                    icon={<PrinterOutlined />}
                    className="m-0 px-2.5 py-1 bg-[#0051d5] text-white text-xs font-semibold"
                  >
                    Dịch vụ Học thuật Đặc biệt
                  </Tag>
                  <h3 className="text-xl font-bold text-white m-0 pt-1">
                    Không tìm thấy giáo trình bạn cần trong danh mục?
                  </h3>
                  <p className="text-[13px] text-[#86a6d6] leading-relaxed max-w-2xl m-0">
                    UniBook hỗ trợ sinh viên &amp; giảng viên đặt in ấn phẩm
                    chuyên ngành theo yêu cầu (Print-on-Demand), kết nối trực
                    tiếp kho học liệu Viện Thư viện hoặc số hóa nhanh qua mã môn
                    học.
                  </p>
                  <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-[#86a6d6]">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircleFilled className="text-[#9cf2e8]" />
                      Cấp bản in chính quy trong 24h
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CustomerServiceOutlined className="text-[#9cf2e8]" />
                      Hotline Bộ phận Học liệu: 1900 6886 (Nhánh 2)
                    </span>
                  </div>
                </div>

                <div className="lg:col-span-4 bg-white/10 backdrop-blur-xs p-4 rounded-xl space-y-2.5">
                  <span className="text-xs font-semibold text-white block">
                    Yêu cầu tìm kiếm theo ISBN / Tên học phần
                  </span>
                  <Input
                    value={podQuery}
                    onChange={(e) => setPodQuery(e.target.value)}
                    onPressEnter={handlePodSubmit}
                    placeholder="Nhập mã ISBN hoặc Mã môn..."
                  />
                  <Button
                    type="primary"
                    block
                    onClick={handlePodSubmit}
                    className="font-semibold"
                  >
                    Gửi yêu cầu thư viện
                  </Button>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  )
}
