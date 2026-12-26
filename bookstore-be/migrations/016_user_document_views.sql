-- 016: Bảng theo dõi trạng thái đã xem chứng từ chờ duyệt theo từng người dùng (Read Receipts).

CREATE TABLE IF NOT EXISTS unibook.user_document_views (
    user_id      BIGINT NOT NULL,
    entity_type  VARCHAR(30) NOT NULL,
    entity_id    BIGINT NOT NULL,
    viewed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, entity_type, entity_id),
    CONSTRAINT fk_user_document_views_user
        FOREIGN KEY (user_id) REFERENCES unibook.users (id) ON DELETE CASCADE,
    CONSTRAINT ck_user_document_views_entity_type
        CHECK (entity_type IN ('STOCK_RECEIPT', 'STOCK_ISSUE'))
);
