-- Đồng bộ inventory.stock_version >= MAX(stock_movements.stock_version)
-- Khắc phục lỗi duplicate key (warehouse_id, variant_id, stock_version) do dữ liệu seed
-- tạo lịch sử biến động kho nhưng chưa tăng tương ứng cột stock_version trên bảng inventory.

UPDATE unibook.inventory i
SET stock_version = GREATEST(
      i.stock_version,
      COALESCE(m.max_version, 0)
    ),
    updated_at = NOW()
FROM (
  SELECT warehouse_id, variant_id, MAX(stock_version) AS max_version
  FROM unibook.stock_movements
  GROUP BY warehouse_id, variant_id
) m
WHERE i.warehouse_id = m.warehouse_id
  AND i.variant_id = m.variant_id
  AND i.stock_version < m.max_version;
