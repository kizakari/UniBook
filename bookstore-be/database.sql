-- UniBook DACN | Database Implementation V1.0 (DRAFT / PRE-REVIEW)
-- Target: PostgreSQL. Run once in a new database (e.g. unibook_db).
-- Create database separately in pgAdmin; connect to it before executing.
-- Source: ERD_DACN_V3.drawio, SRS_DACN_Final_Baseline_V3(2).docx
-- and Final_ERD_Schema_Specification.docx (nullable/default/keys).
-- 30 tables, 361 columns, 14 composite foreign keys; no DROP statements.
-- Pending enum lists: product_authors.role, product_variants.format,
-- product_images.image_type, stock_adjustments.reason_code.
-- These are nonblank VARCHAR only until the lists are confirmed.
-- Cross-table workflow, authorization, inventory posting and locking
-- MUST be implemented in backend transactions; this DDL alone is not enough.
-- Row checks and indexes below are draft implementation choices for review.

BEGIN;
CREATE SCHEMA unibook;
SET LOCAL search_path TO unibook, pg_catalog;

CREATE TABLE categories (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    parent_id BIGINT,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL UNIQUE,
    description TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    CONSTRAINT ck_categories_01 CHECK (
        btrim(name) <> ''
    ),
    CONSTRAINT ck_categories_02 CHECK (
        btrim(slug) <> ''
    ),
    CONSTRAINT ck_categories_03 CHECK (
        btrim(status) <> ''
    ),
    CONSTRAINT ck_categories_04 CHECK (
        status IN ('ACTIVE', 'INACTIVE')
    ),
    CONSTRAINT ck_categories_05 CHECK (
        parent_id <> id
    )
);

CREATE TABLE authors (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    name VARCHAR(255) NOT NULL,
    bio TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    CONSTRAINT ck_authors_01 CHECK (
        btrim(name) <> ''
    )
);

CREATE TABLE products (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    category_id BIGINT NOT NULL,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL UNIQUE,
    description TEXT,
    publisher VARCHAR(255),
    publication_year INTEGER,
    edition VARCHAR(100),
    language VARCHAR(20),
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    archived_at TIMESTAMPTZ,
    PRIMARY KEY (id),
    CONSTRAINT ck_products_01 CHECK (
        btrim(title) <> ''
    ),
    CONSTRAINT ck_products_02 CHECK (
        btrim(slug) <> ''
    ),
    CONSTRAINT ck_products_03 CHECK (
        publication_year > 0
    ),
    CONSTRAINT ck_products_04 CHECK (
        btrim(status) <> ''
    ),
    CONSTRAINT ck_products_05 CHECK (
        status IN ('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED')
    ),
    CONSTRAINT ck_products_06 CHECK (
        (status = 'ARCHIVED') = (archived_at IS NOT NULL)
    )
);

CREATE TABLE product_authors (
    product_id BIGINT NOT NULL,
    author_id BIGINT NOT NULL,
    role VARCHAR(30) NOT NULL,
    author_order INTEGER NOT NULL,
    PRIMARY KEY (product_id, author_id, role),
    CONSTRAINT ck_product_authors_01 CHECK (
        btrim(role) <> ''
    ),
    CONSTRAINT ck_product_authors_02 CHECK (
        author_order > 0
    )
);

CREATE TABLE product_variants (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    product_id BIGINT NOT NULL,
    sku VARCHAR(50) NOT NULL UNIQUE,
    variant_type VARCHAR(20) NOT NULL,
    format VARCHAR(30) NOT NULL,
    isbn VARCHAR(20),
    price NUMERIC(15,2) NOT NULL,
    weight_grams INTEGER,
    page_count INTEGER,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (product_id, id),
    CONSTRAINT ck_product_variants_01 CHECK (
        btrim(sku) <> ''
    ),
    CONSTRAINT ck_product_variants_02 CHECK (
        btrim(variant_type) <> ''
    ),
    CONSTRAINT ck_product_variants_03 CHECK (
        btrim(format) <> ''
    ),
    CONSTRAINT ck_product_variants_04 CHECK (
        price >= 0
    ),
    CONSTRAINT ck_product_variants_05 CHECK (
        weight_grams > 0
    ),
    CONSTRAINT ck_product_variants_06 CHECK (
        page_count > 0
    ),
    CONSTRAINT ck_product_variants_07 CHECK (
        btrim(status) <> ''
    ),
    CONSTRAINT ck_product_variants_08 CHECK (
        status IN ('ACTIVE', 'INACTIVE')
    ),
    CONSTRAINT ck_product_variants_09 CHECK (
        variant_type IN ('PHYSICAL', 'DIGITAL')
    )
);

CREATE TABLE product_images (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    product_id BIGINT NOT NULL,
    variant_id BIGINT,
    storage_key VARCHAR(500) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    alt_text VARCHAR(255),
    image_type VARCHAR(30) NOT NULL,
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    CONSTRAINT ck_product_images_01 CHECK (
        btrim(storage_key) <> ''
    ),
    CONSTRAINT ck_product_images_02 CHECK (
        btrim(file_name) <> ''
    ),
    CONSTRAINT ck_product_images_03 CHECK (
        btrim(mime_type) <> ''
    ),
    CONSTRAINT ck_product_images_04 CHECK (
        file_size_bytes > 0
    ),
    CONSTRAINT ck_product_images_05 CHECK (
        btrim(image_type) <> ''
    ),
    CONSTRAINT ck_product_images_06 CHECK (
        sort_order >= 0
    )
);

CREATE TABLE digital_assets (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    variant_id BIGINT NOT NULL,
    storage_key VARCHAR(500) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    version INTEGER NOT NULL,
    checksum_sha256 CHAR(64) NOT NULL,
    version_notes TEXT,
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    uploaded_by BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (variant_id, version),
    CONSTRAINT ck_digital_assets_01 CHECK (
        btrim(storage_key) <> ''
    ),
    CONSTRAINT ck_digital_assets_02 CHECK (
        btrim(file_name) <> ''
    ),
    CONSTRAINT ck_digital_assets_03 CHECK (
        btrim(mime_type) <> ''
    ),
    CONSTRAINT ck_digital_assets_04 CHECK (
        file_size_bytes > 0
    ),
    CONSTRAINT ck_digital_assets_05 CHECK (
        version > 0
    ),
    CONSTRAINT ck_digital_assets_06 CHECK (
        checksum_sha256 ~ '^[0-9a-f]{64}$'
    )
);

CREATE TABLE warehouses (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    address TEXT NOT NULL,
    warehouse_type VARCHAR(30) NOT NULL DEFAULT 'GENERAL',
    phone VARCHAR(20),
    email VARCHAR(255),
    description TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    CONSTRAINT ck_warehouses_01 CHECK (
        btrim(code) <> ''
    ),
    CONSTRAINT ck_warehouses_02 CHECK (
        btrim(name) <> ''
    ),
    CONSTRAINT ck_warehouses_03 CHECK (
        btrim(address) <> ''
    ),
    CONSTRAINT ck_warehouses_04 CHECK (
        btrim(warehouse_type) <> ''
    ),
    CONSTRAINT ck_warehouses_05 CHECK (
        btrim(status) <> ''
    ),
    CONSTRAINT ck_warehouses_06 CHECK (
        status IN ('ACTIVE', 'INACTIVE')
    ),
    CONSTRAINT ck_warehouses_07 CHECK (
        warehouse_type IN ('GENERAL', 'CENTRAL', 'BRANCH', 'FULFILLMENT', 'RETURN')
    )
);

CREATE TABLE inventory (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    warehouse_id BIGINT NOT NULL,
    variant_id BIGINT NOT NULL,
    quantity_on_hand INTEGER NOT NULL DEFAULT 0,
    quantity_reserved INTEGER NOT NULL DEFAULT 0,
    reorder_point INTEGER NOT NULL DEFAULT 0,
    stock_version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (warehouse_id, variant_id),
    CONSTRAINT ck_inventory_01 CHECK (
        quantity_on_hand >= 0
    ),
    CONSTRAINT ck_inventory_02 CHECK (
        quantity_reserved >= 0
    ),
    CONSTRAINT ck_inventory_03 CHECK (
        reorder_point >= 0
    ),
    CONSTRAINT ck_inventory_04 CHECK (
        stock_version >= 0
    ),
    CONSTRAINT ck_inventory_05 CHECK (
        quantity_reserved <= quantity_on_hand
    ),
    CONSTRAINT ck_inventory_06 CHECK (
        quantity_reserved = 0
    )
);

