import { extractStyle } from '@ant-design/static-style-extract'
import { mkdir, writeFile } from 'node:fs/promises'
await mkdir(new URL('../src/generated', import.meta.url), { recursive: true })
await writeFile(
  new URL('../src/generated/antd.css', import.meta.url),
  extractStyle(),
)
