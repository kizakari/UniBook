import { createElement } from 'react'
import { StyleProvider } from '@ant-design/cssinjs'
import { extractStyle } from '@ant-design/static-style-extract'
import { mkdir, writeFile } from 'node:fs/promises'
await mkdir(new URL('../src/generated', import.meta.url), { recursive: true })
// Bọc trong @layer antd giống lúc chạy (xem StyleProvider trong __root.tsx).
await writeFile(
  new URL('../src/generated/antd.css', import.meta.url),
  extractStyle((node) => createElement(StyleProvider, { layer: true }, node)),
)
