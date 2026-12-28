-- Mã vị trí vết thành cột để truy vấn và tổng hợp, không phải đọc jsonb. Cột tự tính từ location_code nên không lệch.
-- Danh mục vùng, vị trí còn thay đổi nên máy chủ kiểm (xem 002); ở đây chỉ CHECK hai tập cố định: mặt và số ngón.
-- Vết ghi trước khi có mặt, số ngón để trống, không suy đoán.
ALTER TABLE wound
  ADD COLUMN body_region text GENERATED ALWAYS AS (location_code ->> 'region') STORED,
  ADD COLUMN body_site text GENERATED ALWAYS AS (location_code ->> 'site') STORED,
  ADD COLUMN body_side text GENERATED ALWAYS AS (location_code ->> 'side') STORED,
  ADD COLUMN body_surface text GENERATED ALWAYS AS (location_code ->> 'surface') STORED,
  ADD COLUMN body_digit text GENERATED ALWAYS AS (location_code ->> 'digit') STORED,
  ADD CONSTRAINT wound_body_surface_check CHECK (location_code ->> 'surface' IN ('front', 'back', 'medial', 'lateral')),
  ADD CONSTRAINT wound_body_digit_check CHECK (location_code ->> 'digit' IN ('1', '2', '3', '4', '5'));
