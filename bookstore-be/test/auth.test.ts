import { beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { createApp } from '../config/app.js'
import {
  createAuthService,
  hashPassword,
  hashToken,
  REMEMBER_TTL_MS,
  SESSION_TTL_MS,
} from '../modules/auth/service.js'
import { SESSION_COOKIE } from '../modules/auth/middleware.js'
import {
  fakeInventoryStore,
  fakeAdjustmentStore,
  fakeMovementStore,
  fakeStocktakeStore,
  memoryUserStore,
  memoryWarehouseStore,
} from './support/memory.js'

const ORIGIN = 'http://localhost:3000'
const PASSWORD = 'mat-khau-dung-1'

let clock: Date
let mem: ReturnType<typeof memoryUserStore>
let app: Express

beforeEach(async () => {
  clock = new Date('2026-12-18T02:00:00Z')
  mem = memoryUserStore()
  await mem.store.createUser({
    username: 'qlkho',
    display_name: 'Quản lý kho',
    password_hash: await hashPassword(PASSWORD, 4),
  })
  app = createApp({
    books: { list: async () => [], get: async () => Promise.reject() },
    auth: createAuthService(mem.store, { now: () => clock }),
    warehouses: memoryWarehouseStore().store,
    inventory: fakeInventoryStore().store,
    adjustments: fakeAdjustmentStore().store,
    movements: fakeMovementStore().store,
    stocktakes: fakeStocktakeStore().store,
    ready: async () => {},
    appOrigins: [ORIGIN],
    cookieSecure: false,
  })
})

const login = (body: Record<string, unknown>) =>
  request(app).post('/api/v1/auth/login').set('Origin', ORIGIN).send(body)

function sessionCookie(res: request.Response) {
  const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? [])
  return cookies.find((c) => c.startsWith(SESSION_COOKIE + '='))
}

describe('POST /api/v1/auth/login', () => {
  it('sets an HttpOnly session cookie and returns the user', async () => {
    const res = await login({ username: 'QLKho ', password: PASSWORD })
    expect(res.status).toBe(200)
    expect(res.body.data.user).toEqual({
      id: '1',
      username: 'qlkho',
      display_name: 'Quản lý kho',
      roles: [],
      assignments: [],
    })
    expect(res.body.data.user.password_hash).toBeUndefined()
    const cookie = sessionCookie(res)
    expect(cookie).toMatch(/HttpOnly/i)
    expect(cookie).toMatch(/SameSite=Lax/i)
    expect(cookie).not.toMatch(/Max-Age/i)
    // DB chỉ lưu hash của token, không lưu token gốc.
    const token = cookie!.split(';')[0]!.split('=')[1]!
    expect(mem.sessions.has(hashToken(decodeURIComponent(token)))).toBe(true)
    expect(mem.sessions.has(token)).toBe(false)
  })

  it('keeps the cookie for 30 days when remember is true', async () => {
    const res = await login({
      username: 'qlkho',
      password: PASSWORD,
      remember: true,
    })
    expect(sessionCookie(res)).toMatch(/Max-Age=\d+/i)
    expect(new Date(res.body.data.expires_at).getTime()).toBe(
      clock.getTime() + REMEMBER_TTL_MS,
    )
  })

  it('returns the same 401 for a wrong password and an unknown user', async () => {
    const wrong = await login({ username: 'qlkho', password: 'sai-mat-khau' })
    const unknown = await login({ username: 'khongco', password: PASSWORD })
    for (const res of [wrong, unknown]) {
      expect(res.status).toBe(401)
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS')
      expect(sessionCookie(res)).toBeUndefined()
    }
    expect(wrong.body.error.message).toBe(unknown.body.error.message)
  })

  it('blocks the username after 5 failed attempts', async () => {
    for (let i = 0; i < 5; i++)
      expect((await login({ username: 'qlkho', password: 'sai' })).status).toBe(
        401,
      )
    const blocked = await login({ username: 'qlkho', password: PASSWORD })
    expect(blocked.status).toBe(429)
    expect(blocked.body.error.code).toBe('TOO_MANY_ATTEMPTS')
    clock = new Date(clock.getTime() + 16 * 60 * 1000)
    expect(
      (await login({ username: 'qlkho', password: PASSWORD })).status,
    ).toBe(200)
  })

  it('rejects a disabled account', async () => {
    mem.users.get('1')!.status = 'INACTIVE'
    const res = await login({ username: 'qlkho', password: PASSWORD })
    expect(res.status).toBe(403)
    expect(res.body.error.code).toBe('ACCOUNT_DISABLED')
  })

  it('validates the body and unknown fields', async () => {
    expect((await login({ username: 'qlkho' })).status).toBe(422)
    const extra = await login({
      username: 'qlkho',
      password: PASSWORD,
      role: 'ADMIN',
    })
    expect(extra.status).toBe(422)
    expect(extra.body.error.code).toBe('VALIDATION_ERROR')
  })

  it('rejects writes from another origin (CSRF)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', 'https://evil.example')
      .send({ username: 'qlkho', password: PASSWORD })
    expect(res.status).toBe(403)
    expect(res.body.error.code).toBe('CSRF_REJECTED')
  })
})

describe('session lifecycle', () => {
  async function loggedInCookie() {
    const res = await login({ username: 'qlkho', password: PASSWORD })
    return sessionCookie(res)!.split(';')[0]!
  }

  it('GET /me returns 401 without a session', async () => {
    const res = await request(app).get('/api/v1/auth/me')
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('UNAUTHENTICATED')
    expect(res.body.error.request_id).toBe(res.headers['x-request-id'])
  })

  it('GET /me returns the user for a valid session', async () => {
    const cookie = await loggedInCookie()
    const res = await request(app).get('/api/v1/auth/me').set('Cookie', cookie)
    expect(res.status).toBe(200)
    expect(res.body.data.user.username).toBe('qlkho')
    expect(res.headers['cache-control']).toBe('no-store')
  })

  it('expires the session after 12 hours', async () => {
    const cookie = await loggedInCookie()
    clock = new Date(clock.getTime() + SESSION_TTL_MS + 1)
    const res = await request(app).get('/api/v1/auth/me').set('Cookie', cookie)
    expect(res.status).toBe(401)
    expect(mem.sessions.size).toBe(0)
  })

  it('ends existing sessions when the account is disabled', async () => {
    const cookie = await loggedInCookie()
    mem.users.get('1')!.status = 'INACTIVE'
    const res = await request(app).get('/api/v1/auth/me').set('Cookie', cookie)
    expect(res.status).toBe(401)
  })

  it('logout deletes the session and clears the cookie', async () => {
    const cookie = await loggedInCookie()
    const res = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', ORIGIN)
      .set('Cookie', cookie)
    expect(res.status).toBe(204)
    expect(sessionCookie(res)).toMatch(/Expires=Thu, 01 Jan 1970/)
    expect(mem.sessions.size).toBe(0)
    const me = await request(app).get('/api/v1/auth/me').set('Cookie', cookie)
    expect(me.status).toBe(401)
  })

  it('ignores a forged session token', async () => {
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', `${SESSION_COOKIE}=forged-token`)
    expect(res.status).toBe(401)
  })
})
