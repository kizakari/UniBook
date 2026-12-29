-- 018: Mở rộng bảng user_document_views cho phiếu kiểm kê (STOCKTAKE) và đề xuất điều chỉnh (STOCK_ADJUSTMENT).

ALTER TABLE unibook.user_document_views
    DROP CONSTRAINT IF EXISTS ck_user_document_views_entity_type;

ALTER TABLE unibook.user_document_views
    ADD CONSTRAINT ck_user_document_views_entity_type
    CHECK (entity_type IN ('STOCK_RECEIPT', 'STOCK_ISSUE', 'STOCKTAKE', 'STOCK_ADJUSTMENT'));
