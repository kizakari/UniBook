import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowRightOutlined,
  LeftOutlined,
  RightOutlined,
} from '@ant-design/icons'
import { BookStackArt, Clouds } from './art'
import { StoreHeader } from './store-header'

const SLIDES = [
  {
    eyebrow: 'Giáo trình chuẩn cho mọi học kỳ',
    title: 'Học hết mình.',
    lead: 'Đủ giáo trình cho cả học kỳ, tìm nhanh theo môn học và tác giả.',
  },
  {
    eyebrow: 'Mỗi ngày một trang sách',
    title: 'Đọc mỗi ngày.',
    lead: 'Sách chuyên ngành và tham khảo cho từng khoa, từng năm học.',
  },
  {
    eyebrow: 'Mùa thi không còn vội',
    title: 'Sẵn sàng thi.',
    lead: 'Tài liệu ôn tập và bài tập bám sát đề cương học phần.',
  },
] as const

/** Hero theo bố cục ảnh mẫu: nền trời xanh, tiêu đề cực lớn, minh họa chồng lên chữ, nút chuyển slide. */
export function Hero() {
  const [index, setIndex] = useState(0)
  const slide = SLIDES[index]!
  const go = (step: number) =>
    setIndex((i) => (i + step + SLIDES.length) % SLIDES.length)

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Giới thiệu UniBook"
      className="relative isolate overflow-hidden bg-gradient-to-b from-[#329DD2] via-[#3FA6D8] to-[#78C3E8] text-white"
    >
      <Clouds className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[46%] w-full" />
      <StoreHeader />

      <div className="relative mx-auto max-w-[1280px] px-5 pb-24 pt-4 md:px-10 md:pb-36 md:pt-8">
        <div key={index} className="hero-in">
          <p className="text-[13px] font-bold uppercase tracking-[0.2em] md:text-base">
            {slide.eyebrow}
          </p>
          <h1 className="relative z-10 mt-2 font-['Anton'] text-[clamp(4rem,13.2vw,12.5rem)] uppercase leading-[1.12] tracking-[0.01em] [text-shadow:0_6px_30px_rgba(11,57,84,0.18)]">
            {slide.title}
          </h1>
        </div>

        <BookStackArt className="pointer-events-none relative z-20 mx-auto -mt-4 w-[78%] max-w-[420px] md:absolute md:right-[1%] md:top-[17%] md:mt-0 md:w-[38%] md:max-w-[520px] lg:right-[4%]" />

        <div className="relative z-30 mt-6 max-w-[520px] md:mt-10">
          <span className="block h-[3px] w-16 rounded bg-white" />
          <p
            key={index}
            className="hero-in mt-5 text-[clamp(1.25rem,2.2vw,1.9rem)] font-semibold leading-snug"
          >
            {slide.lead}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              to="/products"
              className="inline-flex items-center gap-2 rounded-md bg-white px-5 py-3 font-semibold text-[#1B75A6] shadow-sm transition hover:bg-[#F8FAFC]"
            >
              Khám phá giáo trình <ArrowRightOutlined className="-rotate-45" />
            </Link>
            <a
              href="#noi-bat"
              className="inline-flex items-center rounded-md bg-[#F59E0B] px-5 py-3 font-semibold text-[#0F172A] shadow-sm transition hover:bg-[#FBB13C]"
            >
              Mua ngay
            </a>
          </div>
          <div className="mt-8 flex items-center gap-3">
            <button
              type="button"
              aria-label="Slide trước"
              onClick={() => go(-1)}
              className="grid h-10 w-10 place-items-center rounded-md bg-white text-[#1B75A6] shadow-sm transition hover:bg-[#F8FAFC]"
            >
              <LeftOutlined />
            </button>
            <button
              type="button"
              aria-label="Slide tiếp theo"
              onClick={() => go(1)}
              className="grid h-10 w-10 place-items-center rounded-md bg-white text-[#1B75A6] shadow-sm transition hover:bg-[#F8FAFC]"
            >
              <RightOutlined />
            </button>
            <span
              className="ml-2 text-sm font-semibold tabular-nums text-white/90"
              aria-live="polite"
            >
              {String(index + 1).padStart(2, '0')} /{' '}
              {String(SLIDES.length).padStart(2, '0')}
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}