CREATE TABLE stocktakes (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    stocktake_code VARCHAR(50) NOT NULL UNIQUE,
    warehouse_id BIGINT NOT NULL,
    scope VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    snapshot_at TIMESTAMPTZ,
    note TEXT,
    created_by BIGINT NOT NULL,
    submitted_by BIGINT,
    submitted_at TIMESTAMPTZ,
    reviewed_by BIGINT,
    reviewed_at TIMESTAMPTZ,
    review_note TEXT,
    cancelled_by BIGINT,
    cancelled_at TIMESTAMPTZ,
    cancellation_reason TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (warehouse_id, id),
    CONSTRAINT ck_stocktakes_01 CHECK (
        btrim(stocktake_code) <> ''
    ),
    CONSTRAINT ck_stocktakes_02 CHECK (
        btrim(scope) <> ''
    ),
    CONSTRAINT ck_stocktakes_03 CHECK (
        btrim(status) <> ''
    ),
    CONSTRAINT ck_stocktakes_04 CHECK (
        version > 0
    ),
    CONSTRAINT ck_stocktakes_05 CHECK (
        (submitted_by IS NULL) = (submitted_at IS NULL)
    ),
    CONSTRAINT ck_stocktakes_06 CHECK (
        (reviewed_by IS NULL) = (reviewed_at IS NULL)
    ),
    CONSTRAINT ck_stocktakes_07 CHECK (
        (cancelled_by IS NULL) = (cancelled_at IS NULL)
    ),
    CONSTRAINT ck_stocktakes_08 CHECK (
        reviewed_by IS NULL OR (submitted_by IS NOT NULL AND reviewed_by <> submitted_by AND reviewed_at >= submitted_at)
    ),
    CONSTRAINT ck_stocktakes_09 CHECK (
        reviewed_by IS NULL OR reviewed_by <> created_by
    ),
    CONSTRAINT ck_stocktakes_10 CHECK (
        cancelled_by IS NULL OR (cancellation_reason IS NOT NULL AND btrim(cancellation_reason) <> '')
    ),
    CONSTRAINT ck_stocktakes_11 CHECK (
        status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED')
    ),
    CONSTRAINT ck_stocktakes_12 CHECK (
        (status = 'CANCELLED') = (cancelled_by IS NOT NULL)
    ),
    CONSTRAINT ck_stocktakes_13 CHECK (
        status NOT IN ('PENDING_APPROVAL','APPROVED','REJECTED','PARTIAL','COMPLETED','CLOSED') OR submitted_by IS NOT NULL
    ),
    CONSTRAINT ck_stocktakes_14 CHECK (
        status NOT IN ('APPROVED','REJECTED','PARTIAL','COMPLETED','CLOSED') OR reviewed_by IS NOT NULL
    ),
    CONSTRAINT ck_stocktakes_15 CHECK (
        status <> 'REJECTED' OR (review_note IS NOT NULL AND btrim(review_note) <> '')
    ),
    CONSTRAINT ck_stocktakes_16 CHECK (
        scope IN ('FULL', 'PARTIAL')
    )
);

CREATE TABLE stocktake_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    stocktake_id BIGINT NOT NULL,
    variant_id BIGINT NOT NULL,
    snapshot_qty INTEGER NOT NULL,
    counted_qty INTEGER,
    snapshot_stock_version BIGINT NOT NULL,
    counted_by BIGINT,
    counted_at TIMESTAMPTZ,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (stocktake_id, variant_id),
    UNIQUE (id, variant_id),
    CONSTRAINT ck_stocktake_items_01 CHECK (
        snapshot_qty >= 0
    ),
    CONSTRAINT ck_stocktake_items_02 CHECK (
        counted_qty >= 0
    ),
    CONSTRAINT ck_stocktake_items_03 CHECK (
        snapshot_stock_version >= 0
    ),
    CONSTRAINT ck_stocktake_items_04 CHECK (
        (counted_by IS NULL) = (counted_at IS NULL)
    ),
    CONSTRAINT ck_stocktake_items_05 CHECK (
        (counted_qty IS NULL) = (counted_by IS NULL)
    )
);

CREATE TABLE stock_adjustments (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    adjustment_code VARCHAR(50) NOT NULL UNIQUE,
    warehouse_id BIGINT NOT NULL,
    stocktake_id BIGINT,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    reason_code VARCHAR(30) NOT NULL,
    reason TEXT NOT NULL,
    created_by BIGINT NOT NULL,
    submitted_by BIGINT,
    submitted_at TIMESTAMPTZ,
    reviewed_by BIGINT,
    reviewed_at TIMESTAMPTZ,
    review_note TEXT,
    cancelled_by BIGINT,
    cancelled_at TIMESTAMPTZ,
    cancellation_reason TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    CONSTRAINT ck_stock_adjustments_01 CHECK (
        btrim(adjustment_code) <> ''
    ),
    CONSTRAINT ck_stock_adjustments_02 CHECK (
        btrim(status) <> ''
    ),
    CONSTRAINT ck_stock_adjustments_03 CHECK (
        btrim(reason_code) <> ''
    ),
    CONSTRAINT ck_stock_adjustments_04 CHECK (
        btrim(reason) <> ''
    ),
    CONSTRAINT ck_stock_adjustments_05 CHECK (
        version > 0
    ),
    CONSTRAINT ck_stock_adjustments_06 CHECK (
        (submitted_by IS NULL) = (submitted_at IS NULL)
    ),
    CONSTRAINT ck_stock_adjustments_07 CHECK (
        (reviewed_by IS NULL) = (reviewed_at IS NULL)
    ),
    CONSTRAINT ck_stock_adjustments_08 CHECK (
        (cancelled_by IS NULL) = (cancelled_at IS NULL)
    ),
    CONSTRAINT ck_stock_adjustments_09 CHECK (
        reviewed_by IS NULL OR (submitted_by IS NOT NULL AND reviewed_by <> submitted_by AND reviewed_at >= submitted_at)
    ),
    CONSTRAINT ck_stock_adjustments_10 CHECK (
        reviewed_by IS NULL OR reviewed_by <> created_by
    ),
    CONSTRAINT ck_stock_adjustments_11 CHECK (
        cancelled_by IS NULL OR (cancellation_reason IS NOT NULL AND btrim(cancellation_reason) <> '')
    ),
    CONSTRAINT ck_stock_adjustments_12 CHECK (
        status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED')
    ),
    CONSTRAINT ck_stock_adjustments_13 CHECK (
        (status = 'CANCELLED') = (cancelled_by IS NOT NULL)
    ),
    CONSTRAINT ck_stock_adjustments_14 CHECK (
        status NOT IN ('PENDING_APPROVAL','APPROVED','REJECTED','PARTIAL','COMPLETED','CLOSED') OR submitted_by IS NOT NULL
    ),
    CONSTRAINT ck_stock_adjustments_15 CHECK (
        status NOT IN ('APPROVED','REJECTED','PARTIAL','COMPLETED','CLOSED') OR reviewed_by IS NOT NULL
    ),
    CONSTRAINT ck_stock_adjustments_16 CHECK (
        status <> 'REJECTED' OR (review_note IS NOT NULL AND btrim(review_note) <> '')
    )
);

CREATE TABLE stock_adjustment_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    adjustment_id BIGINT NOT NULL,
    variant_id BIGINT NOT NULL,
    stocktake_item_id BIGINT,
    delta INTEGER NOT NULL,
    snapshot_qty INTEGER NOT NULL,
    snapshot_stock_version BIGINT NOT NULL,
    snapshot_at TIMESTAMPTZ NOT NULL,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (adjustment_id, variant_id),
    CONSTRAINT ck_stock_adjustment_items_01 CHECK (
        snapshot_qty >= 0
    ),
    CONSTRAINT ck_stock_adjustment_items_02 CHECK (
        snapshot_stock_version >= 0
    ),
    CONSTRAINT ck_stock_adjustment_items_03 CHECK (
        delta <> 0
    ),
    CONSTRAINT ck_stock_adjustment_items_04 CHECK (
        snapshot_qty::bigint + delta BETWEEN 0 AND 2147483647
    )
);

CREATE TABLE stock_movements (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    warehouse_id BIGINT NOT NULL,
    variant_id BIGINT NOT NULL,
    movement_type VARCHAR(20) NOT NULL,
    quantity_change INTEGER NOT NULL,
    quantity_before INTEGER NOT NULL,
    quantity_after INTEGER NOT NULL,
    receipt_batch_item_id BIGINT UNIQUE,
    issue_batch_item_id BIGINT UNIQUE,
    adjustment_item_id BIGINT UNIQUE,
    stock_version BIGINT NOT NULL,
    note TEXT,
    created_by BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (warehouse_id, variant_id, stock_version),
    CONSTRAINT ck_stock_movements_01 CHECK (
        btrim(movement_type) <> ''
    ),
    CONSTRAINT ck_stock_movements_02 CHECK (
        quantity_before >= 0
    ),
    CONSTRAINT ck_stock_movements_03 CHECK (
        quantity_after >= 0
    ),
    CONSTRAINT ck_stock_movements_04 CHECK (
        stock_version > 0
    ),
    CONSTRAINT ck_stock_movements_05 CHECK (
        movement_type IN ('RECEIPT', 'ISSUE', 'ADJUSTMENT')
    ),
    CONSTRAINT ck_stock_movements_06 CHECK (
        num_nonnulls(receipt_batch_item_id, issue_batch_item_id, adjustment_item_id) = 1
    ),
    CONSTRAINT ck_stock_movements_07 CHECK (
        quantity_change <> 0
    ),
    CONSTRAINT ck_stock_movements_08 CHECK (
        quantity_before::bigint + quantity_change = quantity_after
    ),
    CONSTRAINT ck_stock_movements_09 CHECK (
        (movement_type = 'RECEIPT' AND receipt_batch_item_id IS NOT NULL AND quantity_change > 0) OR (movement_type = 'ISSUE' AND issue_batch_item_id IS NOT NULL AND quantity_change < 0) OR (movement_type = 'ADJUSTMENT' AND adjustment_item_id IS NOT NULL)
    )
);

CREATE TABLE suppliers (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    tax_code VARCHAR(20),
    contact_name VARCHAR(255),
    phone VARCHAR(20),
    email VARCHAR(255),
    address TEXT,
    description TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    CONSTRAINT ck_suppliers_01 CHECK (
        btrim(code) <> ''
    ),
    CONSTRAINT ck_suppliers_02 CHECK (
        btrim(name) <> ''
    ),
    CONSTRAINT ck_suppliers_03 CHECK (
        btrim(status) <> ''
    ),
    CONSTRAINT ck_suppliers_04 CHECK (
        status IN ('ACTIVE', 'INACTIVE')
    )
);

