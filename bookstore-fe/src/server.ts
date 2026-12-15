import {
  createStartHandler,
  defaultStreamHandler,
} from '@tanstack/react-start/server'
import { createServerEntry } from '@tanstack/react-start/server-entry'
const handler = createStartHandler(defaultStreamHandler)
export default createServerEntry({
  async fetch(request, options) {
    const response = await handler(request, options)
    response.headers.set('X-Content-Type-Options', 'nosniff')
    return response
  },
})
