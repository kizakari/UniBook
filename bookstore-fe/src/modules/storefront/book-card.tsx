import { Link } from '@tanstack/react-router'
import { App, Button, Tag, Tooltip } from 'antd'
import {
  EyeOutlined,
  ShoppingCartOutlined,
  StarFilled,
} from '@ant-design/icons'
import type { Book } from '../../lib/types'
import { price } from '../catalog/book-list'

const COVER_STYLES = [
  {
    bg: 'from-[#00254a] via-[#173b65] to-[#0d2f5a]',
    accent: 'text-[#a8c8fa]',
    border: 'border-[#3f608c]/40',
    badge: 'Bản in & Số',
    tagText: 'Bắt buộc',
    tagColor: '#00254a',
    publisher: 'NXB ĐHQG TP.HCM',
    rating: '4.9',
    reviews: '(1.2k)',
  },
  {
    bg: 'from-[#102a43] via-[#1f3d58] to-[#0f172a]',
    accent: 'text-[#9cf2e8]',
    border: 'border-[#5cb2a9]/40',
    badge: 'Bản in chuẩn',
    tagText: 'Bán chạy kỳ 2',
    tagColor: '#00423d',
    publisher: 'NXB Khoa học & Kỹ thuật',
    rating: '4.8',
    reviews: '(890)',
  },
  {
    bg: 'from-[#1e3a8a] via-[#2563eb] to-[#172554]',
    accent: 'text-[#dbe1ff]',
    border: 'border-[#93c5fd]/40',
    badge: 'Bản in bìa cứng',
    tagText: 'Đề cương chuẩn',
    tagColor: '#0051d5',
    publisher: 'NXB Bách Khoa',
    rating: '5.0',
    reviews: '(640)',
  },
  {
    bg: 'from-[#3b2f2f] via-[#5c4033] to-[#2c1f1a]',
    accent: 'text-[#fde68a]',
    border: 'border-[#d97706]/40',
    badge: 'Bản in bìa mềm',
    tagText: 'Tái bản mới',
    tagColor: '#264872',
    publisher: 'NXB Kinh tế',
    rating: '4.7',
    reviews: '(2.1k)',
  },
]

interface StorefrontBookCardProps {
  book: Book
  index: number
  viewMode?: 'grid' | 'list'
}