CREATE TABLE stock_receipts (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    receipt_code VARCHAR(50) NOT NULL UNIQUE,
    supplier_id BIGINT,
    warehouse_id BIGINT NOT NULL,
    source_issue_id BIGINT,
    receipt_type VARCHAR(30) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    note TEXT,
    created_by BIGINT NOT NULL,
    submitted_by BIGINT,
    submitted_at TIMESTAMPTZ,
    reviewed_by BIGINT,
    reviewed_at TIMESTAMPTZ,
    review_decision VARCHAR(20),
    review_note TEXT,
    cancelled_by BIGINT,
    cancelled_at TIMESTAMPTZ,
    cancellation_reason TEXT,
    closed_by BIGINT,
    closed_at TIMESTAMPTZ,
    closure_reason TEXT,
    completed_at TIMESTAMPTZ,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    CONSTRAINT ck_stock_receipts_01 CHECK (
        btrim(receipt_code) <> ''
    ),
    CONSTRAINT ck_stock_receipts_02 CHECK (
        btrim(receipt_type) <> ''
    ),
    CONSTRAINT ck_stock_receipts_03 CHECK (
        btrim(status) <> ''
    ),
    CONSTRAINT ck_stock_receipts_04 CHECK (
        version > 0
    ),
    CONSTRAINT ck_stock_receipts_05 CHECK (
        (submitted_by IS NULL) = (submitted_at IS NULL)
    ),
    CONSTRAINT ck_stock_receipts_06 CHECK (
        (reviewed_by IS NULL) = (reviewed_at IS NULL)
    ),
    CONSTRAINT ck_stock_receipts_07 CHECK (
        (cancelled_by IS NULL) = (cancelled_at IS NULL)
    ),
    CONSTRAINT ck_stock_receipts_08 CHECK (
        (closed_by IS NULL) = (closed_at IS NULL)
    ),
    CONSTRAINT ck_stock_receipts_09 CHECK (
        reviewed_by IS NULL OR (submitted_by IS NOT NULL AND reviewed_by <> submitted_by AND reviewed_at >= submitted_at)
    ),
    CONSTRAINT ck_stock_receipts_10 CHECK (
        reviewed_by IS NULL OR reviewed_by <> created_by
    ),
    CONSTRAINT ck_stock_receipts_11 CHECK (
        review_decision IN ('APPROVED', 'REJECTED')
    ),
    CONSTRAINT ck_stock_receipts_12 CHECK (
        (review_decision IS NULL) = (reviewed_by IS NULL)
    ),
    CONSTRAINT ck_stock_receipts_13 CHECK (
        review_decision IS DISTINCT FROM 'REJECTED' OR (review_note IS NOT NULL AND btrim(review_note) <> '')
    ),
    CONSTRAINT ck_stock_receipts_14 CHECK (
        cancelled_by IS NULL OR (cancellation_reason IS NOT NULL AND btrim(cancellation_reason) <> '')
    ),
    CONSTRAINT ck_stock_receipts_15 CHECK (
        closed_by IS NULL OR (closure_reason IS NOT NULL AND btrim(closure_reason) <> '')
    ),
    CONSTRAINT ck_stock_receipts_16 CHECK (
        status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'PARTIAL', 'COMPLETED', 'CLOSED', 'CANCELLED')
    ),
    CONSTRAINT ck_stock_receipts_17 CHECK (
        (status = 'CANCELLED') = (cancelled_by IS NOT NULL)
    ),
    CONSTRAINT ck_stock_receipts_18 CHECK (
        (status = 'CLOSED') = (closed_by IS NOT NULL)
    ),
    CONSTRAINT ck_stock_receipts_19 CHECK (
        status NOT IN ('PENDING_APPROVAL','APPROVED','REJECTED','PARTIAL','COMPLETED','CLOSED') OR submitted_by IS NOT NULL
    ),
    CONSTRAINT ck_stock_receipts_20 CHECK (
        status NOT IN ('APPROVED','REJECTED','PARTIAL','COMPLETED','CLOSED') OR reviewed_by IS NOT NULL
    ),
    CONSTRAINT ck_stock_receipts_21 CHECK (
        status <> 'REJECTED' OR (review_note IS NOT NULL AND btrim(review_note) <> '')
    ),
    CONSTRAINT ck_stock_receipts_22 CHECK (
        CASE WHEN status IN ('DRAFT','PENDING_APPROVAL') THEN review_decision IS NULL WHEN status IN ('APPROVED','PARTIAL','COMPLETED','CLOSED') THEN review_decision IS NOT DISTINCT FROM 'APPROVED' WHEN status = 'REJECTED' THEN review_decision IS NOT DISTINCT FROM 'REJECTED' ELSE review_decision IS DISTINCT FROM 'APPROVED' END
    ),
    CONSTRAINT ck_stock_receipts_23 CHECK (
        (status = 'COMPLETED') = (completed_at IS NOT NULL)
    ),
    CONSTRAINT ck_stock_receipts_24 CHECK (
        receipt_type IN ('SUPPLIER', 'INTERNAL_TRANSFER')
    ),
    CONSTRAINT ck_stock_receipts_25 CHECK (
        (receipt_type = 'SUPPLIER' AND supplier_id IS NOT NULL AND source_issue_id IS NULL) OR (receipt_type = 'INTERNAL_TRANSFER' AND source_issue_id IS NOT NULL AND supplier_id IS NULL)
    )
);

CREATE TABLE stock_receipt_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    receipt_id BIGINT NOT NULL,
    variant_id BIGINT NOT NULL,
    source_issue_item_id BIGINT,
    requested_qty INTEGER NOT NULL,
    approved_qty INTEGER,
    closed_qty INTEGER,
    unit_cost NUMERIC(15,2),
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (receipt_id, variant_id),
    UNIQUE (receipt_id, id),
    CONSTRAINT ck_stock_receipt_items_01 CHECK (
        requested_qty > 0
    ),
    CONSTRAINT ck_stock_receipt_items_02 CHECK (
        unit_cost >= 0
    ),
    CONSTRAINT ck_stock_receipt_items_03 CHECK (
        approved_qty >= requested_qty
    ),
    CONSTRAINT ck_stock_receipt_items_04 CHECK (
        closed_qty IS NULL OR (approved_qty IS NOT NULL AND closed_qty BETWEEN 0 AND approved_qty)
    )
);

CREATE TABLE stock_receipt_batches (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    receipt_id BIGINT NOT NULL,
    batch_code VARCHAR(80) NOT NULL UNIQUE,
    batch_no INTEGER NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    note TEXT,
    created_by BIGINT NOT NULL,
    received_by BIGINT,
    received_at TIMESTAMPTZ,
    completed_by BIGINT,
    completed_at TIMESTAMPTZ,
    cancelled_by BIGINT,
    cancelled_at TIMESTAMPTZ,
    cancellation_reason TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (receipt_id, batch_no),
    UNIQUE (receipt_id, id),
    CONSTRAINT ck_stock_receipt_batches_01 CHECK (
        btrim(batch_code) <> ''
    ),
    CONSTRAINT ck_stock_receipt_batches_02 CHECK (
        batch_no > 0
    ),
    CONSTRAINT ck_stock_receipt_batches_03 CHECK (
        btrim(status) <> ''
    ),
    CONSTRAINT ck_stock_receipt_batches_04 CHECK (
        version > 0
    ),
    CONSTRAINT ck_stock_receipt_batches_05 CHECK (
        (cancelled_by IS NULL) = (cancelled_at IS NULL)
    ),
    CONSTRAINT ck_stock_receipt_batches_06 CHECK (
        (received_by IS NULL) = (received_at IS NULL)
    ),
    CONSTRAINT ck_stock_receipt_batches_07 CHECK (
        (completed_by IS NULL) = (completed_at IS NULL)
    ),
    CONSTRAINT ck_stock_receipt_batches_08 CHECK (
        cancelled_by IS NULL OR (cancellation_reason IS NOT NULL AND btrim(cancellation_reason) <> '')
    ),
    CONSTRAINT ck_stock_receipt_batches_09 CHECK (
        status IN ('DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'COMPLETED', 'CANCELLED')
    ),
    CONSTRAINT ck_stock_receipt_batches_10 CHECK (
        (status = 'CANCELLED') = (cancelled_by IS NOT NULL)
    ),
    CONSTRAINT ck_stock_receipt_batches_11 CHECK (
        (status = 'COMPLETED') = (completed_by IS NOT NULL)
    )
);

CREATE TABLE receipt_batch_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    receipt_id BIGINT NOT NULL,
    batch_id BIGINT NOT NULL,
    receipt_item_id BIGINT NOT NULL,
    planned_qty INTEGER NOT NULL,
    actual_qty INTEGER,
    counted_by BIGINT,
    counted_at TIMESTAMPTZ,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (batch_id, receipt_item_id),
    UNIQUE (batch_id, id),
    CONSTRAINT ck_receipt_batch_items_01 CHECK (
        planned_qty > 0
    ),
    CONSTRAINT ck_receipt_batch_items_02 CHECK (
        actual_qty >= 0
    ),
    CONSTRAINT ck_receipt_batch_items_03 CHECK (
        (counted_by IS NULL) = (counted_at IS NULL)
    ),
    CONSTRAINT ck_receipt_batch_items_04 CHECK (
        (actual_qty IS NULL) = (counted_by IS NULL)
    )
);

