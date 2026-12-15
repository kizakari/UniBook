import type { ErrorRequestHandler } from 'express'
import { ZodError } from 'zod'
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  req,
  res,
  next,
) => {
  if (res.headersSent) {
    next(error)
    return
  }
  let status = 500
  let message = 'Không thể xử lý yêu cầu.'
  if (error instanceof HttpError) {
    status = error.status
    message = error.message
  } else if (error instanceof ZodError) {
    status = 422
    message = error.issues
      .map((i) => i.path.join('.') + ': ' + i.message)
      .join('; ')
  }
  if (status === 500)
    console.error(
      JSON.stringify({
        requestId: res.getHeader('X-Request-Id'),
        error: error instanceof Error ? error.name : 'Unknown',
      }),
    )
  res
    .status(status)
    .json({ error: { message, requestId: res.getHeader('X-Request-Id') } })
}
