import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { CloseOutlined, MenuOutlined } from '@ant-design/icons'
import { LogoMark } from './art'

const NAV = [
  { label: 'Trang chủ', href: '/' },
  { label: 'Giáo trình', href: '/products' },
  { label: 'Theo khoa', href: '/#khoa' },
  { label: 'Nổi bật', href: '/#noi-bat' },
  { label: 'Ưu đãi', href: '/#uu-dai' },
] as const

/** Header trong suốt đặt trên nền hero xanh (chữ trắng). */
export function StoreHeader({ active = '/' }: { active?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <header className="relative z-40 mx-auto flex max-w-[1280px] items-center justify-between gap-6 px-5 py-5 md:px-10">
      <Link to="/" className="flex items-center gap-3 text-white">
        <LogoMark className="h-9 w-9" />
        <span className="h-9 w-[2px] rotate-[22deg] rounded bg-white/85" />
        <span className="text-[13px] font-bold uppercase leading-[1.15] tracking-[0.14em]">
          UniBook
          <br />
          Nhà sách đại học
        </span>
      </Link>

      <nav
        aria-label="Điều hướng chính"
        className="hidden items-center gap-9 lg:flex"
      >
        {NAV.map((item) => (
          <a
            key={item.href}
            href={item.href}
            aria-current={item.href === active ? 'page' : undefined}
            className="relative py-1 text-[15px] font-medium text-white/90 transition hover:text-white aria-[current=page]:text-white aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-0 aria-[current=page]:after:-bottom-1.5 aria-[current=page]:after:h-[3px] aria-[current=page]:after:rounded aria-[current=page]:after:bg-white"
          >
            {item.label}
          </a>
        ))}
      </nav>

      <div className="flex items-center gap-2">
        <Link
          to="/products"
          className="hidden rounded-md bg-[#F59E0B] px-4 py-2 text-[15px] font-semibold text-[#0F172A] shadow-sm transition hover:bg-[#FBB13C] sm:inline-flex"
        >
          Mua giáo trình
        </Link>
        <button
          type="button"
          aria-label={open ? 'Đóng menu' : 'Mở menu'}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="grid h-10 w-10 place-items-center rounded-md bg-white/15 text-lg text-white lg:hidden"
        >
          {open ? <CloseOutlined /> : <MenuOutlined />}
        </button>
      </div>

      {open && (
        <div className="absolute inset-x-5 top-full rounded-xl bg-white p-2 shadow-xl lg:hidden">
          {NAV.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className="block rounded-lg px-4 py-3 font-medium text-[#0F172A] hover:bg-[#329DD2]/10"
            >
              {item.label}
            </a>
          ))}
          <Link
            to="/products"
            className="mt-1 block rounded-lg bg-[#F59E0B] px-4 py-3 text-center font-semibold text-[#0F172A] sm:hidden"
          >
            Mua giáo trình
          </Link>
        </div>
      )}
    </header>
  )
}
