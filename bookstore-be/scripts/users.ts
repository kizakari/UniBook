// Quản lý tài khoản từ dòng lệnh (hệ thống không có màn hình quản lý user theo API_Specification).
//
//   pnpm user create <username> "<Tên hiển thị>"   (hỏi mật khẩu)
//   pnpm user password <username>                  (đặt lại mật khẩu, đăng xuất mọi phiên)
//   pnpm user disable <username> | enable <username>
//   pnpm user seed-dev                             (tạo tài khoản mẫu, mật khẩu = DEV_SEED_PASSWORD)
import { createInterface } from 'node:readline'
import { readEnv } from '../config/env.js'
import { createDatabase, DATABASE_SCHEMA } from '../config/database.js'
import {
  hashPassword,
  normalizeUsername,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../modules/auth/service.js'
import { createUserStore } from '../modules/auth/store.js'

const DEV_USERS = [
  { username: 'admin', display_name: 'Quản trị hệ thống' },
  { username: 'qlkho', display_name: 'Quản lý kho' },
  { username: 'nvkho', display_name: 'Nhân viên kho' },
  { username: 'qlsp', display_name: 'Quản lý sản phẩm' },
]

const USERNAME_PATTERN = /^[a-z0-9._-]{3,50}$/

function fail(message: string): never {
  console.error(message)
  process.exit(1)
}

function checkPassword(password: string) {
  if (password.length < PASSWORD_MIN_LENGTH)
    fail(`Mật khẩu phải có ít nhất ${PASSWORD_MIN_LENGTH} ký tự.`)
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_LENGTH)
    fail(`Mật khẩu tối đa ${PASSWORD_MAX_LENGTH} byte.`)
}

/** Hỏi mật khẩu, không hiện ký tự đã gõ. */
function askPassword(prompt: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    })
    const output = rl as unknown as { _writeToOutput: (s: string) => void }
    let muted = false
    output._writeToOutput = (s) => {
      if (!muted) process.stdout.write(s)
    }
    rl.question(prompt, (answer) => {
      rl.close()
      process.stdout.write('\n')
      resolve(answer)
    })
    muted = true
  })
}

async function readNewPassword() {
  const password = await askPassword('Mật khẩu: ')
  checkPassword(password)
  if ((await askPassword('Nhập lại mật khẩu: ')) !== password)
    fail('Hai lần nhập mật khẩu không khớp.')
  return password
}

const [command, rawUsername, displayName] = process.argv.slice(2)
const config = readEnv()
const db = createDatabase(config.DATABASE_URL, config.DATABASE_SSL)
const store = createUserStore(db)

try {
  const username = rawUsername ? normalizeUsername(rawUsername) : ''
  switch (command) {
    case 'create': {
      if (!USERNAME_PATTERN.test(username))
        fail(
          'Username gồm 3–50 ký tự a-z, 0-9, dấu chấm, gạch dưới, gạch ngang.',
        )
      if (!displayName?.trim()) fail('Thiếu tên hiển thị.')
      if (await store.findUserByUsername(username))
        fail(`Username "${username}" đã tồn tại.`)
      const password = await readNewPassword()
      await store.createUser({
        username,
        display_name: displayName.trim(),
        password_hash: await hashPassword(password),
      })
      console.info(`Đã tạo tài khoản ${username}.`)
      break
    }
    case 'password': {
      const user = await store.findUserByUsername(username)
      if (!user) fail(`Không có tài khoản "${username}".`)
      const password = await readNewPassword()
      await store.setPassword(user.id, await hashPassword(password))
      await store.deleteUserSessions(user.id)
      console.info(
        `Đã đặt lại mật khẩu cho ${username} và đăng xuất mọi phiên.`,
      )
      break
    }
    case 'disable':
    case 'enable': {
      const user = await store.findUserByUsername(username)
      if (!user) fail(`Không có tài khoản "${username}".`)
      await db.sequelize.query(
        `UPDATE ${DATABASE_SCHEMA}.users SET status = :status WHERE id = :id`,
        {
          replacements: {
            id: user.id,
            status: command === 'disable' ? 'INACTIVE' : 'ACTIVE',
          },
        },
      )
      if (command === 'disable') await store.deleteUserSessions(user.id)
      console.info(
        `Đã ${command === 'disable' ? 'khóa' : 'mở khóa'} tài khoản ${username}.`,
      )
      break
    }
    case 'seed-dev': {
      if (process.env.NODE_ENV === 'production')
        fail('Không tạo tài khoản mẫu trên môi trường production.')
      const password = process.env.DEV_SEED_PASSWORD
      if (!password) fail('Thiếu DEV_SEED_PASSWORD trong .env.')
      checkPassword(password)
      const hash = await hashPassword(password)
      for (const u of DEV_USERS) {
        if (await store.findUserByUsername(u.username)) {
          console.info(`Bỏ qua ${u.username}: đã tồn tại.`)
          continue
        }
        await store.createUser({ ...u, password_hash: hash })
        console.info(`Đã tạo ${u.username}.`)
      }
      break
    }
    default:
      fail(
        'Cách dùng: pnpm user <create|password|disable|enable|seed-dev> [username] ["Tên hiển thị"]',
      )
  }
} finally {
  await db.sequelize.close()
}
