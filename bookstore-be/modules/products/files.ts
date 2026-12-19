import type { Request } from 'express'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, writeFile, unlink } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { HttpError } from '../../config/lib/errors.js'

const root = resolve(
  process.env.UNIBOOK_STORAGE_DIR || join(homedir(), '.unibook', 'products'),
)
const mime = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
  epub: 'application/epub+zip',
}
function detect(b: Buffer) {
  if (b.subarray(0, 3).toString('hex') === 'ffd8ff') return mime.jpeg
  if (b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return mime.png
  if (
    b.toString('ascii', 0, 4) === 'RIFF' &&
    b.toString('ascii', 8, 12) === 'WEBP'
  )
    return mime.webp
  if (b.toString('ascii', 0, 5) === '%PDF-') return mime.pdf
  if (
    b.subarray(0, 4).toString('hex') === '504b0304' &&
    b.toString('utf8', 30, 58) === 'mimetypeapplication/epub+zip'
  )
    return mime.epub
  return ''
}
export async function parseFile(req: Request, digital: boolean) {
  if (!req.is('multipart/form-data'))
    throw new HttpError(415, 'Yêu cầu multipart/form-data.', 'BAD_REQUEST')
  const max = (digital ? 100 : 10) * 1024 * 1024
  let size = 0
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > max + 65536)
      throw new HttpError(413, 'Tệp quá lớn.', 'VALIDATION_ERROR')
    chunks.push(Buffer.from(chunk))
  }
  const form = await new Response(new Uint8Array(Buffer.concat(chunks)), {
    headers: { 'Content-Type': req.get('Content-Type')! },
  })
    .formData()
    .catch(() => {
      throw new HttpError(400, 'Dữ liệu tải lên không hợp lệ.')
    })
  const fields: Record<string, string> = Object.create(null)
  let file: File | undefined
  for (const [key, value] of form.entries()) {
    if (key === 'file' && typeof value !== 'string' && !file) file = value
    else if (key !== 'file' && typeof value === 'string' && !(key in fields))
      fields[key] = value
    else throw new HttpError(422, 'Trường tải lên trùng hoặc sai kiểu.')
  }
  if (!file || !file.size || file.size > max)
    throw new HttpError(422, 'Thiếu tệp hoặc vượt giới hạn dung lượng.')
  const bytes = Buffer.from(await file.arrayBuffer())
  const type = detect(bytes)
  if (
    !type ||
    (digital
      ? ![mime.pdf, mime.epub].includes(type)
      : !type.startsWith('image/')) ||
    (file.type &&
      file.type !== 'application/octet-stream' &&
      file.type !== type)
  ) {
    throw new HttpError(422, 'Định dạng hoặc nội dung tệp không hợp lệ.')
  }
  return {
    fields,
    bytes,
    info: {
      storage_key: randomUUID(),
      file_name:
        file.name.replace(/[/\\\p{Cc}]/gu, '_').slice(0, 255) || 'file',
      mime_type: type,
      file_size_bytes: String(bytes.length),
    },
    checksum: createHash('sha256').update(bytes).digest('hex'),
  }
}
export function filePath(key: string) {
  if (!/^[a-f0-9-]{36}$/.test(key))
    throw new HttpError(404, 'Không tìm thấy tệp.')
  return join(root, key)
}
export async function saveFile(file: Awaited<ReturnType<typeof parseFile>>) {
  await mkdir(root, { recursive: true, mode: 0o700 })
  const dest = filePath(file.info.storage_key)
  try {
    await writeFile(dest, file.bytes, { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST')
      await unlink(dest).catch(() => undefined)
    throw error
  }
}
export async function removeFile(key: string) {
  try {
    await unlink(filePath(key))
  } catch {
    console.warn('Chưa dọn được tệp UniBook', key)
  }
}