CREATE TABLE receipt_discrepancies (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    batch_id BIGINT NOT NULL UNIQUE,
    submitted_by BIGINT NOT NULL,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    submission_reason TEXT NOT NULL,
    review_decision VARCHAR(20),
    reviewed_by BIGINT,
    reviewed_at TIMESTAMPTZ,
    review_note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (batch_id, id),
    CONSTRAINT ck_receipt_discrepancies_01 CHECK (
        btrim(submission_reason) <> ''
    ),
    CONSTRAINT ck_receipt_discrepancies_02 CHECK (
        (submitted_by IS NULL) = (submitted_at IS NULL)
    ),
    CONSTRAINT ck_receipt_discrepancies_03 CHECK (
        (reviewed_by IS NULL) = (reviewed_at IS NULL)
    ),
    CONSTRAINT ck_receipt_discrepancies_04 CHECK (
        reviewed_by IS NULL OR (submitted_by IS NOT NULL AND reviewed_by <> submitted_by AND reviewed_at >= submitted_at)
    ),
    CONSTRAINT ck_receipt_discrepancies_05 CHECK (
        review_decision IN ('APPROVED', 'REJECTED')
    ),
    CONSTRAINT ck_receipt_discrepancies_06 CHECK (
        (review_decision IS NULL) = (reviewed_by IS NULL)
    ),
    CONSTRAINT ck_receipt_discrepancies_07 CHECK (
        review_decision IS DISTINCT FROM 'REJECTED' OR (review_note IS NOT NULL AND btrim(review_note) <> '')
    )
);

CREATE TABLE receipt_discrepancy_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    discrepancy_id BIGINT NOT NULL,
    batch_id BIGINT NOT NULL,
    batch_item_id BIGINT NOT NULL UNIQUE,
    approved_qty_before INTEGER,
    approved_qty_after INTEGER,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    CONSTRAINT ck_receipt_discrepancy_items_01 CHECK (
        (approved_qty_before IS NULL AND approved_qty_after IS NULL) OR (approved_qty_before IS NOT NULL AND approved_qty_after IS NOT NULL AND approved_qty_before > 0 AND approved_qty_after >= approved_qty_before)
    )
);

CREATE TABLE stock_issues (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    issue_code VARCHAR(50) NOT NULL UNIQUE,
    warehouse_id BIGINT NOT NULL,
    destination_warehouse_id BIGINT,
    order_id BIGINT,
    issue_type VARCHAR(30) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    recipient VARCHAR(255),
    purpose TEXT,
    disposal_reason TEXT,
    note TEXT,
    created_by BIGINT NOT NULL,
    submitted_by BIGINT,
    submitted_at TIMESTAMPTZ,
    reviewed_by BIGINT,
    reviewed_at TIMESTAMPTZ,
    review_decision VARCHAR(20),
    review_note TEXT,
    cancelled_by BIGINT,
    cancelled_at TIMESTAMPTZ,
    cancellation_reason TEXT,
    closed_by BIGINT,
    closed_at TIMESTAMPTZ,
    closure_reason TEXT,
    completed_at TIMESTAMPTZ,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (id, destination_warehouse_id),
    CONSTRAINT ck_stock_issues_01 CHECK (
        btrim(issue_code) <> ''
    ),
    CONSTRAINT ck_stock_issues_02 CHECK (
        btrim(issue_type) <> ''
    ),
    CONSTRAINT ck_stock_issues_03 CHECK (
        btrim(status) <> ''
    ),
    CONSTRAINT ck_stock_issues_04 CHECK (
        version > 0
    ),
    CONSTRAINT ck_stock_issues_05 CHECK (
        (submitted_by IS NULL) = (submitted_at IS NULL)
    ),
    CONSTRAINT ck_stock_issues_06 CHECK (
        (reviewed_by IS NULL) = (reviewed_at IS NULL)
    ),
    CONSTRAINT ck_stock_issues_07 CHECK (
        (cancelled_by IS NULL) = (cancelled_at IS NULL)
    ),
    CONSTRAINT ck_stock_issues_08 CHECK (
        (closed_by IS NULL) = (closed_at IS NULL)
    ),
    CONSTRAINT ck_stock_issues_09 CHECK (
        reviewed_by IS NULL OR (submitted_by IS NOT NULL AND reviewed_by <> submitted_by AND reviewed_at >= submitted_at)
    ),
    CONSTRAINT ck_stock_issues_10 CHECK (
        reviewed_by IS NULL OR reviewed_by <> created_by
    ),
    CONSTRAINT ck_stock_issues_11 CHECK (
        review_decision IN ('APPROVED', 'REJECTED')
    ),
    CONSTRAINT ck_stock_issues_12 CHECK (
        (review_decision IS NULL) = (reviewed_by IS NULL)
    ),
    CONSTRAINT ck_stock_issues_13 CHECK (
        review_decision IS DISTINCT FROM 'REJECTED' OR (review_note IS NOT NULL AND btrim(review_note) <> '')
    ),
    CONSTRAINT ck_stock_issues_14 CHECK (
        cancelled_by IS NULL OR (cancellation_reason IS NOT NULL AND btrim(cancellation_reason) <> '')
    ),
    CONSTRAINT ck_stock_issues_15 CHECK (
        closed_by IS NULL OR (closure_reason IS NOT NULL AND btrim(closure_reason) <> '')
    ),
    CONSTRAINT ck_stock_issues_16 CHECK (
        status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'PARTIAL', 'COMPLETED', 'CLOSED', 'CANCELLED')
    ),
    CONSTRAINT ck_stock_issues_17 CHECK (
        (status = 'CANCELLED') = (cancelled_by IS NOT NULL)
    ),
    CONSTRAINT ck_stock_issues_18 CHECK (
        (status = 'CLOSED') = (closed_by IS NOT NULL)
    ),
    CONSTRAINT ck_stock_issues_19 CHECK (
        status NOT IN ('PENDING_APPROVAL','APPROVED','REJECTED','PARTIAL','COMPLETED','CLOSED') OR submitted_by IS NOT NULL
    ),
    CONSTRAINT ck_stock_issues_20 CHECK (
        status NOT IN ('APPROVED','REJECTED','PARTIAL','COMPLETED','CLOSED') OR reviewed_by IS NOT NULL
    ),
    CONSTRAINT ck_stock_issues_21 CHECK (
        status <> 'REJECTED' OR (review_note IS NOT NULL AND btrim(review_note) <> '')
    ),
    CONSTRAINT ck_stock_issues_22 CHECK (
        CASE WHEN status IN ('DRAFT','PENDING_APPROVAL') THEN review_decision IS NULL WHEN status IN ('APPROVED','PARTIAL','COMPLETED','CLOSED') THEN review_decision IS NOT DISTINCT FROM 'APPROVED' WHEN status = 'REJECTED' THEN review_decision IS NOT DISTINCT FROM 'REJECTED' ELSE review_decision IS DISTINCT FROM 'APPROVED' END
    ),
    CONSTRAINT ck_stock_issues_23 CHECK (
        (status = 'COMPLETED') = (completed_at IS NOT NULL)
    ),
    CONSTRAINT ck_stock_issues_24 CHECK (
        issue_type IN ('INTERNAL_ALLOCATION', 'INTERNAL_TRANSFER', 'DAMAGED_GOODS_DISPOSAL')
    ),
    CONSTRAINT ck_stock_issues_25 CHECK (
        destination_warehouse_id <> warehouse_id
    ),
    CONSTRAINT ck_stock_issues_26 CHECK (
        issue_type = 'INTERNAL_TRANSFER' OR destination_warehouse_id IS NULL
    ),
    CONSTRAINT ck_stock_issues_27 CHECK (
        status IN ('DRAFT','CANCELLED') OR issue_type <> 'INTERNAL_TRANSFER' OR destination_warehouse_id IS NOT NULL
    ),
    CONSTRAINT ck_stock_issues_28 CHECK (
        status IN ('DRAFT','CANCELLED') OR issue_type <> 'INTERNAL_ALLOCATION' OR (recipient IS NOT NULL AND btrim(recipient) <> '' AND purpose IS NOT NULL AND btrim(purpose) <> '')
    ),
    CONSTRAINT ck_stock_issues_29 CHECK (
        status IN ('DRAFT','CANCELLED') OR issue_type <> 'DAMAGED_GOODS_DISPOSAL' OR (disposal_reason IS NOT NULL AND btrim(disposal_reason) <> '')
    ),
    CONSTRAINT ck_stock_issues_30 CHECK (
        order_id IS NULL
    )
);

CREATE TABLE stock_issue_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    issue_id BIGINT NOT NULL,
    variant_id BIGINT NOT NULL,
    requested_qty INTEGER NOT NULL,
    approved_qty INTEGER,
    closed_qty INTEGER,
    unit_cost NUMERIC(15,2),
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (issue_id, variant_id),
    UNIQUE (issue_id, id),
    UNIQUE (id, variant_id),
    CONSTRAINT ck_stock_issue_items_01 CHECK (
        requested_qty > 0
    ),
    CONSTRAINT ck_stock_issue_items_02 CHECK (
        unit_cost >= 0
    ),
    CONSTRAINT ck_stock_issue_items_03 CHECK (
        approved_qty >= requested_qty
    ),
    CONSTRAINT ck_stock_issue_items_04 CHECK (
        closed_qty IS NULL OR (approved_qty IS NOT NULL AND closed_qty BETWEEN 0 AND approved_qty)
    ),
    CONSTRAINT ck_stock_issue_items_05 CHECK (
        unit_cost IS NULL
    )
);

