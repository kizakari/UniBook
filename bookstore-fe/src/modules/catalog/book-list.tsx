import { Link } from '@tanstack/react-router'
import type { Book } from '../../lib/types'
export const price = (value: number) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(
    value,
  )
export function BookList({ books }: { books: Book[] }) {
  return (
    <div className="books">
      {books.map((book) => (
        <article key={book.id}>
          <p className="text-slate-500 text-sm">GIÁO TRÌNH ĐẠI HỌC</p>
          <h2>
            <Link to="/products/$slug" params={{ slug: book.slug }}>
              {book.title}
            </Link>
          </h2>
          <p>{book.author}</p>
          <strong>{price(book.price)}</strong>
        </article>
      ))}
    </div>
  )
}
