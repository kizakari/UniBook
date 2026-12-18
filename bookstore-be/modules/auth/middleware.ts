import type { RequestHandler } from 'express'
import { HttpError } from '../../config/lib/errors.js'
import type { AuthService, AuthUser } from './service.js'

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Người dùng của phiên hợp lệ (do `loadSession` gắn). */
      user?: AuthUser
      sessionToken?: string
    }
  }
}

export const SESSION_COOKIE = 'unibook_sid'

export function readCookie(header: string | undefined, name: string) {
  if (!header) return undefined
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index < 0) continue
    if (part.slice(0, index).trim() !== name) continue
    try {
      return decodeURIComponent(part.slice(index + 1).trim())
    } catch {
      return undefined
    }
  }
  return undefined
}

/** Đọc cookie phiên, gắn `req.user` nếu phiên còn hiệu lực. Không chặn request. */
export function loadSession(auth: AuthService): RequestHandler {
  return async (req, _res, next) => {
    const token = readCookie(req.headers.cookie, SESSION_COOKIE)
    if (token) {
      req.sessionToken = token
      req.user = (await auth.authenticate(token)) ?? undefined
    }
    next()
  }
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!req.user)
    throw new HttpError(
      401,
      'Bạn chưa đăng nhập hoặc phiên đăng nhập đã hết hạn.',
    )
  next()
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Chống CSRF cho thao tác ghi: từ chối request do trang web khác gửi tới.
 * Bổ sung cho cookie SameSite=Lax. Client không phải trình duyệt (không gửi Origin) vẫn được phép.
 */
export function rejectCrossSiteWrites(
  allowedOrigins: string[],
): RequestHandler {
  const allowed = new Set(allowedOrigins)
  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method)) return next()
    const origin = req.headers.origin
    const site = req.headers['sec-fetch-site']
    if (site === 'cross-site' || (origin !== undefined && !allowed.has(origin)))
      throw new HttpError(
        403,
        'Yêu cầu bị từ chối do không xuất phát từ ứng dụng.',
        'CSRF_REJECTED',
      )
    next()
  }
}