export function StorefrontBookCard({
  book,
  index,
  viewMode = 'grid',
}: StorefrontBookCardProps) {
  const { message } = App.useApp()
  const style = COVER_STYLES[index % COVER_STYLES.length]!

  const handleAddToCart = () => {
    message.info(`Chức năng giỏ hàng đang được phát triển (${book.title}).`)
  }

  if (viewMode === 'list') {
    return (
      <article className="bg-white rounded-xl p-4 shadow-xs hover:shadow-md border border-[#e9edff] transition-shadow flex flex-col sm:flex-row gap-4 group">
        <div className="relative w-full sm:w-32 aspect-[3/4] rounded-lg overflow-hidden bg-[#e9edff] shrink-0">
          <Link
            to="/products/$slug"
            params={{ slug: book.slug }}
            className={`w-full h-full bg-gradient-to-br ${style.bg} p-3 flex flex-col justify-between text-white no-underline block`}
          >
            <span
              className={`text-[9px] uppercase tracking-widest ${style.accent} opacity-80 text-right`}
            >
              UNIBOOK
            </span>
            <div className={`border ${style.border} rounded p-2 bg-black/15`}>
              <div className="text-xs font-bold text-white leading-snug line-clamp-3">
                {book.title}
              </div>
            </div>
            <span className="text-[9px] text-white/60 uppercase truncate">
              {style.publisher}
            </span>
          </Link>
        </div>

        <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <Tag
                color={style.tagColor}
                className="m-0 text-[11px] font-semibold border-0"
              >
                {style.tagText}
              </Tag>
              <Tag
                bordered={false}
                className="m-0 bg-[#d9e2fc] text-[#0051d5] text-[11px] font-semibold"
              >
                {style.badge}
              </Tag>
              <span className="text-[11px] text-[#43474f]">
                {style.publisher}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[11px] text-[#43474f]">
                <StarFilled className="text-[#0051d5] text-xs" />
                <strong className="text-[#00254a]">{style.rating}</strong>
                <span>{style.reviews}</span>
              </span>
            </div>

            <Link
              to="/products/$slug"
              params={{ slug: book.slug }}
              className="no-underline"
            >
              <h3 className="text-base font-bold text-[#00254a] group-hover:text-[#0051d5] transition-colors m-0">
                {book.title}
              </h3>
            </Link>
            <p className="text-xs text-[#43474f] mt-1 mb-1">
              {book.author || 'Đang cập nhật tác giả'}
            </p>
            {book.description && (
              <p className="text-xs text-[#43474f] line-clamp-2 m-0 leading-relaxed">
                {book.description}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#f1f3ff]">
            <div>
              <span className="text-lg font-bold text-[#00254a]">
                {price(book.price)}
              </span>
              <span className="text-[11px] text-[#43474f] ml-2">
                Giá ưu đãi sinh viên
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Link to="/products/$slug" params={{ slug: book.slug }}>
                <Button icon={<EyeOutlined />}>Chi tiết</Button>
              </Link>
              <Button
                type="primary"
                icon={<ShoppingCartOutlined />}
                onClick={handleAddToCart}
              >
                Thêm vào giỏ
              </Button>
            </div>
          </div>
        </div>
      </article>
    )
  }

  return (
    <article className="bg-white rounded-xl p-4 flex flex-col justify-between shadow-xs hover:shadow-md border border-[#e9edff] transition-shadow group">
      <div>
        <div className="relative w-full aspect-[3/4] rounded-lg overflow-hidden mb-3 bg-[#e9edff]">
          <Link
            to="/products/$slug"
            params={{ slug: book.slug }}
            className={`w-full h-full bg-gradient-to-br ${style.bg} p-4 flex flex-col justify-between text-white no-underline block`}
          >
            <div className="flex justify-end">
              <span
                className={`text-[10px] uppercase tracking-widest ${style.accent} opacity-80`}
              >
                UNIBOOK
              </span>
            </div>
            <div
              className={`border ${style.border} rounded-lg p-3.5 bg-black/15`}
            >
              <span
                className={`text-[10px] uppercase tracking-wider ${style.accent} block mb-1`}
              >
                Giáo trình Đại học
              </span>
              <div className="text-base font-bold text-white leading-snug line-clamp-3">
                {book.title}
              </div>
              <div className="text-[11px] text-white/80 mt-2 truncate">
                {book.author || 'Hội đồng biên soạn'}
              </div>
            </div>
            <div className="text-[10px] text-white/60 uppercase tracking-wider">
              {style.publisher}
            </div>
          </Link>

          <div className="absolute top-2.5 left-2.5 flex flex-col gap-1.5 items-start pointer-events-none">
            <Tag
              color={style.tagColor}
              className="m-0 text-[11px] font-semibold border-0"
            >
              {style.tagText}
            </Tag>
            <Tag
              bordered={false}
              className="m-0 bg-[#d9e2fc] text-[#0051d5] text-[11px] font-semibold"
            >
              {style.badge}
            </Tag>
          </div>

          <Tooltip title="Xem chi tiết">
            <Link
              to="/products/$slug"
              params={{ slug: book.slug }}
              className="absolute bottom-2.5 right-2.5"
            >
              <Button
                size="small"
                icon={<EyeOutlined />}
                aria-label={`Xem nhanh ${book.title}`}
                className="bg-white/95 text-[#00254a] border-0 shadow-sm hover:bg-[#0051d5] hover:text-white"
              />
            </Link>
          </Tooltip>
        </div>

        <div className="flex items-center gap-1.5 text-[#43474f] text-[11px] mb-1">
          <span className="truncate">{style.publisher}</span>
          <span>•</span>
          <span className="inline-flex items-center gap-0.5 shrink-0">
            <StarFilled className="text-[#0051d5] text-xs" />
            <strong className="text-[#00254a]">{style.rating}</strong>
            <span>{style.reviews}</span>
          </span>
        </div>

        <Link
          to="/products/$slug"
          params={{ slug: book.slug }}
          className="no-underline"
        >
          <h3
            className="text-base font-bold text-[#00254a] group-hover:text-[#0051d5] transition-colors m-0 truncate"
            title={book.title}
          >
            {book.title}
          </h3>
        </Link>
        <p className="text-xs text-[#43474f] mt-0.5 mb-0 truncate">
          {book.author || 'Đang cập nhật tác giả'}
        </p>
      </div>

      <div className="pt-4 mt-2 border-t border-[#f1f3ff]">
        <div className="flex items-baseline justify-between mb-3">
          <div>
            <span className="text-lg font-bold text-[#00254a] block leading-tight">
              {price(book.price)}
            </span>
            <span className="text-[11px] text-[#43474f]">
              Giá ưu đãi sinh viên
            </span>
          </div>
          <Link
            to="/products/$slug"
            params={{ slug: book.slug }}
            className="text-xs font-medium text-[#0051d5] no-underline"
          >
            Chi tiết →
          </Link>
        </div>

        <Button
          type="primary"
          block
          icon={<ShoppingCartOutlined />}
          onClick={handleAddToCart}
          className="h-10 font-medium"
        >
          Thêm vào giỏ
        </Button>
      </div>
    </article>
  )
}
