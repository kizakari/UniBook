import { createHash, randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { HttpError } from '../../config/lib/errors.js'
import type { RoleAssignment } from './rbac.js'
import type { UserRecord, UserStore } from './store.js'

/** Thông tin người dùng trả cho client (không có password_hash). */
export interface AuthUser {
  id: string
  username: string
  display_name: string
  roles: string[]
  assignments?: RoleAssignment[]
}

export interface LoginInput {
  username: string
  password: string
  remember: boolean
  userAgent: string | null
  ip: string | null
}

export interface LoginResult {
  user: AuthUser
  token: string
  expiresAt: Date
  /** true: cookie có Max-Age (ghi nhớ đăng nhập); false: cookie mất khi đóng trình duyệt. */
  persistent: boolean
}

export interface AuthService {
  login(input: LoginInput): Promise<LoginResult>
  authenticate(token: string): Promise<AuthUser | null>
  logout(token: string): Promise<void>
}

export const BCRYPT_COST = 12
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000
export const REMEMBER_TTL_MS = 30 * 24 * 60 * 60 * 1000
const TOUCH_INTERVAL_MS = 5 * 60 * 1000
const MAX_FAILED_ATTEMPTS = 5
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000

export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 72 // giới hạn byte của bcrypt

// So sánh với hash giả khi không có user, để thời gian phản hồi không lộ username có tồn tại hay không.
const DUMMY_HASH = bcrypt.hashSync('unibook-dummy-password', BCRYPT_COST)

const INVALID_CREDENTIALS = () =>
  new HttpError(
    401,
    'Tên đăng nhập hoặc mật khẩu không đúng.',
    'INVALID_CREDENTIALS',
  )

export const hashPassword = (password: string, cost = BCRYPT_COST) =>
  bcrypt.hash(password, cost)

export const hashToken = (token: string) =>
  createHash('sha256').update(token, 'utf8').digest('hex')

export const toAuthUser = (
  u: UserRecord,
  assignments: RoleAssignment[] = [],
): AuthUser => ({
  id: u.id,
  username: u.username,
  display_name: u.display_name,
  roles: [...new Set(assignments.map((a) => a.role))],
  assignments,
})

export const normalizeUsername = (username: string) =>
  username.trim().toLowerCase()

/** Khóa tạm theo username sau nhiều lần sai mật khẩu (trong bộ nhớ tiến trình). */
class LoginThrottle {
  private failures = new Map<string, number[]>()
  constructor(private now: () => number) {}

  private recent(key: string) {
    const since = this.now() - LOCKOUT_WINDOW_MS
    const list = (this.failures.get(key) ?? []).filter((t) => t > since)
    if (list.length) this.failures.set(key, list)
    else this.failures.delete(key)
    return list
  }

  assertAllowed(key: string) {
    const list = this.recent(key)
    if (list.length >= MAX_FAILED_ATTEMPTS) {
      const retryMs = (list[0] ?? this.now()) + LOCKOUT_WINDOW_MS - this.now()
      throw new HttpError(
        429,
        `Đăng nhập sai quá nhiều lần. Thử lại sau ${Math.max(1, Math.ceil(retryMs / 60000))} phút.`,
        'TOO_MANY_ATTEMPTS',
      )
    }
  }

  fail(key: string) {
    this.failures.set(key, [...this.recent(key), this.now()])
  }

  reset(key: string) {
    this.failures.delete(key)
  }
}

export function createAuthService(
  store: UserStore,
  options: { now?: () => Date } = {},
): AuthService {
  const now = options.now ?? (() => new Date())
  const throttle = new LoginThrottle(() => now().getTime())

  return {
    async login({ username, password, remember, userAgent, ip }) {
      const key = normalizeUsername(username)
      throttle.assertAllowed(key)

      const user = await store.findUserByUsername(key)
      const ok = await bcrypt.compare(
        password,
        user?.password_hash ?? DUMMY_HASH,
      )
      if (!user || !user.password_hash || !ok) {
        throttle.fail(key)
        throw INVALID_CREDENTIALS()
      }
      throttle.reset(key)
      if (user.status !== 'ACTIVE')
        throw new HttpError(
          403,
          'Tài khoản đã bị khóa. Liên hệ quản trị viên.',
          'ACCOUNT_DISABLED',
        )

      const at = now()
      const token = randomBytes(32).toString('base64url')
      const expiresAt = new Date(
        at.getTime() + (remember ? REMEMBER_TTL_MS : SESSION_TTL_MS),
      )
      await store.deleteExpiredSessions(user.id, at)
      await store.createSession({
        id: hashToken(token),
        user_id: user.id,
        expires_at: expiresAt,
        user_agent: userAgent?.slice(0, 255) ?? null,
        ip_address: ip?.slice(0, 45) ?? null,
      })
      await store.recordLogin(user.id, at)
      const assignments = await store.listUserAssignments(user.id)
      return {
        user: toAuthUser(user, assignments),
        token,
        expiresAt,
        persistent: remember,
      }
    },

    async authenticate(token) {
      if (!token || token.length > 128) return null
      const id = hashToken(token)
      const session = await store.findSession(id)
      if (!session) return null
      const at = now()
      if (new Date(session.expires_at) <= at) {
        await store.deleteSession(id)
        return null
      }
      // Đọc lại user mỗi request: khóa tài khoản có hiệu lực ngay (SRS §2.3.3).
      const user = await store.findUserById(session.user_id)
      if (!user || user.status !== 'ACTIVE') {
        await store.deleteSession(id)
        return null
      }
      if (
        at.getTime() - new Date(session.last_seen_at).getTime() >
        TOUCH_INTERVAL_MS
      )
        await store.touchSession(id, at)
      const assignments = await store.listUserAssignments(user.id)
      return toAuthUser(user, assignments)
    },

    async logout(token) {
      if (token) await store.deleteSession(hashToken(token))
    },
  }
}
