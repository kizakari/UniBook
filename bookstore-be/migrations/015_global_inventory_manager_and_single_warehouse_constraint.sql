-- 015: Ràng buộc mỗi nhân viên/quản lý kho chỉ gắn tối đa 1 kho & bổ sung Quản lý kho tổng (GLOBAL).

DO $$
DECLARE
  v_admin_hash TEXT;
  v_uid        BIGINT;
BEGIN
  -- 1. Chuẩn hóa dữ liệu cũ: nếu có user đang gắn > 1 kho (như qlkho_vung), chỉ giữ lại bản ghi mặc định/nhỏ nhất.
  DELETE FROM unibook.user_role_assignments a
  USING unibook.user_role_assignments b
  WHERE a.user_id = b.user_id
    AND a.scope_type = 'WAREHOUSE'
    AND b.scope_type = 'WAREHOUSE'
    AND (
      (b.is_default = TRUE AND a.is_default = FALSE)
      OR (b.is_default = a.is_default AND a.id > b.id)
    );

  -- 2. Seed tài khoản Quản lý kho tổng (INVENTORY_MANAGER phạm vi GLOBAL), dùng chung password_hash với admin.
  SELECT password_hash INTO v_admin_hash
  FROM unibook.users
  WHERE username = 'admin'
  LIMIT 1;

  IF v_admin_hash IS NULL THEN
    v_admin_hash := '$2b$10$STq9DteKOx53HTzhOZDOAu57sjhEjZ26o693VlciLSqnLTXuZu2h2';
  END IF;

  INSERT INTO unibook.users (external_subject, display_name, username, password_hash, status)
  VALUES ('local:qlkho_tong', 'Nguyễn Minh Quân (Quản lý kho tổng)', 'qlkho_tong', v_admin_hash, 'ACTIVE')
  ON CONFLICT (username) DO UPDATE
    SET display_name = EXCLUDED.display_name,
        password_hash = EXCLUDED.password_hash,
        status = 'ACTIVE',
        updated_at = NOW();

  SELECT id INTO v_uid FROM unibook.users WHERE username = 'qlkho_tong' LIMIT 1;

  INSERT INTO unibook.user_role_assignments (user_id, role_code, scope_type, scope_id, is_default)
  VALUES (v_uid, 'INVENTORY_MANAGER', 'GLOBAL', NULL, TRUE)
  ON CONFLICT DO NOTHING;
END $$;

-- 3. Ràng buộc CSDL: mỗi tài khoản chỉ được gán tối đa 1 kho (scope_type = 'WAREHOUSE').
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_single_warehouse_assignment
  ON unibook.user_role_assignments (user_id)
  WHERE scope_type = 'WAREHOUSE';
