export interface Book {
  id: string
  slug: string
  title: string
  author: string
  description: string
  price: number
}
export interface ApiResponse<T> {
  data: T
}
