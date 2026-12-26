import { http } from '../../lib/api/client'

export interface PendingUnreadSummary {
  stock_receipts: number
  stock_issues: number
}

export const notificationApi = {
  async getPendingSummary(): Promise<PendingUnreadSummary> {
    const { data } = await http.get<{ data: PendingUnreadSummary }>(
      '/notifications/pending-summary',
    )
    return data.data
  },
}