CREATE TABLE stock_issue_batches (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    issue_id BIGINT NOT NULL,
    batch_code VARCHAR(80) NOT NULL UNIQUE,
    batch_no INTEGER NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    note TEXT,
    created_by BIGINT NOT NULL,
    issued_by BIGINT,
    issued_at TIMESTAMPTZ,
    completed_by BIGINT,
    completed_at TIMESTAMPTZ,
    cancelled_by BIGINT,
    cancelled_at TIMESTAMPTZ,
    cancellation_reason TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (issue_id, batch_no),
    UNIQUE (issue_id, id),
    CONSTRAINT ck_stock_issue_batches_01 CHECK (
        btrim(batch_code) <> ''
    ),
    CONSTRAINT ck_stock_issue_batches_02 CHECK (
        batch_no > 0
    ),
    CONSTRAINT ck_stock_issue_batches_03 CHECK (
        btrim(status) <> ''
    ),
    CONSTRAINT ck_stock_issue_batches_04 CHECK (
        version > 0
    ),
    CONSTRAINT ck_stock_issue_batches_05 CHECK (
        (cancelled_by IS NULL) = (cancelled_at IS NULL)
    ),
    CONSTRAINT ck_stock_issue_batches_06 CHECK (
        (issued_by IS NULL) = (issued_at IS NULL)
    ),
    CONSTRAINT ck_stock_issue_batches_07 CHECK (
        (completed_by IS NULL) = (completed_at IS NULL)
    ),
    CONSTRAINT ck_stock_issue_batches_08 CHECK (
        cancelled_by IS NULL OR (cancellation_reason IS NOT NULL AND btrim(cancellation_reason) <> '')
    ),
    CONSTRAINT ck_stock_issue_batches_09 CHECK (
        status IN ('DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'COMPLETED', 'CANCELLED')
    ),
    CONSTRAINT ck_stock_issue_batches_10 CHECK (
        (status = 'CANCELLED') = (cancelled_by IS NOT NULL)
    ),
    CONSTRAINT ck_stock_issue_batches_11 CHECK (
        (status = 'COMPLETED') = (completed_by IS NOT NULL)
    )
);

CREATE TABLE issue_batch_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    issue_id BIGINT NOT NULL,
    batch_id BIGINT NOT NULL,
    issue_item_id BIGINT NOT NULL,
    planned_qty INTEGER NOT NULL,
    actual_qty INTEGER,
    counted_by BIGINT,
    counted_at TIMESTAMPTZ,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (batch_id, issue_item_id),
    UNIQUE (batch_id, id),
    CONSTRAINT ck_issue_batch_items_01 CHECK (
        planned_qty > 0
    ),
    CONSTRAINT ck_issue_batch_items_02 CHECK (
        actual_qty >= 0
    ),
    CONSTRAINT ck_issue_batch_items_03 CHECK (
        (counted_by IS NULL) = (counted_at IS NULL)
    ),
    CONSTRAINT ck_issue_batch_items_04 CHECK (
        (actual_qty IS NULL) = (counted_by IS NULL)
    )
);

CREATE TABLE issue_discrepancies (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    batch_id BIGINT NOT NULL UNIQUE,
    submitted_by BIGINT NOT NULL,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    submission_reason TEXT NOT NULL,
    review_decision VARCHAR(20),
    reviewed_by BIGINT,
    reviewed_at TIMESTAMPTZ,
    review_note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (batch_id, id),
    CONSTRAINT ck_issue_discrepancies_01 CHECK (
        btrim(submission_reason) <> ''
    ),
    CONSTRAINT ck_issue_discrepancies_02 CHECK (
        (submitted_by IS NULL) = (submitted_at IS NULL)
    ),
    CONSTRAINT ck_issue_discrepancies_03 CHECK (
        (reviewed_by IS NULL) = (reviewed_at IS NULL)
    ),
    CONSTRAINT ck_issue_discrepancies_04 CHECK (
        reviewed_by IS NULL OR (submitted_by IS NOT NULL AND reviewed_by <> submitted_by AND reviewed_at >= submitted_at)
    ),
    CONSTRAINT ck_issue_discrepancies_05 CHECK (
        review_decision IN ('APPROVED', 'REJECTED')
    ),
    CONSTRAINT ck_issue_discrepancies_06 CHECK (
        (review_decision IS NULL) = (reviewed_by IS NULL)
    ),
    CONSTRAINT ck_issue_discrepancies_07 CHECK (
        review_decision IS DISTINCT FROM 'REJECTED' OR (review_note IS NOT NULL AND btrim(review_note) <> '')
    )
);

CREATE TABLE issue_discrepancy_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    discrepancy_id BIGINT NOT NULL,
    batch_id BIGINT NOT NULL,
    batch_item_id BIGINT NOT NULL UNIQUE,
    approved_qty_before INTEGER,
    approved_qty_after INTEGER,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    CONSTRAINT ck_issue_discrepancy_items_01 CHECK (
        (approved_qty_before IS NULL AND approved_qty_after IS NULL) OR (approved_qty_before IS NOT NULL AND approved_qty_after IS NOT NULL AND approved_qty_before > 0 AND approved_qty_after >= approved_qty_before)
    )
);

CREATE TABLE disposal_details (
    issue_item_id BIGINT NOT NULL,
    damage_reason_code VARCHAR(30) NOT NULL,
    damage_reason TEXT NOT NULL,
    handling_note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (issue_item_id),
    CONSTRAINT ck_disposal_details_01 CHECK (
        btrim(damage_reason_code) <> ''
    ),
    CONSTRAINT ck_disposal_details_02 CHECK (
        btrim(damage_reason) <> ''
    ),
    CONSTRAINT ck_disposal_details_03 CHECK (
        damage_reason_code IN ('PHYSICAL_DAMAGE', 'WATER_DAMAGE', 'MOLD_DAMAGE', 'PRINTING_DEFECT', 'BINDING_DEFECT', 'PEST_DAMAGE', 'OTHER')
    )
);

CREATE TABLE users (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    external_subject VARCHAR(255) NOT NULL UNIQUE,
    display_name VARCHAR(255) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT ck_users_01 CHECK (
        btrim(external_subject) <> ''
    ),
    CONSTRAINT ck_users_02 CHECK (
        btrim(display_name) <> ''
    )
);

CREATE TABLE audit_logs (
    id BIGINT GENERATED ALWAYS AS IDENTITY NOT NULL,
    actor_id BIGINT NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id VARCHAR(255) NOT NULL,
    action VARCHAR(20) NOT NULL,
    old_values JSONB,
    new_values JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    CONSTRAINT ck_audit_logs_01 CHECK (
        btrim(entity_type) <> ''
    ),
    CONSTRAINT ck_audit_logs_02 CHECK (
        btrim(entity_id) <> ''
    ),
    CONSTRAINT ck_audit_logs_03 CHECK (
        btrim(action) <> ''
    )
);

ALTER TABLE categories
    ADD CONSTRAINT fk_01_categories
    FOREIGN KEY (parent_id)
    REFERENCES categories (id) ON DELETE RESTRICT;

ALTER TABLE products
    ADD CONSTRAINT fk_02_products
    FOREIGN KEY (category_id)
    REFERENCES categories (id) ON DELETE RESTRICT;

ALTER TABLE product_authors
    ADD CONSTRAINT fk_03_product_authors
    FOREIGN KEY (product_id)
    REFERENCES products (id) ON DELETE RESTRICT;

ALTER TABLE product_authors
    ADD CONSTRAINT fk_04_product_authors
    FOREIGN KEY (author_id)
    REFERENCES authors (id) ON DELETE RESTRICT;

ALTER TABLE product_variants
    ADD CONSTRAINT fk_05_product_variants
    FOREIGN KEY (product_id)
    REFERENCES products (id) ON DELETE RESTRICT;

ALTER TABLE product_images
    ADD CONSTRAINT fk_06_product_images
    FOREIGN KEY (product_id, variant_id)
    REFERENCES product_variants (product_id, id) ON DELETE RESTRICT;

ALTER TABLE product_images
    ADD CONSTRAINT fk_07_product_images
    FOREIGN KEY (product_id)
    REFERENCES products (id) ON DELETE RESTRICT;

ALTER TABLE digital_assets
    ADD CONSTRAINT fk_08_digital_assets
    FOREIGN KEY (variant_id)
    REFERENCES product_variants (id) ON DELETE RESTRICT;

