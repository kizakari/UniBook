import { useMemo, useState, type FormEvent } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowRightOutlined,
  BankOutlined,
  CodeOutlined,
  EnvironmentOutlined,
  ExperimentOutlined,
  FileSearchOutlined,
  GlobalOutlined,
  LineChartOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  ToolOutlined,
} from '@ant-design/icons'
import type { Book } from '../../lib/types'
import { price } from '../catalog/book-list'
import { LogoMark, STORE } from './art'

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()

/** Ô tìm sách nổi lên mép dưới hero; lọc danh sách nổi bật ngay trên trang. */
export function SearchBar({ onSearch }: { onSearch: (q: string) => void }) {
  const [value, setValue] = useState('')
  function submit(e: FormEvent) {
    e.preventDefault()
    onSearch(value)
    document.getElementById('noi-bat')?.scrollIntoView({ behavior: 'smooth' })
  }
  return (
    <div className="relative z-30 mx-auto -mt-10 max-w-[1080px] px-5">
      <form
        role="search"
        onSubmit={submit}
        className="flex flex-col gap-3 rounded-2xl bg-white p-3 shadow-[0_18px_50px_rgba(15,59,87,0.16)] sm:flex-row"
      >
        <label className="flex flex-1 items-center gap-3 rounded-xl bg-[#F8FAFC] px-4">
          <SearchOutlined className="text-lg text-[#1B75A6]" />
          <span className="sr-only">Tìm sách</span>
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Tìm theo tên sách hoặc tác giả…"
            className="h-12 w-full bg-transparent text-[15px] text-[#0F172A] outline-none placeholder:text-[#64748B]"
          />
        </label>
        <button
          type="submit"
          className="h-12 rounded-xl bg-[#F59E0B] px-7 font-semibold text-[#0F172A] transition hover:bg-[#FBB13C]"
        >
          Tìm sách
        </button>
      </form>
    </div>
  )
}

