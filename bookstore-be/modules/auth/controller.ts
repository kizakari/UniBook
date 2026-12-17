import { Router, type CookieOptions } from 'express'
import { z } from 'zod'
import { requireAuth, SESSION_COOKIE } from './middleware.js'
import { PASSWORD_MAX_LENGTH, type AuthService } from './service.js'

const loginBody = z
  .object({
    username: z.string().trim().min(1).max(50),
    password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
    remember: z.boolean().optional().default(false),
  })
  .strict()

export function authController(
  auth: AuthService,
  options: { cookieSecure: boolean },
) {
  const router = Router()
  const cookieBase: CookieOptions = {
    httpOnly: true,
    secure: options.cookieSecure,
    sameSite: 'lax',
    path: '/',
  }

  router.post('/login', async (req, res) => {
    const body = loginBody.parse(req.body ?? {})
    const result = await auth.login({
      ...body,
      userAgent: req.get('user-agent') ?? null,
      ip: req.ip ?? null,
    })
    res.cookie(SESSION_COOKIE, result.token, {
      ...cookieBase,
      ...(result.persistent && {
        maxAge: result.expiresAt.getTime() - Date.now(),
      }),
    })
    res.json({
      data: {
        user: result.user,
        expires_at: result.expiresAt.toISOString(),
      },
    })
  })

  router.post('/logout', async (req, res) => {
    if (req.sessionToken) await auth.logout(req.sessionToken)
    res.clearCookie(SESSION_COOKIE, cookieBase)
    res.status(204).end()
  })

  router.get('/me', requireAuth, (req, res) => {
    res.json({ data: { user: req.user } })
  })

  return router
}
