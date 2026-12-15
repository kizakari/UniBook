import { Router } from 'express'
import { z } from 'zod'
import type { BooksModel } from './model.js'
export function booksController(books: BooksModel) {
  const router = Router()
  router.get('/', async (_req, res) => res.json({ data: await books.list() }))
  router.get('/:slug', async (req, res) =>
    res.json({
      data: await books.get(z.string().min(1).max(255).parse(req.params.slug)),
    }),
  )
  return router
}
