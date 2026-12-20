-- 012: Phân quyền đa phạm vi tổng quát (Unified Scoped RBAC) & seed tài khoản theo từng kho.
-- Thiết kế 1 bảng user_role_assignments dùng chung cho mọi phạm vi: GLOBAL, WAREHOUSE,
-- và sẵn sàng mở rộng cho BRANCH, STORE, REGISTER (Thu ngân, Quản lý chi nhánh...) sau này.

CREATE TABLE IF NOT EXISTS user_role_assignments (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     BIGINT NOT NULL,
    role_code   VARCHAR(40) NOT NULL,
    scope_type  VARCHAR(30) NOT NULL,
    scope_id    BIGINT,
    is_default  BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_user_role_assignments_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT ck_user_role_assignments_role CHECK (
        role_code IN (
            'SYSTEM_ADMIN',
            'INVENTORY_MANAGER',
            'WAREHOUSE_STAFF',
            'PRODUCT_MANAGER',
            'CASHIER',
            'BRANCH_MANAGER',
            'ORDER_STAFF'
        )
    ),
    CONSTRAINT ck_user_role_assignments_scope_type CHECK (
        scope_type IN ('GLOBAL', 'WAREHOUSE', 'BRANCH', 'STORE', 'REGISTER')
    ),
    CONSTRAINT ck_user_role_assignments_scope_pair CHECK (
        (scope_type = 'GLOBAL' AND scope_id IS NULL)
        OR (scope_type <> 'GLOBAL' AND scope_id IS NOT NULL)
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_role_assignments_unique
    ON user_role_assignments (user_id, role_code, scope_type, COALESCE(scope_id, -1));

CREATE INDEX IF NOT EXISTS ix_user_role_assignments_user
    ON user_role_assignments (user_id);

CREATE INDEX IF NOT EXISTS ix_user_role_assignments_scope
    ON user_role_assignments (scope_type, scope_id)
    WHERE scope_id IS NOT NULL;

-- Seed tài khoản test cho từng kho (mật khẩu chung: Unibook@123)
DO $$
DECLARE
  v_hash CONSTANT TEXT := '$2b$10$STq9DteKOx53HTzhOZDOAu57sjhEjZ26o693VlciLSqnLTXuZu2h2';
  v_wh_ltk BIGINT;
  v_wh_da  BIGINT;
  v_wh_bk  BIGINT;
  v_uid    BIGINT;
BEGIN
  SELECT id INTO v_wh_ltk FROM unibook.warehouses WHERE code = 'WH-LTK01' LIMIT 1;
  SELECT id INTO v_wh_da  FROM unibook.warehouses WHERE code = 'WH-DA02'  LIMIT 1;
  SELECT id INTO v_wh_bk  FROM unibook.warehouses WHERE code = 'WH-BK03'  LIMIT 1;

  -- 1. Tài khoản admin hiện có -> SYSTEM_ADMIN (GLOBAL)
  SELECT id INTO v_uid FROM unibook.users WHERE username = 'admin' LIMIT 1;
  IF v_uid IS NOT NULL THEN
    INSERT INTO unibook.user_role_assignments (user_id, role_code, scope_type, scope_id, is_default)
    VALUES (v_uid, 'SYSTEM_ADMIN', 'GLOBAL', NULL, TRUE)
    ON CONFLICT DO NOTHING;
  END IF;

  -- 2. Quản lý sản phẩm (GLOBAL)
  INSERT INTO unibook.users (external_subject, display_name, username, password_hash, status)
  VALUES ('local:ql_sanpham', 'Lê Minh Thảo (Quản lý sản phẩm)', 'ql_sanpham', v_hash, 'ACTIVE')
  ON CONFLICT (username) DO NOTHING;
  SELECT id INTO v_uid FROM unibook.users WHERE username = 'ql_sanpham';
  INSERT INTO unibook.user_role_assignments (user_id, role_code, scope_type, scope_id, is_default)
  VALUES (v_uid, 'PRODUCT_MANAGER', 'GLOBAL', NULL, TRUE)
  ON CONFLICT DO NOTHING;

  -- 3. Kho Trung tâm Lý Thường Kiệt (WH-LTK01)
  IF v_wh_ltk IS NOT NULL THEN
    INSERT INTO unibook.users (external_subject, display_name, username, password_hash, status)
    VALUES ('local:qlkho_ltk', 'Nguyễn Quốc Bảo (QL Kho LTK)', 'qlkho_ltk', v_hash, 'ACTIVE')
    ON CONFLICT (username) DO NOTHING;
    SELECT id INTO v_uid FROM unibook.users WHERE username = 'qlkho_ltk';
    INSERT INTO unibook.user_role_assignments (user_id, role_code, scope_type, scope_id, is_default)
    VALUES (v_uid, 'INVENTORY_MANAGER', 'WAREHOUSE', v_wh_ltk, TRUE)
    ON CONFLICT DO NOTHING;

    INSERT INTO unibook.users (external_subject, display_name, username, password_hash, status)
    VALUES ('local:nvkho_ltk', 'Trần Gia Huy (NV Kho LTK)', 'nvkho_ltk', v_hash, 'ACTIVE')
    ON CONFLICT (username) DO NOTHING;
    SELECT id INTO v_uid FROM unibook.users WHERE username = 'nvkho_ltk';
    INSERT INTO unibook.user_role_assignments (user_id, role_code, scope_type, scope_id, is_default)
    VALUES (v_uid, 'WAREHOUSE_STAFF', 'WAREHOUSE', v_wh_ltk, TRUE)
    ON CONFLICT DO NOTHING;
  END IF;

  -- 4. Kho Cơ sở Dĩ An (WH-DA02)
  IF v_wh_da IS NOT NULL THEN
    INSERT INTO unibook.users (external_subject, display_name, username, password_hash, status)
    VALUES ('local:qlkho_da', 'Phạm Thanh Tùng (QL Kho Dĩ An)', 'qlkho_da', v_hash, 'ACTIVE')
    ON CONFLICT (username) DO NOTHING;
    SELECT id INTO v_uid FROM unibook.users WHERE username = 'qlkho_da';
    INSERT INTO unibook.user_role_assignments (user_id, role_code, scope_type, scope_id, is_default)
    VALUES (v_uid, 'INVENTORY_MANAGER', 'WAREHOUSE', v_wh_da, TRUE)
    ON CONFLICT DO NOTHING;

    INSERT INTO unibook.users (external_subject, display_name, username, password_hash, status)
    VALUES ('local:nvkho_da', 'Trần Hoàng Nam (NV Kho Dĩ An)', 'nvkho_da', v_hash, 'ACTIVE')
    ON CONFLICT (username) DO NOTHING;
    SELECT id INTO v_uid FROM unibook.users WHERE username = 'nvkho_da';
    INSERT INTO unibook.user_role_assignments (user_id, role_code, scope_type, scope_id, is_default)
    VALUES (v_uid, 'WAREHOUSE_STAFF', 'WAREHOUSE', v_wh_da, TRUE)
    ON CONFLICT DO NOTHING;
  END IF;

  -- 5. Kho Phát hành Bách Khoa (WH-BK03)
  IF v_wh_bk IS NOT NULL THEN
    INSERT INTO unibook.users (external_subject, display_name, username, password_hash, status)
    VALUES ('local:qlkho_bk', 'Võ Thị Ngọc Anh (QL Kho Bách Khoa)', 'qlkho_bk', v_hash, 'ACTIVE')
    ON CONFLICT (username) DO NOTHING;
    SELECT id INTO v_uid FROM unibook.users WHERE username = 'qlkho_bk';
    INSERT INTO unibook.user_role_assignments (user_id, role_code, scope_type, scope_id, is_default)
    VALUES (v_uid, 'INVENTORY_MANAGER', 'WAREHOUSE', v_wh_bk, TRUE)
    ON CONFLICT DO NOTHING;

    INSERT INTO unibook.users (external_subject, display_name, username, password_hash, status)
    VALUES ('local:nvkho_bk', 'Đặng Minh Khôi (NV Kho Bách Khoa)', 'nvkho_bk', v_hash, 'ACTIVE')
    ON CONFLICT (username) DO NOTHING;
    SELECT id INTO v_uid FROM unibook.users WHERE username = 'nvkho_bk';
    INSERT INTO unibook.user_role_assignments (user_id, role_code, scope_type, scope_id, is_default)
    VALUES (v_uid, 'WAREHOUSE_STAFF', 'WAREHOUSE', v_wh_bk, TRUE)
    ON CONFLICT DO NOTHING;
  END IF;

  -- 6. Quản lý cụm kho (phụ trách đồng thời 2 kho: WH-LTK01 + WH-DA02)
  IF v_wh_ltk IS NOT NULL AND v_wh_da IS NOT NULL THEN
    INSERT INTO unibook.users (external_subject, display_name, username, password_hash, status)
    VALUES ('local:qlkho_vung', 'Huỳnh Đức Thịnh (QL Cụm Kho LTK & Dĩ An)', 'qlkho_vung', v_hash, 'ACTIVE')
    ON CONFLICT (username) DO NOTHING;
    SELECT id INTO v_uid FROM unibook.users WHERE username = 'qlkho_vung';
    INSERT INTO unibook.user_role_assignments (user_id, role_code, scope_type, scope_id, is_default)
    VALUES
      (v_uid, 'INVENTORY_MANAGER', 'WAREHOUSE', v_wh_ltk, TRUE),
      (v_uid, 'INVENTORY_MANAGER', 'WAREHOUSE', v_wh_da, FALSE)
    ON CONFLICT DO NOTHING;
  END IF;
END $$;
