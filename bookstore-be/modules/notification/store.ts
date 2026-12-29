// Truy vấn số lượng yêu cầu nhập/xuất kho đang chờ duyệt mà Quản lý kho chưa xem.
import { QueryTypes } from 'sequelize'
import { DATABASE_SCHEMA, type Database } from '../../config/database.js'
import type { PendingEntityType } from './hub.js'

export interface PendingUnreadSummary {
  stock_receipts: number
  stock_issues: number
  stocktakes: number
  stock_adjustments: number
}

export interface NotificationStore {
  getPendingUnreadSummary(
    userId: string,
    allowedWarehouses: 'ALL' | string[],
  ): Promise<PendingUnreadSummary>
  markViewed(
    userId: string,
    entityType: PendingEntityType,
    entityId: string,
  ): Promise<void>
}

const S = DATABASE_SCHEMA

export function createNotificationStore(db: Database): NotificationStore {
  return {
    async getPendingUnreadSummary(userId, allowedWarehouses) {
      if (allowedWarehouses !== 'ALL' && allowedWarehouses.length === 0) {
        return {
          stock_receipts: 0,
          stock_issues: 0,
          stocktakes: 0,
          stock_adjustments: 0,
        }
      }

      const whFilter =
        allowedWarehouses === 'ALL'
          ? ''
          : 'AND d.warehouse_id::text IN (:allowedWarehouses)'
      const replacements: Record<string, unknown> = {
        userId,
        ...(allowedWarehouses === 'ALL' ? {} : { allowedWarehouses }),
      }

      const [receiptRow] = await db.sequelize.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM ${S}.stock_receipts d
         LEFT JOIN ${S}.user_document_views v
           ON v.user_id = :userId
          AND v.entity_type = 'STOCK_RECEIPT'
          AND v.entity_id = d.id
         WHERE d.status = 'PENDING_APPROVAL'
           AND d.created_by <> :userId
           ${whFilter}
           AND (v.viewed_at IS NULL OR v.viewed_at < COALESCE(d.submitted_at, d.updated_at, d.created_at))`,
        { replacements, type: QueryTypes.SELECT },
      )

      const [issueRow] = await db.sequelize.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM ${S}.stock_issues d
         LEFT JOIN ${S}.user_document_views v
           ON v.user_id = :userId
          AND v.entity_type = 'STOCK_ISSUE'
          AND v.entity_id = d.id
         WHERE d.status = 'PENDING_APPROVAL'
           AND d.created_by <> :userId
           ${whFilter}
           AND (v.viewed_at IS NULL OR v.viewed_at < COALESCE(d.submitted_at, d.updated_at, d.created_at))`,
        { replacements, type: QueryTypes.SELECT },
      )

      const [stocktakeRow] = await db.sequelize.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM ${S}.stocktakes d
         LEFT JOIN ${S}.user_document_views v
           ON v.user_id = :userId
          AND v.entity_type = 'STOCKTAKE'
          AND v.entity_id = d.id
         WHERE d.status = 'PENDING_APPROVAL'
           AND d.created_by <> :userId
           AND (d.submitted_by IS NULL OR d.submitted_by <> :userId)
           ${whFilter}
           AND (v.viewed_at IS NULL OR v.viewed_at < COALESCE(d.submitted_at, d.updated_at, d.created_at))`,
        { replacements, type: QueryTypes.SELECT },
      )

      const [adjustmentRow] = await db.sequelize.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM ${S}.stock_adjustments d
         LEFT JOIN ${S}.user_document_views v
           ON v.user_id = :userId
          AND v.entity_type = 'STOCK_ADJUSTMENT'
          AND v.entity_id = d.id
         WHERE d.status = 'PENDING_APPROVAL'
           AND d.created_by <> :userId
           AND (d.submitted_by IS NULL OR d.submitted_by <> :userId)
           ${whFilter}
           AND (v.viewed_at IS NULL OR v.viewed_at < COALESCE(d.submitted_at, d.updated_at, d.created_at))`,
        { replacements, type: QueryTypes.SELECT },
      )

      return {
        stock_receipts: Number(receiptRow?.count ?? 0),
        stock_issues: Number(issueRow?.count ?? 0),
        stocktakes: Number(stocktakeRow?.count ?? 0),
        stock_adjustments: Number(adjustmentRow?.count ?? 0),
      }
    },

    async markViewed(userId, entityType, entityId) {
      await db.sequelize.query(
        `INSERT INTO ${S}.user_document_views (user_id, entity_type, entity_id, viewed_at)
         VALUES (:userId, :entityType, :entityId, NOW())
         ON CONFLICT (user_id, entity_type, entity_id)
         DO UPDATE SET viewed_at = NOW()`,
        {
          replacements: { userId, entityType, entityId },
        },
      )
    },
  }
}
