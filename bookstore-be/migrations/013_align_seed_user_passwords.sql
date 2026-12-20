-- 013: Đồng bộ password_hash của các tài khoản kho vừa seed giống với tài khoản admin ban đầu.

UPDATE unibook.users
SET password_hash = (
      SELECT password_hash
      FROM unibook.users
      WHERE username = 'admin'
      LIMIT 1
    ),
    updated_at = NOW()
WHERE username IN (
  'ql_sanpham',
  'qlkho_ltk',
  'nvkho_ltk',
  'qlkho_da',
  'nvkho_da',
  'qlkho_bk',
  'nvkho_bk',
  'qlkho_vung'
)
  AND EXISTS (
    SELECT 1
    FROM unibook.users
    WHERE username = 'admin' AND password_hash IS NOT NULL
  );
