-- 017: Gán đầy đủ vai trò & phạm vi cho 3 tài khoản seed ban đầu (qlsp, qlkho, nvkho)
-- để không còn tài khoản nào trong DB bị trống user_role_assignments.

DO $$
DECLARE
  v_wh_ltk BIGINT;
  v_uid    BIGINT;
BEGIN
  SELECT id INTO v_wh_ltk FROM unibook.warehouses WHERE code = 'WH-LTK01' LIMIT 1;

  -- 1. qlsp -> PRODUCT_MANAGER (GLOBAL)
  SELECT id INTO v_uid FROM unibook.users WHERE username = 'qlsp' LIMIT 1;
  IF v_uid IS NOT NULL THEN
    INSERT INTO unibook.user_role_assignments (user_id, role_code, scope_type, scope_id, is_default)
    VALUES (v_uid, 'PRODUCT_MANAGER', 'GLOBAL', NULL, TRUE)
    ON CONFLICT DO NOTHING;
  END IF;

  -- 2. qlkho -> INVENTORY_MANAGER (Kho Lý Thường Kiệt)
  SELECT id INTO v_uid FROM unibook.users WHERE username = 'qlkho' LIMIT 1;
  IF v_uid IS NOT NULL AND v_wh_ltk IS NOT NULL THEN
    INSERT INTO unibook.user_role_assignments (user_id, role_code, scope_type, scope_id, is_default)
    VALUES (v_uid, 'INVENTORY_MANAGER', 'WAREHOUSE', v_wh_ltk, TRUE)
    ON CONFLICT DO NOTHING;
  END IF;

  -- 3. nvkho -> WAREHOUSE_STAFF (Kho Lý Thường Kiệt)
  SELECT id INTO v_uid FROM unibook.users WHERE username = 'nvkho' LIMIT 1;
  IF v_uid IS NOT NULL AND v_wh_ltk IS NOT NULL THEN
    INSERT INTO unibook.user_role_assignments (user_id, role_code, scope_type, scope_id, is_default)
    VALUES (v_uid, 'WAREHOUSE_STAFF', 'WAREHOUSE', v_wh_ltk, TRUE)
    ON CONFLICT DO NOTHING;
  END IF;
END $$;