ALTER TABLE digital_assets
    ADD CONSTRAINT fk_09_digital_assets
    FOREIGN KEY (uploaded_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE inventory
    ADD CONSTRAINT fk_10_inventory
    FOREIGN KEY (warehouse_id)
    REFERENCES warehouses (id) ON DELETE RESTRICT;

ALTER TABLE inventory
    ADD CONSTRAINT fk_11_inventory
    FOREIGN KEY (variant_id)
    REFERENCES product_variants (id) ON DELETE RESTRICT;

ALTER TABLE stocktakes
    ADD CONSTRAINT fk_12_stocktakes
    FOREIGN KEY (warehouse_id)
    REFERENCES warehouses (id) ON DELETE RESTRICT;

ALTER TABLE stocktakes
    ADD CONSTRAINT fk_13_stocktakes
    FOREIGN KEY (created_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stocktakes
    ADD CONSTRAINT fk_14_stocktakes
    FOREIGN KEY (submitted_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stocktakes
    ADD CONSTRAINT fk_15_stocktakes
    FOREIGN KEY (reviewed_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stocktakes
    ADD CONSTRAINT fk_16_stocktakes
    FOREIGN KEY (cancelled_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stocktake_items
    ADD CONSTRAINT fk_17_stocktake_items
    FOREIGN KEY (stocktake_id)
    REFERENCES stocktakes (id) ON DELETE RESTRICT;

ALTER TABLE stocktake_items
    ADD CONSTRAINT fk_18_stocktake_items
    FOREIGN KEY (variant_id)
    REFERENCES product_variants (id) ON DELETE RESTRICT;

ALTER TABLE stocktake_items
    ADD CONSTRAINT fk_19_stocktake_items
    FOREIGN KEY (counted_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_adjustments
    ADD CONSTRAINT fk_20_stock_adjustments
    FOREIGN KEY (warehouse_id, stocktake_id)
    REFERENCES stocktakes (warehouse_id, id) ON DELETE RESTRICT;

ALTER TABLE stock_adjustments
    ADD CONSTRAINT fk_21_stock_adjustments
    FOREIGN KEY (created_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_adjustments
    ADD CONSTRAINT fk_22_stock_adjustments
    FOREIGN KEY (submitted_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_adjustments
    ADD CONSTRAINT fk_23_stock_adjustments
    FOREIGN KEY (reviewed_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_adjustments
    ADD CONSTRAINT fk_24_stock_adjustments
    FOREIGN KEY (cancelled_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_adjustments
    ADD CONSTRAINT fk_25_stock_adjustments
    FOREIGN KEY (warehouse_id)
    REFERENCES warehouses (id) ON DELETE RESTRICT;

ALTER TABLE stock_adjustment_items
    ADD CONSTRAINT fk_26_stock_adjustment_items
    FOREIGN KEY (stocktake_item_id, variant_id)
    REFERENCES stocktake_items (id, variant_id) ON DELETE RESTRICT;

ALTER TABLE stock_adjustment_items
    ADD CONSTRAINT fk_27_stock_adjustment_items
    FOREIGN KEY (adjustment_id)
    REFERENCES stock_adjustments (id) ON DELETE RESTRICT;

ALTER TABLE stock_adjustment_items
    ADD CONSTRAINT fk_28_stock_adjustment_items
    FOREIGN KEY (variant_id)
    REFERENCES product_variants (id) ON DELETE RESTRICT;

ALTER TABLE stock_movements
    ADD CONSTRAINT fk_29_stock_movements
    FOREIGN KEY (warehouse_id, variant_id)
    REFERENCES inventory (warehouse_id, variant_id) ON DELETE RESTRICT;

ALTER TABLE stock_movements
    ADD CONSTRAINT fk_30_stock_movements
    FOREIGN KEY (receipt_batch_item_id)
    REFERENCES receipt_batch_items (id) ON DELETE RESTRICT;

ALTER TABLE stock_movements
    ADD CONSTRAINT fk_31_stock_movements
    FOREIGN KEY (issue_batch_item_id)
    REFERENCES issue_batch_items (id) ON DELETE RESTRICT;

ALTER TABLE stock_movements
    ADD CONSTRAINT fk_32_stock_movements
    FOREIGN KEY (adjustment_item_id)
    REFERENCES stock_adjustment_items (id) ON DELETE RESTRICT;

ALTER TABLE stock_movements
    ADD CONSTRAINT fk_33_stock_movements
    FOREIGN KEY (created_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_movements
    ADD CONSTRAINT fk_34_stock_movements
    FOREIGN KEY (warehouse_id)
    REFERENCES warehouses (id) ON DELETE RESTRICT;

ALTER TABLE stock_movements
    ADD CONSTRAINT fk_35_stock_movements
    FOREIGN KEY (variant_id)
    REFERENCES product_variants (id) ON DELETE RESTRICT;

ALTER TABLE stock_receipts
    ADD CONSTRAINT fk_36_stock_receipts
    FOREIGN KEY (source_issue_id, warehouse_id)
    REFERENCES stock_issues (id, destination_warehouse_id) ON DELETE RESTRICT;

ALTER TABLE stock_receipts
    ADD CONSTRAINT fk_37_stock_receipts
    FOREIGN KEY (supplier_id)
    REFERENCES suppliers (id) ON DELETE RESTRICT;

ALTER TABLE stock_receipts
    ADD CONSTRAINT fk_38_stock_receipts
    FOREIGN KEY (created_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_receipts
    ADD CONSTRAINT fk_39_stock_receipts
    FOREIGN KEY (submitted_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_receipts
    ADD CONSTRAINT fk_40_stock_receipts
    FOREIGN KEY (reviewed_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_receipts
    ADD CONSTRAINT fk_41_stock_receipts
    FOREIGN KEY (cancelled_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_receipts
    ADD CONSTRAINT fk_42_stock_receipts
    FOREIGN KEY (closed_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_receipts
    ADD CONSTRAINT fk_43_stock_receipts
    FOREIGN KEY (warehouse_id)
    REFERENCES warehouses (id) ON DELETE RESTRICT;

ALTER TABLE stock_receipt_items
    ADD CONSTRAINT fk_44_stock_receipt_items
    FOREIGN KEY (source_issue_item_id, variant_id)
    REFERENCES stock_issue_items (id, variant_id) ON DELETE RESTRICT;

ALTER TABLE stock_receipt_items
    ADD CONSTRAINT fk_45_stock_receipt_items
    FOREIGN KEY (receipt_id)
    REFERENCES stock_receipts (id) ON DELETE RESTRICT;

ALTER TABLE stock_receipt_items
    ADD CONSTRAINT fk_46_stock_receipt_items
    FOREIGN KEY (variant_id)
    REFERENCES product_variants (id) ON DELETE RESTRICT;

ALTER TABLE stock_receipt_batches
    ADD CONSTRAINT fk_47_stock_receipt_batches
    FOREIGN KEY (receipt_id)
    REFERENCES stock_receipts (id) ON DELETE RESTRICT;

ALTER TABLE stock_receipt_batches
    ADD CONSTRAINT fk_48_stock_receipt_batches
    FOREIGN KEY (created_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_receipt_batches
    ADD CONSTRAINT fk_49_stock_receipt_batches
    FOREIGN KEY (received_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_receipt_batches
    ADD CONSTRAINT fk_50_stock_receipt_batches
    FOREIGN KEY (completed_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_receipt_batches
    ADD CONSTRAINT fk_51_stock_receipt_batches
    FOREIGN KEY (cancelled_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE receipt_batch_items
    ADD CONSTRAINT fk_52_receipt_batch_items
    FOREIGN KEY (receipt_id, batch_id)
    REFERENCES stock_receipt_batches (receipt_id, id) ON DELETE RESTRICT;

ALTER TABLE receipt_batch_items
    ADD CONSTRAINT fk_53_receipt_batch_items
    FOREIGN KEY (receipt_id, receipt_item_id)
    REFERENCES stock_receipt_items (receipt_id, id) ON DELETE RESTRICT;

ALTER TABLE receipt_batch_items
    ADD CONSTRAINT fk_54_receipt_batch_items
    FOREIGN KEY (counted_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE receipt_discrepancies
    ADD CONSTRAINT fk_55_receipt_discrepancies
    FOREIGN KEY (batch_id)
    REFERENCES stock_receipt_batches (id) ON DELETE RESTRICT;

ALTER TABLE receipt_discrepancies
    ADD CONSTRAINT fk_56_receipt_discrepancies
    FOREIGN KEY (submitted_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE receipt_discrepancies
    ADD CONSTRAINT fk_57_receipt_discrepancies
    FOREIGN KEY (reviewed_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE receipt_discrepancy_items
    ADD CONSTRAINT fk_58_receipt_discrepancy_items
    FOREIGN KEY (batch_id, discrepancy_id)
    REFERENCES receipt_discrepancies (batch_id, id) ON DELETE RESTRICT;

ALTER TABLE receipt_discrepancy_items
    ADD CONSTRAINT fk_59_receipt_discrepancy_items
    FOREIGN KEY (batch_id, batch_item_id)
    REFERENCES receipt_batch_items (batch_id, id) ON DELETE RESTRICT;

ALTER TABLE stock_issues
    ADD CONSTRAINT fk_60_stock_issues
    FOREIGN KEY (warehouse_id)
    REFERENCES warehouses (id) ON DELETE RESTRICT;

ALTER TABLE stock_issues
    ADD CONSTRAINT fk_61_stock_issues
    FOREIGN KEY (destination_warehouse_id)
    REFERENCES warehouses (id) ON DELETE RESTRICT;

ALTER TABLE stock_issues
    ADD CONSTRAINT fk_62_stock_issues
    FOREIGN KEY (created_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_issues
    ADD CONSTRAINT fk_63_stock_issues
    FOREIGN KEY (submitted_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_issues
    ADD CONSTRAINT fk_64_stock_issues
    FOREIGN KEY (reviewed_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_issues
    ADD CONSTRAINT fk_65_stock_issues
    FOREIGN KEY (cancelled_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_issues
    ADD CONSTRAINT fk_66_stock_issues
    FOREIGN KEY (closed_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_issue_items
    ADD CONSTRAINT fk_67_stock_issue_items
    FOREIGN KEY (issue_id)
    REFERENCES stock_issues (id) ON DELETE RESTRICT;

ALTER TABLE stock_issue_items
    ADD CONSTRAINT fk_68_stock_issue_items
    FOREIGN KEY (variant_id)
    REFERENCES product_variants (id) ON DELETE RESTRICT;

ALTER TABLE stock_issue_batches
    ADD CONSTRAINT fk_69_stock_issue_batches
    FOREIGN KEY (issue_id)
    REFERENCES stock_issues (id) ON DELETE RESTRICT;

ALTER TABLE stock_issue_batches
    ADD CONSTRAINT fk_70_stock_issue_batches
    FOREIGN KEY (created_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_issue_batches
    ADD CONSTRAINT fk_71_stock_issue_batches
    FOREIGN KEY (issued_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_issue_batches
    ADD CONSTRAINT fk_72_stock_issue_batches
    FOREIGN KEY (completed_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE stock_issue_batches
    ADD CONSTRAINT fk_73_stock_issue_batches
    FOREIGN KEY (cancelled_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE issue_batch_items
    ADD CONSTRAINT fk_74_issue_batch_items
    FOREIGN KEY (issue_id, batch_id)
    REFERENCES stock_issue_batches (issue_id, id) ON DELETE RESTRICT;

ALTER TABLE issue_batch_items
    ADD CONSTRAINT fk_75_issue_batch_items
    FOREIGN KEY (issue_id, issue_item_id)
    REFERENCES stock_issue_items (issue_id, id) ON DELETE RESTRICT;

ALTER TABLE issue_batch_items
    ADD CONSTRAINT fk_76_issue_batch_items
    FOREIGN KEY (counted_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE issue_discrepancies
    ADD CONSTRAINT fk_77_issue_discrepancies
    FOREIGN KEY (batch_id)
    REFERENCES stock_issue_batches (id) ON DELETE RESTRICT;

ALTER TABLE issue_discrepancies
    ADD CONSTRAINT fk_78_issue_discrepancies
    FOREIGN KEY (submitted_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE issue_discrepancies
    ADD CONSTRAINT fk_79_issue_discrepancies
    FOREIGN KEY (reviewed_by)
    REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE issue_discrepancy_items
    ADD CONSTRAINT fk_80_issue_discrepancy_items
    FOREIGN KEY (batch_id, discrepancy_id)
    REFERENCES issue_discrepancies (batch_id, id) ON DELETE RESTRICT;

ALTER TABLE issue_discrepancy_items
    ADD CONSTRAINT fk_81_issue_discrepancy_items
    FOREIGN KEY (batch_id, batch_item_id)
    REFERENCES issue_batch_items (batch_id, id) ON DELETE RESTRICT;

ALTER TABLE disposal_details
    ADD CONSTRAINT fk_82_disposal_details
    FOREIGN KEY (issue_item_id)
    REFERENCES stock_issue_items (id) ON DELETE RESTRICT;

ALTER TABLE audit_logs
    ADD CONSTRAINT fk_83_audit_logs
    FOREIGN KEY (actor_id)
    REFERENCES users (id) ON DELETE RESTRICT;

-- Nonunique indexes are initial proposals; validate using EXPLAIN.
CREATE UNIQUE INDEX uq_product_primary_image
    ON product_images (product_id)
    WHERE is_primary AND variant_id IS NULL;

CREATE UNIQUE INDEX uq_variant_primary_image
    ON product_images (variant_id)
    WHERE is_primary AND variant_id IS NOT NULL;

CREATE UNIQUE INDEX uq_active_digital_asset
    ON digital_assets (variant_id) WHERE is_active;

CREATE UNIQUE INDEX uq_live_transfer_receipt
    ON stock_receipts (source_issue_id)
    WHERE source_issue_id IS NOT NULL
      AND status NOT IN ('REJECTED', 'CANCELLED');

CREATE INDEX ix_fk_01_categories
    ON categories (parent_id);

CREATE INDEX ix_fk_02_products
    ON products (category_id);

CREATE INDEX ix_fk_03_product_authors
    ON product_authors (author_id);

CREATE INDEX ix_fk_04_product_images
    ON product_images (product_id, variant_id);

CREATE INDEX ix_fk_05_product_images
    ON product_images (product_id);

CREATE INDEX ix_fk_06_digital_assets
    ON digital_assets (uploaded_by);

CREATE INDEX ix_fk_07_inventory
    ON inventory (variant_id);

CREATE INDEX ix_fk_08_stocktakes
    ON stocktakes (created_by);

CREATE INDEX ix_fk_09_stocktakes
    ON stocktakes (submitted_by);

CREATE INDEX ix_fk_10_stocktakes
    ON stocktakes (reviewed_by);

CREATE INDEX ix_fk_11_stocktakes
    ON stocktakes (cancelled_by);

CREATE INDEX ix_fk_12_stocktake_items
    ON stocktake_items (variant_id);

CREATE INDEX ix_fk_13_stocktake_items
    ON stocktake_items (counted_by);

CREATE INDEX ix_fk_14_stock_adjustments
    ON stock_adjustments (warehouse_id, stocktake_id);

CREATE INDEX ix_fk_15_stock_adjustments
    ON stock_adjustments (created_by);

CREATE INDEX ix_fk_16_stock_adjustments
    ON stock_adjustments (submitted_by);

CREATE INDEX ix_fk_17_stock_adjustments
    ON stock_adjustments (reviewed_by);

CREATE INDEX ix_fk_18_stock_adjustments
    ON stock_adjustments (cancelled_by);

CREATE INDEX ix_fk_19_stock_adjustments
    ON stock_adjustments (warehouse_id);

CREATE INDEX ix_fk_20_stock_adjustment_items
    ON stock_adjustment_items (stocktake_item_id, variant_id);

CREATE INDEX ix_fk_21_stock_adjustment_items
    ON stock_adjustment_items (variant_id);

CREATE INDEX ix_fk_22_stock_movements
    ON stock_movements (created_by);

CREATE INDEX ix_fk_23_stock_movements
    ON stock_movements (variant_id);

CREATE INDEX ix_fk_24_stock_receipts
    ON stock_receipts (source_issue_id, warehouse_id);

CREATE INDEX ix_fk_25_stock_receipts
    ON stock_receipts (supplier_id);

CREATE INDEX ix_fk_26_stock_receipts
    ON stock_receipts (created_by);

CREATE INDEX ix_fk_27_stock_receipts
    ON stock_receipts (submitted_by);

CREATE INDEX ix_fk_28_stock_receipts
    ON stock_receipts (reviewed_by);

CREATE INDEX ix_fk_29_stock_receipts
    ON stock_receipts (cancelled_by);

CREATE INDEX ix_fk_30_stock_receipts
    ON stock_receipts (closed_by);

CREATE INDEX ix_fk_31_stock_receipts
    ON stock_receipts (warehouse_id);

CREATE INDEX ix_fk_32_stock_receipt_items
    ON stock_receipt_items (source_issue_item_id, variant_id);

CREATE INDEX ix_fk_33_stock_receipt_items
    ON stock_receipt_items (variant_id);

CREATE INDEX ix_fk_34_stock_receipt_batches
    ON stock_receipt_batches (created_by);

CREATE INDEX ix_fk_35_stock_receipt_batches
    ON stock_receipt_batches (received_by);

CREATE INDEX ix_fk_36_stock_receipt_batches
    ON stock_receipt_batches (completed_by);

CREATE INDEX ix_fk_37_stock_receipt_batches
    ON stock_receipt_batches (cancelled_by);

CREATE INDEX ix_fk_38_receipt_batch_items
    ON receipt_batch_items (receipt_id, batch_id);

CREATE INDEX ix_fk_39_receipt_batch_items
    ON receipt_batch_items (receipt_id, receipt_item_id);

CREATE INDEX ix_fk_40_receipt_batch_items
    ON receipt_batch_items (counted_by);

CREATE INDEX ix_fk_41_receipt_discrepancies
    ON receipt_discrepancies (submitted_by);

CREATE INDEX ix_fk_42_receipt_discrepancies
    ON receipt_discrepancies (reviewed_by);

CREATE INDEX ix_fk_43_receipt_discrepancy_items
    ON receipt_discrepancy_items (batch_id, discrepancy_id);

CREATE INDEX ix_fk_44_receipt_discrepancy_items
    ON receipt_discrepancy_items (batch_id, batch_item_id);

CREATE INDEX ix_fk_45_stock_issues
    ON stock_issues (warehouse_id);

CREATE INDEX ix_fk_46_stock_issues
    ON stock_issues (destination_warehouse_id);

CREATE INDEX ix_fk_47_stock_issues
    ON stock_issues (created_by);

CREATE INDEX ix_fk_48_stock_issues
    ON stock_issues (submitted_by);

CREATE INDEX ix_fk_49_stock_issues
    ON stock_issues (reviewed_by);

CREATE INDEX ix_fk_50_stock_issues
    ON stock_issues (cancelled_by);

CREATE INDEX ix_fk_51_stock_issues
    ON stock_issues (closed_by);

CREATE INDEX ix_fk_52_stock_issue_items
    ON stock_issue_items (variant_id);

CREATE INDEX ix_fk_53_stock_issue_batches
    ON stock_issue_batches (created_by);

CREATE INDEX ix_fk_54_stock_issue_batches
    ON stock_issue_batches (issued_by);

CREATE INDEX ix_fk_55_stock_issue_batches
    ON stock_issue_batches (completed_by);

CREATE INDEX ix_fk_56_stock_issue_batches
    ON stock_issue_batches (cancelled_by);

CREATE INDEX ix_fk_57_issue_batch_items
    ON issue_batch_items (issue_id, batch_id);

CREATE INDEX ix_fk_58_issue_batch_items
    ON issue_batch_items (issue_id, issue_item_id);

CREATE INDEX ix_fk_59_issue_batch_items
    ON issue_batch_items (counted_by);

CREATE INDEX ix_fk_60_issue_discrepancies
    ON issue_discrepancies (submitted_by);

CREATE INDEX ix_fk_61_issue_discrepancies
    ON issue_discrepancies (reviewed_by);

CREATE INDEX ix_fk_62_issue_discrepancy_items
    ON issue_discrepancy_items (batch_id, discrepancy_id);

CREATE INDEX ix_fk_63_issue_discrepancy_items
    ON issue_discrepancy_items (batch_id, batch_item_id);

CREATE INDEX ix_fk_64_audit_logs
    ON audit_logs (actor_id);

CREATE INDEX ix_stock_receipts_lookup
    ON stock_receipts (warehouse_id, status, created_at);

CREATE INDEX ix_stock_issues_lookup
    ON stock_issues (warehouse_id, status, created_at);

CREATE INDEX ix_stock_movements_lookup
    ON stock_movements (warehouse_id, variant_id, created_at);

CREATE INDEX ix_audit_logs_lookup
    ON audit_logs (entity_type, entity_id, created_at);

-- Protect the append-only histories from ordinary UPDATE/DELETE/TRUNCATE.
-- Owner/superuser can bypass DDL protections; runtime roles must not own tables.
CREATE FUNCTION reject_history_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'History is append-only: %', TG_TABLE_NAME;
END;
$$;
CREATE TRIGGER trg_movements_immutable
BEFORE UPDATE OR DELETE OR TRUNCATE ON stock_movements
FOR EACH STATEMENT EXECUTE FUNCTION reject_history_mutation();
CREATE TRIGGER trg_audit_immutable
BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_logs
FOR EACH STATEMENT EXECUTE FUNCTION reject_history_mutation();

-- Update timestamps; immutable SKU and digital version identifiers.
CREATE FUNCTION touch_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;
CREATE FUNCTION protect_variant_identity() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.sku IS DISTINCT FROM OLD.sku OR
       NEW.variant_type IS DISTINCT FROM OLD.variant_type THEN
        RAISE EXCEPTION 'SKU and variant type are immutable';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_variant_identity
BEFORE UPDATE ON product_variants
FOR EACH ROW EXECUTE FUNCTION protect_variant_identity();
CREATE FUNCTION protect_asset_version() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.version IS DISTINCT FROM OLD.version THEN
        RAISE EXCEPTION 'Digital asset version is immutable';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_asset_version
BEFORE UPDATE ON digital_assets
FOR EACH ROW EXECUTE FUNCTION protect_asset_version();
CREATE TRIGGER trg_touch_categories
BEFORE UPDATE ON categories
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_authors
BEFORE UPDATE ON authors
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_products
BEFORE UPDATE ON products
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_product_variants
BEFORE UPDATE ON product_variants
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_product_images
BEFORE UPDATE ON product_images
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_digital_assets
BEFORE UPDATE ON digital_assets
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_warehouses
BEFORE UPDATE ON warehouses
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_inventory
BEFORE UPDATE ON inventory
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_stocktakes
BEFORE UPDATE ON stocktakes
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_stocktake_items
BEFORE UPDATE ON stocktake_items
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_stock_adjustments
BEFORE UPDATE ON stock_adjustments
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_stock_adjustment_items
BEFORE UPDATE ON stock_adjustment_items
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_suppliers
BEFORE UPDATE ON suppliers
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_stock_receipts
BEFORE UPDATE ON stock_receipts
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_stock_receipt_items
BEFORE UPDATE ON stock_receipt_items
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_stock_receipt_batches
BEFORE UPDATE ON stock_receipt_batches
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_receipt_batch_items
BEFORE UPDATE ON receipt_batch_items
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_receipt_discrepancies
BEFORE UPDATE ON receipt_discrepancies
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_receipt_discrepancy_items
BEFORE UPDATE ON receipt_discrepancy_items
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_stock_issues
BEFORE UPDATE ON stock_issues
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_stock_issue_items
BEFORE UPDATE ON stock_issue_items
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_stock_issue_batches
BEFORE UPDATE ON stock_issue_batches
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_issue_batch_items
BEFORE UPDATE ON issue_batch_items
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_issue_discrepancies
BEFORE UPDATE ON issue_discrepancies
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_issue_discrepancy_items
BEFORE UPDATE ON issue_discrepancy_items
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER trg_touch_disposal_details
BEFORE UPDATE ON disposal_details
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- Pending service-layer rules (not enforced by this initialization script):
-- category cycles; active product/warehouse/supplier eligibility;
-- physical-only inventory and documents; digital-only assets;
-- archive/deactivate guards; document state transition permissions;
-- min one line at batch/discrepancy commit; transfer source/quantity caps;
-- discrepancy approval and no self-review of counted lines;
-- stocktake snapshot checks, one successful adjustment per counted line;
-- atomic inventory + movement + status updates, locks and retries;
-- stock movement source/SKU/warehouse consistency; no physical deletes;
-- user authentication, warehouse scope and database grants.
-- Initial book data for verifying database connection and catalog queries.
INSERT INTO categories (name, slug, description, status) VALUES
    ('Công nghệ thông tin', 'cong-nghe-thong-tin', 'Giáo trình và sách chuyên ngành khoa học máy tính, phần mềm và hệ thống thông tin.', 'ACTIVE'),
    ('Kinh tế & Quản trị', 'kinh-te-quan-tri', 'Giáo trình và tài liệu tham khảo ngành kinh tế học và quản trị kinh doanh.', 'ACTIVE');

INSERT INTO authors (name, bio) VALUES
    ('Nguyễn Văn Linh', 'Giảng viên bộ môn Khoa học Máy tính, chuyên sâu về thuật toán và cấu trúc dữ liệu.'),
    ('Trần Minh Quân', 'Giảng viên Hệ thống Thông tin, nghiên cứu về thiết kế và tối ưu cơ sở dữ liệu.'),
    ('Lê Hoàng Nam', 'Chuyên gia mạng máy tính và an toàn truyền thông dữ liệu.'),
    ('Phạm Thị Thu Hà', 'Giảng viên Kinh tế học ứng dụng và phân tích thị trường.');

INSERT INTO products (category_id, title, slug, description, publisher, publication_year, edition, language, status) VALUES
    (
        (SELECT id FROM categories WHERE slug = 'cong-nghe-thong-tin'),
        'Cấu trúc dữ liệu và giải thuật',
        'cau-truc-du-lieu-va-giai-thuat',
        'Trình bày có hệ thống các cấu trúc dữ liệu cơ bản đến nâng cao cùng phân tích độ phức tạp thuật toán và bài tập thực hành.',
        'NXB Đại học Quốc gia TP.HCM',
        2024,
        'Tái bản lần 3',
        'vi',
        'ACTIVE'
    ),
    (
        (SELECT id FROM categories WHERE slug = 'cong-nghe-thong-tin'),
        'Hệ quản trị cơ sở dữ liệu',
        'he-quan-tri-co-so-du-lieu',
        'Cung cấp kiến thức về mô hình quan hệ, chuẩn hóa lược đồ, truy vấn SQL, giao dịch và lập chỉ mục trong PostgreSQL.',
        'NXB Khoa học và Kỹ thuật',
        2025,
        'Lần xuất bản thứ 2',
        'vi',
        'ACTIVE'
    ),
    (
        (SELECT id FROM categories WHERE slug = 'cong-nghe-thong-tin'),
        'Mạng máy tính và truyền thông',
        'mang-may-tinh-va-truyen-thong',
        'Tổng quan kiến trúc TCP/IP, định tuyến, giao thức tầng ứng dụng và các nguyên lý cơ bản về an toàn mạng.',
        'NXB Bách Khoa Hà Nội',
        2024,
        'Lần xuất bản thứ 1',
        'vi',
        'ACTIVE'
    ),
    (
        (SELECT id FROM categories WHERE slug = 'kinh-te-quan-tri'),
        'Kinh tế học vi mô',
        'kinh-te-hoc-vi-mo',
        'Phân tích hành vi người tiêu dùng, doanh nghiệp, cấu trúc thị trường và chính sách điều tiết kinh tế.',
        'NXB Kinh tế TP.HCM',
        2023,
        'Tái bản lần 4',
        'vi',
        'ACTIVE'
    );

INSERT INTO product_authors (product_id, author_id, role, author_order) VALUES
    (
        (SELECT id FROM products WHERE slug = 'cau-truc-du-lieu-va-giai-thuat'),
        (SELECT id FROM authors WHERE name = 'Nguyễn Văn Linh'),
        'AUTHOR',
        1
    ),
    (
        (SELECT id FROM products WHERE slug = 'cau-truc-du-lieu-va-giai-thuat'),
        (SELECT id FROM authors WHERE name = 'Trần Minh Quân'),
        'AUTHOR',
        2
    ),
    (
        (SELECT id FROM products WHERE slug = 'he-quan-tri-co-so-du-lieu'),
        (SELECT id FROM authors WHERE name = 'Trần Minh Quân'),
        'AUTHOR',
        1
    ),
    (
        (SELECT id FROM products WHERE slug = 'mang-may-tinh-va-truyen-thong'),
        (SELECT id FROM authors WHERE name = 'Lê Hoàng Nam'),
        'AUTHOR',
        1
    ),
    (
        (SELECT id FROM products WHERE slug = 'kinh-te-hoc-vi-mo'),
        (SELECT id FROM authors WHERE name = 'Phạm Thị Thu Hà'),
        'AUTHOR',
        1
    );

INSERT INTO product_variants (product_id, sku, variant_type, format, isbn, price, weight_grams, page_count, status) VALUES
    (
        (SELECT id FROM products WHERE slug = 'cau-truc-du-lieu-va-giai-thuat'),
        'UB-CTDL-PB',
        'PHYSICAL',
        'PAPERBACK',
        '978-604-73-9101-1',
        135000.00,
        520,
        420,
        'ACTIVE'
    ),
    (
        (SELECT id FROM products WHERE slug = 'cau-truc-du-lieu-va-giai-thuat'),
        'UB-CTDL-PDF',
        'DIGITAL',
        'PDF',
        '978-604-73-9101-8',
        95000.00,
        NULL,
        420,
        'ACTIVE'
    ),
    (
        (SELECT id FROM products WHERE slug = 'he-quan-tri-co-so-du-lieu'),
        'UB-CSDL-PB',
        'PHYSICAL',
        'PAPERBACK',
        '978-604-67-2410-5',
        148000.00,
        580,
        468,
        'ACTIVE'
    ),
    (
        (SELECT id FROM products WHERE slug = 'mang-may-tinh-va-truyen-thong'),
        'UB-MMT-HC',
        'PHYSICAL',
        'HARDCOVER',
        '978-604-99-5520-3',
        175000.00,
        690,
        512,
        'ACTIVE'
    ),
    (
        (SELECT id FROM products WHERE slug = 'kinh-te-hoc-vi-mo'),
        'UB-KTVM-PB',
        'PHYSICAL',
        'PAPERBACK',
        '978-604-92-3108-7',
        115000.00,
        460,
        384,
        'ACTIVE'
    );
COMMIT;

-- Structural smoke check (expected: 30 tables, 361 columns).
SELECT count(*) AS table_count
FROM information_schema.tables
WHERE table_schema = 'unibook' AND table_type = 'BASE TABLE';
SELECT count(*) AS column_count
FROM information_schema.columns
WHERE table_schema = 'unibook';
