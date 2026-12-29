// Trung tâm phát sự kiện SSE thời gian thực sau khi giao dịch DB commit (Post-Commit Event Hub).
import type { Response } from 'express'

export type PendingEntityType =
  | 'STOCK_RECEIPT'
  | 'STOCK_ISSUE'
  | 'STOCKTAKE'
  | 'STOCK_ADJUSTMENT'

export interface PendingChangedEvent {
  entity_type: PendingEntityType
  warehouse_id: string
  /** Nếu chỉ định, chỉ đẩy cho đúng user đó (ví dụ sau khi user vừa xem 1 phiếu). */
  target_user_id?: string
}

interface SseClient {
  id: number
  userId: string
  allowedWarehouses: 'ALL' | string[]
  res: Response
  heartbeat: ReturnType<typeof setInterval>
}

export interface NotificationHub {
  subscribe(
    userId: string,
    allowedWarehouses: 'ALL' | string[],
    res: Response,
  ): () => void
  publishPendingChanged(event: PendingChangedEvent): void
  clientCount(): number
}

export function createNotificationHub(): NotificationHub {
  const clients = new Map<number, SseClient>()
  let nextClientId = 1

  function sendEvent(res: Response, eventName: string, payload: unknown) {
    try {
      res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`)
    } catch {
      // Kết nối có thể đã đóng; sự kiện 'close' sẽ dọn dẹp.
    }
  }

  return {
    subscribe(userId, allowedWarehouses, res) {
      const id = nextClientId++
      const heartbeat = setInterval(() => {
        try {
          res.write(': ping\n\n')
        } catch {
          clearInterval(heartbeat)
          clients.delete(id)
        }
      }, 25_000)
      heartbeat.unref()

      clients.set(id, { id, userId, allowedWarehouses, res, heartbeat })
      sendEvent(res, 'connected', { ok: true })

      return () => {
        clearInterval(heartbeat)
        clients.delete(id)
      }
    },

    publishPendingChanged(event) {
      for (const client of clients.values()) {
        if (event.target_user_id && client.userId !== event.target_user_id) {
          continue
        }
        const inScope =
          event.warehouse_id === '*' ||
          client.allowedWarehouses === 'ALL' ||
          client.allowedWarehouses.includes(String(event.warehouse_id))
        if (!inScope) continue
        sendEvent(client.res, 'pending_changed', {
          entity_type: event.entity_type,
          warehouse_id: event.warehouse_id,
        })
      }
    },

    clientCount() {
      return clients.size
    },
  }
}
