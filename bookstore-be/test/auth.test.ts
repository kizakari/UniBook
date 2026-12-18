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
import type {
  SessionRecord,
  UserRecord,
  UserStore,
} from '../modules/auth/store.js'

const ORIGIN = 'http://localhost:3000'
const PASSWORD = 'mat-khau-dung-1'

/** Store trong bộ nhớ, cùng hành vi với store PostgreSQL. */
function memoryStore() {
  const users = new Map<string, UserRecord>()
  const sessions = new Map<string, SessionRecord>()
  let nextId = 1
  const store: UserStore = {
    async findUserByUsername(username) {
      return [...users.values()].find((u) => u.username === username) ?? null
    },
    async findUserById(id) {
      return users.get(id) ?? null
    },
    async createUser(input) {
      const user: UserRecord = {
        id: String(nextId++),
        status: 'ACTIVE',
        ...input,
      }
      users.set(user.id, user)
      return user
    },
    async setPassword(id, hash) {
      const user = users.get(id)
      if (user) user.password_hash = hash
    },
    async recordLogin() {},
    async createSession(s) {
      sessions.set(s.id, {
        id: s.id,
        user_id: s.user_id,
        expires_at: s.expires_at,
        last_seen_at: new Date(),
      })
    },
    async findSession(id) {
      return sessions.get(id) ?? null
    },
    async touchSession(id, at) {
      const s = sessions.get(id)
      if (s) s.last_seen_at = at
    },
    async deleteSession(id) {
      sessions.delete(id)
    },
    async deleteUserSessions(userId) {
      for (const [id, s] of sessions)
        if (s.user_id === userId) sessions.delete(id)
    },
    async deleteExpiredSessions(userId, now) {
      for (const [id, s] of sessions)
        if (s.user_id === userId && s.expires_at <= now) sessions.delete(id)
    },
  }
  return { store, users, sessions }
}

let clock: Date
let mem: ReturnType<typeof memoryStore>
let app: Express

beforeEach(async () => {
  clock = new Date('2026-12-18T02:00:00Z')
  mem = memoryStore()
  await mem.store.createUser({
    username: 'qlkho',
    display_name: 'Quản lý kho',
    password_hash: await hashPassword(PASSWORD, 4),
  })
  app = createApp({
    books: { list: async () => [], get: async () => Promise.reject() },
    auth: createAuthService(mem.store, { now: () => clock }),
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
