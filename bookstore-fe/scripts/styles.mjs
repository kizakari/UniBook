import { mkdir, writeFile } from 'node:fs/promises'

// Tiền tố class của Ant Design đổi theo NODE_ENV (dev: `css-dev-only-do-not-override-…`, production:
// `css-…`) và được tính lúc nạp module, nên phải đặt NODE_ENV trước khi import. `vite build` chạy ở
// production, nên build gọi script này với `--production`; nếu không, CSS sinh ra không khớp class.
if (process.argv.includes('--production')) process.env.NODE_ENV = 'production'

const { createElement } = await import('react')
const { StyleProvider } = await import('@ant-design/cssinjs')
const { extractStyle } = await import('@ant-design/static-style-extract')

await mkdir(new URL('../src/generated', import.meta.url), { recursive: true })
// Bọc trong @layer antd giống lúc chạy (xem StyleProvider trong __root.tsx). Thứ tự layer chốt ở lần
// khai báo đầu tiên; bản build gộp file này lên trước styles.css và thẻ <link> CSS đứng trước <style>
// trong <head>, nên phải khai báo lại ở đầu file, nếu không layer antd thành yếu nhất và bị reset đè.
const LAYER_ORDER =
  '@layer antd-reset, theme, base, antd, components, utilities;\n'
await writeFile(
  new URL('../src/generated/antd.css', import.meta.url),
  LAYER_ORDER +
    extractStyle((node) => createElement(StyleProvider, { layer: true }, node)),
)