function SectionTitle({
  eyebrow,
  title,
  action,
}: {
  eyebrow: string
  title: string
  action?: React.ReactNode
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-[13px] font-bold uppercase tracking-[0.18em] text-[#1B75A6]">
          {eyebrow}
        </p>
        <h2 className="mt-2 font-['Anton'] text-[clamp(2rem,4vw,3rem)] uppercase leading-[1.2] text-[#0F172A]">
          {title}
        </h2>
      </div>
      {action}
    </div>
  )
}

const FACULTIES = [
  { name: 'Công nghệ thông tin', icon: <CodeOutlined /> },
  { name: 'Kinh tế', icon: <LineChartOutlined /> },
  { name: 'Kỹ thuật', icon: <ToolOutlined /> },
  { name: 'Khoa học cơ bản', icon: <ExperimentOutlined /> },
  { name: 'Ngoại ngữ', icon: <GlobalOutlined /> },
  { name: 'Luật', icon: <BankOutlined /> },
]

export function Faculties() {
  return (
    <section
      id="khoa"
      className="mx-auto max-w-[1280px] scroll-mt-6 px-5 pt-20 md:px-10"
    >
      <SectionTitle eyebrow="Tìm theo khoa" title="Giáo trình cho từng ngành" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {FACULTIES.map((f) => (
          <Link
            key={f.name}
            to="/products"
            className="group rounded-2xl border border-[#E2E8F0] bg-white p-5 transition hover:-translate-y-1 hover:border-[#329DD2] hover:shadow-[0_14px_30px_rgba(50,157,210,0.16)]"
          >
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-[#329DD2]/10 text-xl text-[#1B75A6] transition group-hover:bg-[#329DD2] group-hover:text-white">
              {f.icon}
            </span>
            <span className="mt-4 block font-semibold text-[#0F172A]">
              {f.name}
            </span>
            <span className="mt-1 inline-flex items-center gap-1 text-sm text-[#64748B] group-hover:text-[#1B75A6]">
              Xem sách <ArrowRightOutlined className="text-xs" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}

const COVERS = [
  { bg: STORE.primary, fg: '#FFFFFF', band: STORE.accent },
  { bg: STORE.navy, fg: '#FFFFFF', band: STORE.primary },
  { bg: STORE.accent, fg: STORE.ink, band: STORE.navy },
  { bg: '#FFFFFF', fg: STORE.ink, band: STORE.primary },
]

/** Bìa sách dựng bằng CSS (dữ liệu chưa có ảnh bìa). */
function Cover({ book, i }: { book: Book; i: number }) {
  const c = COVERS[i % COVERS.length]!
  return (
    <div
      className="relative aspect-[3/4] overflow-hidden rounded-lg shadow-[0_16px_30px_rgba(15,59,87,0.18)] ring-1 ring-black/5"
      style={{ background: c.bg, color: c.fg }}
    >
      <span className="absolute inset-y-0 left-0 w-3 bg-black/15" />
      <span
        className="absolute inset-x-0 top-[3.1rem] h-1.5"
        style={{ background: c.band }}
      />
      <div className="relative flex h-full flex-col justify-between p-5 pl-7">
        <span className="text-[11px] font-bold uppercase tracking-[0.2em] opacity-80">
          UniBook
        </span>
        <span className="font-['Anton'] text-[clamp(1.3rem,2.2vw,1.7rem)] uppercase leading-[1.28]">
          {book.title}
        </span>
        <span className="text-xs font-medium opacity-80">{book.author}</span>
      </div>
    </div>
  )
}

export function FeaturedBooks({
  books,
  query,
  onClear,
}: {
  books: Book[]
  query: string
  onClear: () => void
}) {
  const shown = useMemo(() => {
    const q = fold(query)
    return q
      ? books.filter((b) => fold(`${b.title} ${b.author}`).includes(q))
      : books.slice(0, 8)
  }, [books, query])

  return (
    <section
      id="noi-bat"
      className="mx-auto max-w-[1280px] scroll-mt-6 px-5 pt-20 md:px-10"
    >
      <SectionTitle
        eyebrow={query ? 'Kết quả tìm kiếm' : 'Được chọn nhiều'}
        title={query ? `“${query.trim()}”` : 'Giáo trình nổi bật'}
        action={
          query ? (
            <button
              type="button"
              onClick={onClear}
              className="font-semibold text-[#1B75A6] hover:underline"
            >
              Xóa tìm kiếm
            </button>
          ) : (
            <Link
              to="/products"
              className="inline-flex items-center gap-2 font-semibold text-[#1B75A6] hover:underline"
            >
              Xem tất cả <ArrowRightOutlined />
            </Link>
          )
        }
      />
      {shown.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-10 text-center text-[#64748B]">
          Không tìm thấy sách phù hợp. Thử tên sách hoặc tác giả khác.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-x-5 gap-y-10 lg:grid-cols-4">
          {shown.map((book) => (
            <article key={book.id} className="group flex flex-col">
              <Link
                to="/products/$slug"
                params={{ slug: book.slug }}
                className="block transition group-hover:-translate-y-1"
              >
                <Cover book={book} i={books.indexOf(book)} />
              </Link>
              <p className="mt-4 text-xs font-semibold uppercase tracking-[0.12em] text-[#1B75A6]">
                Giáo trình đại học
              </p>
              <h3 className="mt-1 line-clamp-2 text-[17px] font-semibold leading-snug text-[#0F172A]">
                <Link
                  to="/products/$slug"
                  params={{ slug: book.slug }}
                  className="hover:text-[#1B75A6]"
                >
                  {book.title}
                </Link>
              </h3>
              <p className="mt-1 text-sm text-[#64748B]">{book.author}</p>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-4">
                <strong className="text-lg text-[#0F172A]">
                  {price(book.price)}
                </strong>
                <Link
                  to="/products/$slug"
                  params={{ slug: book.slug }}
                  className="whitespace-nowrap rounded-md bg-[#F59E0B] px-3.5 py-2 text-sm font-semibold text-[#0F172A] transition hover:bg-[#FBB13C]"
                >
                  Mua ngay
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

const PERKS = [
  {
    icon: <FileSearchOutlined />,
    title: 'Đúng đề cương học phần',
    text: 'Tìm giáo trình theo môn học, khoa và tác giả.',
  },
  {
    icon: <EnvironmentOutlined />,
    title: 'Kho gần từng cơ sở',
    text: 'Lý Thường Kiệt, Dĩ An và Bách Khoa.',
  },
  {
    icon: <SafetyCertificateOutlined />,
    title: 'Sách chính hãng',
    text: 'Nhập trực tiếp từ nhà xuất bản và đối tác.',
  },
]

export function Perks() {
  return (
    <section className="mx-auto max-w-[1280px] px-5 pt-20 md:px-10">
      <div className="grid gap-4 rounded-3xl bg-white p-6 ring-1 ring-[#E2E8F0] md:grid-cols-3 md:p-8">
        {PERKS.map((p) => (
          <div key={p.title} className="flex gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#329DD2] text-xl text-white">
              {p.icon}
            </span>
            <div>
              <p className="font-semibold text-[#0F172A]">{p.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-[#64748B]">
                {p.text}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

export function Promo() {
  return (
    <section
      id="uu-dai"
      className="mx-auto max-w-[1280px] scroll-mt-6 px-5 pt-20 md:px-10"
    >
      <div className="relative overflow-hidden rounded-3xl bg-[#F59E0B] px-6 py-12 md:px-14 md:py-16">
        <div className="pointer-events-none absolute -right-16 -top-16 h-72 w-72 rounded-full bg-white/20" />
        <div className="pointer-events-none absolute -bottom-24 right-40 h-56 w-56 rounded-full border-[16px] border-white/30" />
        <div className="relative max-w-[640px] text-[#0F172A]">
          <p className="text-[13px] font-bold uppercase tracking-[0.2em]">
            Ưu đãi mùa tựu trường
          </p>
          <h2 className="mt-3 font-['Anton'] text-[clamp(2.6rem,6vw,4.8rem)] uppercase leading-[1.14]">
            Đủ sách trước ngày nhập học.
          </h2>
          <p className="mt-4 max-w-[520px] text-lg leading-relaxed">
            Chọn trọn bộ giáo trình theo học kỳ, nhận tại kho gần cơ sở bạn học.
          </p>
          <Link
            to="/products"
            className="mt-7 inline-flex items-center gap-2 rounded-md bg-[#0F172A] px-6 py-3 font-semibold text-white transition hover:bg-[#1E293B]"
          >
            Chuẩn bị giáo trình <ArrowRightOutlined />
          </Link>
        </div>
      </div>
    </section>
  )
}

export function StoreFooter() {
  return (
    <footer className="mt-24 bg-[#0F172A] text-[#CBD5E1]">
      <div className="mx-auto grid max-w-[1280px] gap-10 px-5 py-14 md:grid-cols-[1.4fr_1fr_1fr] md:px-10">
        <div>
          <Link to="/" className="inline-flex items-center gap-3 text-white">
            <LogoMark className="h-8 w-8 text-[#329DD2]" />
            <span className="text-lg font-bold">UniBook</span>
          </Link>
          <p className="mt-4 max-w-[360px] text-sm leading-relaxed">
            Nhà sách giáo trình và tài liệu học thuật cho sinh viên đại học.
          </p>
        </div>
        <div>
          <p className="font-semibold text-white">Mua sắm</p>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li>
              <Link to="/products" className="hover:text-white">
                Tất cả giáo trình
              </Link>
            </li>
            <li>
              <a href="/#khoa" className="hover:text-white">
                Theo khoa
              </a>
            </li>
            <li>
              <a href="/#uu-dai" className="hover:text-white">
                Ưu đãi
              </a>
            </li>
          </ul>
        </div>
        <div>
          <p className="font-semibold text-white">Kho sách</p>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li>Kho Trung tâm Lý Thường Kiệt</li>
            <li>Kho Cơ sở Dĩ An</li>
            <li>Kho Phát hành Bách Khoa</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-5 py-5 text-xs text-[#94A3B8] md:px-10">
          <span>© 2026 UniBook. Dữ liệu minh họa.</span>
          <Link to="/login" className="hover:text-white">
            Đăng nhập quản trị
          </Link>
        </div>
      </div>
    </footer>
  )
}
